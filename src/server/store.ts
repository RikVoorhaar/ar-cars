import { Database } from 'bun:sqlite';
import { mkdirSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { MAX_DRIVING, type CarRecord } from '../shared/api.ts';
import type { VehicleType } from '../shared/vehicles/types.ts';
import type { ImageInfo } from './images.ts';

interface Row {
  id: string;
  vehicle_type: VehicleType;
  image_kind: ImageInfo['kind'];
  created_at: string;
  parked: number;
}

function toRecord(row: Row): CarRecord {
  return {
    id: row.id,
    vehicleType: row.vehicle_type,
    drawingUrl: `/api/cars/${row.id}/drawing`,
    createdAt: row.created_at,
    parked: row.parked === 1,
  };
}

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
  }

  /** Oldest first. */
  list(): CarRecord[] {
    return this.db.query<Row, []>('SELECT * FROM cars ORDER BY seq').all().map(toRecord);
  }

  /** `parked` holds the older cars that had to make room. */
  async add(
    vehicleType: VehicleType,
    kind: ImageInfo['kind'],
    image: Uint8Array,
  ): Promise<{ car: CarRecord; parked: CarRecord[] }> {
    const id = crypto.randomUUID();
    const path = this.drawingPath(id, kind);
    try {
      await Bun.write(path, image);
      return this.db.transaction(() => {
        const row = this.db
          .query<Row, [string, string, string, string]>(
            `INSERT INTO cars (id, vehicle_type, image_kind, created_at, drive_order)
           VALUES (?, ?, ?, ?, ${NEXT_DRIVE_ORDER}) RETURNING *`,
          )
          .get(id, vehicleType, kind, new Date().toISOString());
        return { car: toRecord(row!), parked: this.parkOverflow(id) };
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
    const row = this.db.query<Row, [string]>('DELETE FROM cars WHERE id = ? RETURNING *').get(id);
    if (!row) return false;
    await rm(this.drawingPath(row.id, row.image_kind), { force: true });
    return true;
  }

  drawing(id: string): { path: string; contentType: string } | undefined {
    const row = this.row(id);
    if (!row) return;
    return {
      path: this.drawingPath(row.id, row.image_kind),
      contentType: `image/${row.image_kind}`,
    };
  }

  close(): void {
    this.db.close();
  }

  private row(id: string): Row | null {
    return this.db.query<Row, [string]>('SELECT * FROM cars WHERE id = ?').get(id);
  }

  /** Parks the cars driving longest beyond MAX_DRIVING, but never `keepId`. */
  private parkOverflow(keepId: string): CarRecord[] {
    const { driving } = this.db
      .query<{ driving: number }, []>('SELECT count(*) AS driving FROM cars WHERE parked = 0')
      .get()!;
    if (driving <= MAX_DRIVING) return [];
    const rows = this.db
      .query<Row, [string, number]>(
        'SELECT * FROM cars WHERE parked = 0 AND id <> ? ORDER BY drive_order LIMIT ?',
      )
      .all(keepId, driving - MAX_DRIVING);
    const park = this.db.query('UPDATE cars SET parked = 1 WHERE id = ?');
    return rows.map((row) => {
      park.run(row.id);
      return { ...toRecord(row), parked: true };
    });
  }

  /** Only ever called with ids and kinds that this server generated. */
  private drawingPath(id: string, kind: ImageInfo['kind']): string {
    return join(this.drawings, `${id}.${kind === 'png' ? 'png' : 'jpg'}`);
  }
}
