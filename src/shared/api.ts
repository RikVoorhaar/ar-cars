import type { VehicleType } from './vehicles/types.ts';

/**
 * GET    /api/cars                 -> CarRecord[] (oldest first)
 * POST   /api/cars                 multipart: vehicleType, drawing (PNG or JPEG, 1024x512) -> 201 CarRecord
 * DELETE /api/cars/:id             -> 204
 * PATCH  /api/cars/:id             JSON {parked: boolean} -> CarRecord
 * GET    /api/cars/:id/drawing     -> image, immutable caching
 * POST   /api/debug/scans          multipart: photo, meta(JSON string) -> 204; 404 unless DEBUG_SCANS=1
 * GET    /api/config               -> AppConfig
 * GET    /api/health               -> {ok: true}
 * WS     /api/live                 server sends LiveMessage; 'hello' with the full list on every connect
 */
export interface CarRecord {
  id: string;
  vehicleType: VehicleType;
  drawingUrl: string;
  /** ISO 8601 */
  createdAt: string;
  parked: boolean;
}
export interface AppConfig {
  debugScans: boolean;
}

export type LiveMessage =
  | { type: 'hello'; cars: CarRecord[] }
  | { type: 'car-added'; car: CarRecord }
  | { type: 'car-updated'; car: CarRecord }
  | { type: 'car-removed'; id: string };

export const MAX_DRIVING = 25;
