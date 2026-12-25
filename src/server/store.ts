import { Database } from 'bun:sqlite';
import { mkdirSync, renameSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { MAX_DRIVING, MOST_WAGONS, type CarRecord } from '../shared/api.ts';
import { VEHICLES } from '../shared/vehicles/index.ts';
import type { RailRole, VehicleType } from '../shared/vehicles/types.ts';
import { firstClimate, type ClimateState } from '../shared/climate.ts';
import { TOUCHING, type PlayHistory, type Span } from '../shared/play.ts';
import type { ImageInfo } from './images.ts';

interface Row {
  id: string;
  vehicle_type: VehicleType;
  image_kind: ImageInfo['kind'];
  created_at: string;
  parked: number;
  /** The version in use. */
  version: number;
  drawn: number;
  versions: number;
  /** Null for a wagon that takes the next engine, empty for one that was put in the rail yard. */
  train: string | null;
  place: number;
}
interface VersionRow {
  version: number;
  image_kind: ImageInfo['kind'];
  drawn: number;
}

function toRecord(row: Row): CarRecord {
  return {
    id: row.id,
    vehicleType: row.vehicle_type,
    drawingUrl: `/api/cars/${row.id}/drawing?v=${row.version}`,
    drawn: row.drawn === 1,
    versions: row.versions,
    createdAt: row.created_at,
    parked: row.parked === 1,
    train: row.train || null,
    place: row.place,
  };
}

const ROLES = new Map(VEHICLES.map((v) => [v.id, v.rail?.role]));
const roleOf = (type: VehicleType): RailRole['role'] | undefined => ROLES.get(type);
/** For use in SQL; these are names from our own list. */
const typesOf = (role: RailRole['role']) =>
  `(${VEHICLES.filter((v) => v.rail?.role === role)
    .map((v) => `'${v.id}'`)
    .join(', ')})`;

const CARS = `SELECT cars.*, v.image_kind AS image_kind, v.drawn AS drawn,
  (SELECT count(*) FROM versions WHERE car_id = cars.id) AS versions
  FROM cars JOIN versions v ON v.car_id = cars.id AND v.version = cars.version`;
const IN_TRAIN = `SELECT count(*) AS n FROM cars WHERE train = ? AND parked = 0 AND id <> ?`;
const NEXT_DRIVE_ORDER = '(SELECT coalesce(max(drive_order), 0) + 1 FROM cars)';

/** Cars in SQLite, drawings as files next to it. */
export class CarStore {
  private readonly db: Database;
  private readonly drawings: string;

  constructor(dataDir: string) {
    this.drawings = join(dataDir, 'drawings');
    mkdirSync(this.drawings, { recursive: true });
    this.db = new Database(join(dataDir, 'ar-cars.sqlite'), { create: true, strict: true });
    this.db.exec('PRAGMA journal_mode = WAL');
    this.db.exec('PRAGMA busy_timeout = 5000');
    // `seq` keeps the order stable when two cars arrive in the same millisecond.
    this.db.exec(`CREATE TABLE IF NOT EXISTS cars (
      seq INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      vehicle_type TEXT NOT NULL,
      image_kind TEXT NOT NULL,
      created_at TEXT NOT NULL,
      parked INTEGER NOT NULL DEFAULT 0,
      -- Grows each time a car starts driving, so the one driving longest parks first.
      drive_order INTEGER NOT NULL
    )`);
    // Added later. Cars from before have one version: their scan.
    const columns = this.db.query<{ name: string }, []>('PRAGMA table_info(cars)').all();
    this.db.transaction(() => {
      if (!columns.some((c) => c.name === 'version'))
        this.db.exec('ALTER TABLE cars ADD COLUMN version INTEGER NOT NULL DEFAULT 0');
      this.db.exec(`CREATE TABLE IF NOT EXISTS versions (
        car_id TEXT NOT NULL,
        version INTEGER NOT NULL,
        image_kind TEXT NOT NULL,
        drawn INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (car_id, version)
      )`);
      this.db.exec(`INSERT INTO versions (car_id, version, image_kind)
        SELECT id, 0, image_kind FROM cars WHERE id NOT IN (SELECT car_id FROM versions)`);
      this.db.exec(
        'CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)',
      );
      // When somebody played. They never overlap, so that two devices at once do not count twice.
      this.db.exec(
        'CREATE TABLE IF NOT EXISTS play (started INTEGER PRIMARY KEY, ended INTEGER NOT NULL)',
      );
      // Before this, every device put the trains together by itself.
      if (!columns.some((c) => c.name === 'train')) {
        this.db.exec('ALTER TABLE cars ADD COLUMN train TEXT');
        this.db.exec('ALTER TABLE cars ADD COLUMN place INTEGER NOT NULL DEFAULT 0');
        for (const { id } of this.db
          .query<{ id: string }, []>(
            `SELECT id FROM cars WHERE parked = 0 AND vehicle_type IN ${typesOf('engine')}
             ORDER BY seq DESC`,
          )
          .all())
          this.pickUp(id);
      }
    })();
  }

  /** Oldest first. */
  list(): CarRecord[] {
    return this.db.query<Row, []>(`${CARS} ORDER BY cars.seq`).all().map(toRecord);
  }

  get(id: string): CarRecord | undefined {
    const row = this.row(id);
    return row ? toRecord(row) : undefined;
  }

  /** `others` holds the older cars that had to make room, and wagons that a new engine picks up. */
  async add(
    vehicleType: VehicleType,
    kind: ImageInfo['kind'],
    image: Uint8Array,
    drawn = false,
    id: string = crypto.randomUUID(),
  ): Promise<{ car: CarRecord; others: CarRecord[] }> {
    const path = this.drawingPath(id, 0, kind);
    try {
      await Bun.write(path, image);
      return this.db.transaction(() => {
        this.db
          .query(
            `INSERT INTO cars (id, vehicle_type, image_kind, created_at, drive_order)
           VALUES (?, ?, ?, ?, ${NEXT_DRIVE_ORDER})`,
          )
          .run(id, vehicleType, kind, new Date().toISOString());
        this.addVersion(id, 0, kind, drawn);
        const others = this.welcome(id, vehicleType);
        return { car: toRecord(this.row(id)!), others };
      })();
    } catch (error) {
      await rm(path, { force: true });
      throw error;
    }
  }

  /** Undefined when the car does not exist. */
  setParked(
    id: string,
    parked: boolean,
  ): { car: CarRecord; changed: boolean; others: CarRecord[] } | undefined {
    return this.db.transaction(() => {
      const row = this.row(id);
      if (!row) return;
      const changed = (row.parked === 1) !== parked;
      if (changed && parked) this.db.query('UPDATE cars SET parked = 1 WHERE id = ?').run(id);
      if (changed && !parked) this.unpark(id);
      const others = changed && !parked ? this.welcome(id, row.vehicle_type) : [];
      return { car: toRecord(this.row(id)!), changed, others };
    })();
  }

  /**
   * Makes a train: these wagons in this order, wherever they were before. The ones that were in it
   * and are not listed go to the rail yard. What was parked drives again. Undefined when that is
   * not possible.
   */
  setWagons(
    id: string,
    wagons: readonly string[],
  ): { changed: CarRecord[]; parked: CarRecord[] } | undefined {
    return this.db.transaction(() => {
      const engine = this.row(id);
      const role = engine && roleOf(engine.vehicle_type);
      if (!role || role === 'wagon') return;
      const rows = wagons.map((wagon) => this.row(wagon));
      if (rows.some((row) => !row || roleOf(row.vehicle_type) !== 'wagon')) return;
      const before = new Map(this.list().map((car) => [car.id, car]));
      // Those that are parked keep their train, for when they come back.
      this.db.query("UPDATE cars SET train = '' WHERE train = ? AND parked = 0").run(id);
      for (const [place, row] of rows.entries()) {
        this.db.query('UPDATE cars SET train = ?, place = ? WHERE id = ?').run(id, place, row!.id);
      }
      const back = [engine, ...rows].filter((row) => row!.parked);
      for (const row of back) this.unpark(row!.id);
      const parked = back.length > 0 ? this.parkOverflow([id, ...wagons]) : [];
      const away = new Set(parked.map((car) => car.id));
      const changed = this.list().filter((car) => {
        const old = before.get(car.id)!;
        const same =
          old.train === car.train && old.place === car.place && old.parked === car.parked;
        return !same && !away.has(car.id);
      });
      return { changed, parked };
    })();
  }

  /** The wagons that it pulled, or undefined when there is no such car. */
  async remove(id: string): Promise<CarRecord[] | undefined> {
    let wagons: CarRecord[] = [];
    const versions = this.db.transaction(() => {
      const all = this.versions(id);
      const pulled = this.db
        .query<{ id: string }, [string]>('SELECT id FROM cars WHERE train = ? ORDER BY place, seq')
        .all(id);
      this.db.query('UPDATE cars SET train = NULL WHERE train = ?').run(id);
      wagons = pulled.map((w) => toRecord(this.row(w.id)!));
      this.db.query('DELETE FROM versions WHERE car_id = ?').run(id);
      return this.db.query('DELETE FROM cars WHERE id = ?').run(id).changes > 0 ? all : null;
    })();
    if (!versions) return;
    for (const v of versions)
      await rm(this.drawingPath(id, v.version, v.image_kind), { force: true });
    return wagons;
  }

  /** A new version of the drawing, which is what the car looks like from now on. */
  async redraw(
    id: string,
    kind: ImageInfo['kind'],
    image: Uint8Array,
  ): Promise<CarRecord | undefined> {
    const last = this.versions(id).at(-1);
    if (!last) return;
    // The same one again: the device did not hear that it had arrived.
    const newest = Bun.file(this.drawingPath(id, last.version, last.image_kind));
    if (this.row(id)!.version === last.version && Buffer.from(image).equals(await newest.bytes()))
      return toRecord(this.row(id)!);
    // Written under a name of its own first: another device may be saving as well.
    const temporary = join(this.drawings, `${crypto.randomUUID()}.new`);
    await Bun.write(temporary, image);
    try {
      return this.db.transaction(() => {
        const newest = this.versions(id).at(-1);
        if (!newest) return;
        const version = newest.version + 1;
        renameSync(temporary, this.drawingPath(id, version, kind));
        this.addVersion(id, version, kind, true);
        this.db.query('UPDATE cars SET version = ? WHERE id = ?').run(version, id);
        return toRecord(this.row(id)!);
      })();
    } finally {
      await rm(temporary, { force: true });
    }
  }

  /** Back to the version before this one, or from the first one to the last. */
  restore(id: string): CarRecord | undefined {
    return this.db.transaction(() => {
      const row = this.row(id);
      if (!row) return;
      const all = this.versions(id);
      const at = all.findIndex((v) => v.version === row.version);
      const { version } = all.at(at - 1)!;
      this.db.query('UPDATE cars SET version = ? WHERE id = ?').run(version, id);
      return toRecord(this.row(id)!);
    })();
  }

  get climate(): ClimateState {
    const row = this.db
      .query<{ value: string }, []>("SELECT value FROM settings WHERE key = 'climate'")
      .get();
    if (row) return JSON.parse(row.value) as ClimateState;
    // The clock starts the first time that somebody looks.
    return (this.climate = firstClimate(Date.now()));
  }
  set climate(state: ClimateState) {
    this.db
      .query(
        `INSERT INTO settings (key, value) VALUES ('climate', ?)
         ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
      )
      .run(JSON.stringify(state));
  }

  /** The one in use, unless another version is asked for. */
  drawing(id: string, version?: number): { path: string; contentType: string } | undefined {
    const car = this.row(id);
    const row = version === undefined ? car : this.versions(id).find((v) => v.version === version);
    if (!car || !row) return;
    return {
      path: this.drawingPath(id, row.version, row.image_kind),
      contentType: `image/${row.image_kind}`,
    };
  }

  /** Joins it with whatever it overlaps or touches. */
  addPlay(spans: readonly Span[]): void {
    this.db.transaction(() => {
      for (const [from, to] of spans) {
        const around = { from: from - TOUCHING, to: to + TOUCHING };
        const { started, ended } = this.db
          .query<{ started: number | null; ended: number | null }, [typeof around]>(
            `SELECT min(started) AS started, max(ended) AS ended FROM play
             WHERE started <= $to AND ended >= $from`,
          )
          .get(around)!;
        this.db.query('DELETE FROM play WHERE started <= $to AND ended >= $from').run(around);
        this.db
          .query('INSERT INTO play (started, ended) VALUES (?, ?)')
          .run(Math.min(from, started ?? from), Math.max(to, ended ?? to));
      }
    })();
  }

  playBetween(from: number, to: number): PlayHistory {
    const { first } = this.db
      .query<{ first: number | null }, []>('SELECT min(started) AS first FROM play')
      .get()!;
    const spans = this.db
      .query<{ started: number; ended: number }, [number, number]>(
        'SELECT started, ended FROM play WHERE started < ? AND ended > ? ORDER BY started',
      )
      .all(to, from)
      .map((row): Span => [row.started, row.ended]);
    return { first, spans };
  }

  close(): void {
    this.db.close();
  }

  private row(id: string): Row | null {
    return this.db.query<Row, [string]>(`${CARS} WHERE cars.id = ?`).get(id);
  }

  /** Oldest first. */
  private versions(id: string): VersionRow[] {
    return this.db
      .query<VersionRow, [string]>('SELECT * FROM versions WHERE car_id = ? ORDER BY version')
      .all(id);
  }

  private addVersion(id: string, version: number, kind: string, drawn: boolean): void {
    this.db
      .query('INSERT INTO versions (car_id, version, image_kind, drawn) VALUES (?, ?, ?, ?)')
      .run(id, version, kind, drawn ? 1 : 0);
  }

  private unpark(id: string): void {
    this.db
      .query(`UPDATE cars SET parked = 0, drive_order = ${NEXT_DRIVE_ORDER} WHERE id = ?`)
      .run(id);
  }

  /** For a car that starts driving. Returns the other cars that change because of it. */
  private welcome(id: string, type: VehicleType): CarRecord[] {
    const role = roleOf(type);
    if (role === 'wagon') this.findTrain(id);
    // Makes room first: a wagon that has to go is not picked up.
    const parked = this.parkOverflow([id]);
    return role === 'engine' ? [...parked, ...this.pickUp(id)] : parked;
  }

  /** Puts a wagon behind the newest engine with room, unless it has a place already. */
  private findTrain(id: string): void {
    const { train } = this.row(id)!;
    if (train === '') return;
    const engines = this.db
      .query<{ id: string }, []>(
        `SELECT id FROM cars WHERE parked = 0 AND vehicle_type IN ${typesOf('engine')}
         ORDER BY seq DESC`,
      )
      .all()
      .map((e) => e.id);
    const found = [...(train ? [train] : []), ...engines].find(
      (e) => this.wagonsOf(e, id) < MOST_WAGONS,
    );
    // One that comes back to its own train takes its old place.
    if (found !== train) this.couple(id, found ?? null);
  }

  /** An engine takes the wagons that are waiting for one. */
  private pickUp(id: string): CarRecord[] {
    const room = MOST_WAGONS - this.wagonsOf(id, '');
    const waiting = this.db
      .query<{ id: string }, [number]>(
        `SELECT id FROM cars WHERE train IS NULL AND parked = 0
         AND vehicle_type IN ${typesOf('wagon')} ORDER BY seq LIMIT ?`,
      )
      .all(Math.max(0, room));
    for (const wagon of waiting) this.couple(wagon.id, id);
    return waiting.map((wagon) => toRecord(this.row(wagon.id)!));
  }

  private wagonsOf(train: string, except: string): number {
    return this.db.query<{ n: number }, [string, string]>(IN_TRAIN).get(train, except)!.n;
  }

  /** At the back. */
  private couple(wagon: string, train: string | null): void {
    this.db
      .query(
        `UPDATE cars SET train = $train,
         place = (SELECT coalesce(max(place), -1) + 1 FROM cars WHERE train = $train)
         WHERE id = $wagon`,
      )
      .run({ wagon, train });
  }

  /**
   * Parks the cars driving longest beyond MAX_DRIVING, but never those in `keep`. A train counts
   * from its newest wagon, so that a wagon does not lose its engine.
   */
  private parkOverflow(keep: readonly string[]): CarRecord[] {
    const { driving } = this.db
      .query<{ driving: number }, []>('SELECT count(*) AS driving FROM cars WHERE parked = 0')
      .get()!;
    if (driving <= MAX_DRIVING) return [];
    const rows = this.db
      .query<Row, [string, number]>(
        `${CARS} WHERE cars.parked = 0 AND cars.id NOT IN (SELECT value FROM json_each(?))
         ORDER BY max(cars.drive_order, (SELECT coalesce(max(w.drive_order), 0) FROM cars w
           WHERE w.train = cars.id AND w.parked = 0)), cars.drive_order LIMIT ?`,
      )
      .all(JSON.stringify(keep), driving - MAX_DRIVING);
    const park = this.db.query('UPDATE cars SET parked = 1 WHERE id = ?');
    return rows.map((row) => {
      park.run(row.id);
      return { ...toRecord(row), parked: true };
    });
  }

  /** Only ever called with ids and kinds that this server generated. */
  private drawingPath(id: string, version: number, kind: ImageInfo['kind']): string {
    const name = version ? `${id}.${version}` : id;
    return join(this.drawings, `${name}.${kind === 'png' ? 'png' : 'jpg'}`);
  }
}
