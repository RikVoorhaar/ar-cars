import { Database } from 'bun:sqlite';
import { mkdirSync, renameSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { MAX_DRIVING, type CarRecord } from '../shared/api.ts';
import type { VehicleType } from '../shared/vehicles/types.ts';
import { firstClimate, type ClimateState } from '../shared/climate.ts';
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
  };
}

const CARS = `SELECT cars.*, v.image_kind AS image_kind, v.drawn AS drawn,
  (SELECT count(*) FROM versions WHERE car_id = cars.id) AS versions
  FROM cars JOIN versions v ON v.car_id = cars.id AND v.version = cars.version`;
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

  /** `parked` holds the older cars that had to make room. */
  async add(
    vehicleType: VehicleType,
    kind: ImageInfo['kind'],
    image: Uint8Array,
    drawn = false,
    id: string = crypto.randomUUID(),
  ): Promise<{ car: CarRecord; parked: CarRecord[] }> {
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
        return { car: toRecord(this.row(id)!), parked: this.parkOverflow(id) };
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
  ): { car: CarRecord; changed: boolean; parked: CarRecord[] } | undefined {
    return this.db.transaction(() => {
      const row = this.row(id);
      if (!row) return;
      const changed = (row.parked === 1) !== parked;
      if (changed && parked) this.db.query('UPDATE cars SET parked = 1 WHERE id = ?').run(id);
      if (changed && !parked) {
        this.db
          .query(`UPDATE cars SET parked = 0, drive_order = ${NEXT_DRIVE_ORDER} WHERE id = ?`)
          .run(id);
      }
      return {
        car: { ...toRecord(row), parked },
        changed,
        parked: changed && !parked ? this.parkOverflow(id) : [],
      };
    })();
  }

  async remove(id: string): Promise<boolean> {
    const versions = this.db.transaction(() => {
      const all = this.versions(id);
      this.db.query('DELETE FROM versions WHERE car_id = ?').run(id);
      return this.db.query('DELETE FROM cars WHERE id = ?').run(id).changes > 0 ? all : null;
    })();
    if (!versions) return false;
    for (const v of versions)
      await rm(this.drawingPath(id, v.version, v.image_kind), { force: true });
    return true;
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

  /** Parks the cars driving longest beyond MAX_DRIVING, but never `keepId`. */
  private parkOverflow(keepId: string): CarRecord[] {
    const { driving } = this.db
      .query<{ driving: number }, []>('SELECT count(*) AS driving FROM cars WHERE parked = 0')
      .get()!;
    if (driving <= MAX_DRIVING) return [];
    const rows = this.db
      .query<Row, [string, number]>(
        `${CARS} WHERE cars.parked = 0 AND cars.id <> ? ORDER BY cars.drive_order LIMIT ?`,
      )
      .all(keepId, driving - MAX_DRIVING);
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
