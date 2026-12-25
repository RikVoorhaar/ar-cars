import type { ClimateState } from './climate.ts';
import type { VehicleType } from './vehicles/types.ts';

/**
 * GET    /api/cars                 -> CarRecord[] (oldest first)
 * POST   /api/cars                 multipart: vehicleType, drawing (PNG or JPEG, 1024x512), drawn ('1' if it was
 *                                  made in the app) -> 201 CarRecord
 * DELETE /api/cars/:id             -> 204
 * PATCH  /api/cars/:id             JSON {parked: boolean} -> CarRecord
 * PUT    /api/cars/:id/wagons      JSON {wagons: string[]}, from front to back -> CarRecord[] that changed. The
 *                                  ones that were in this train and are not listed go to the rail yard
 * GET    /api/cars/:id/drawing?v=n -> image of a version, immutable caching
 * PUT    /api/cars/:id/drawing     multipart: drawing -> CarRecord; the versions before it are kept
 * POST   /api/cars/:id/restore     -> CarRecord with the version before; from the first one to the last
 * PATCH  /api/climate              JSON ClimateChange -> ClimateState
 * GET    /api/play?from=&to=     -> PlayHistory; milliseconds since 1970
 * POST   /api/play                JSON {spans: Span[]} -> 204. Every moment counts once, whoever reports it
 * POST   /api/debug/scans          multipart: photo, meta(JSON string) -> 204; 404 unless DEBUG_SCANS=1
 * GET    /api/config               -> AppConfig
 * GET    /api/health               -> {ok: true}
 * WS     /api/live                 server sends LiveMessage; 'hello' with the full list on every connect
 */
export interface CarRecord {
  id: string;
  vehicleType: VehicleType;
  /** Another one for each version. */
  drawingUrl: string;
  /** Made or changed in the app, so its colors are right already. */
  drawn: boolean;
  /** How many versions there are. */
  versions: number;
  /** ISO 8601 */
  createdAt: string;
  parked: boolean;
  /** For wagons: the id of the car that pulls it, or null when it waits in the rail yard. */
  train: string | null;
  /** Where in its train, counted from the front; there may be gaps. */
  place: number;
}
export interface AppConfig {
  debugScans: boolean;
}

export type LiveMessage =
  | { type: 'hello'; cars: CarRecord[]; climate: ClimateState; now: number }
  /** `now` is the time on the server. */
  | { type: 'climate'; climate: ClimateState; now: number }
  | { type: 'car-added'; car: CarRecord }
  | { type: 'car-updated'; car: CarRecord }
  /** Wagons that moved to another train or another place in it, all at once. */
  | { type: 'cars-updated'; cars: CarRecord[] }
  | { type: 'car-removed'; id: string };

export const MAX_DRIVING = 50;
/** Wagons in one train. */
export const MOST_WAGONS = 5;
