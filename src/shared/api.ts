import type { ClimateState } from './climate.ts';
import type { VehicleType } from './vehicles/types.ts';

/**
 * GET    /api/cars                 -> CarRecord[] (oldest first)
 * POST   /api/cars                 multipart: vehicleType, drawing (PNG or JPEG, 1024x512), drawn ('1' if it was
 *                                  made in the app) -> 201 CarRecord
 * DELETE /api/cars/:id             -> 204
 * PATCH  /api/cars/:id             JSON {parked: boolean} -> CarRecord
 * GET    /api/cars/:id/drawing?v=n -> image of a version, immutable caching
 * PUT    /api/cars/:id/drawing     multipart: drawing -> CarRecord; the versions before it are kept
 * POST   /api/cars/:id/restore     -> CarRecord with the version before; from the first one to the last
 * PATCH  /api/climate              JSON ClimateChange -> ClimateState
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
  | { type: 'car-removed'; id: string };

export const MAX_DRIVING = 25;
