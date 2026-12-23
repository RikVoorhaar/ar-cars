/**
 * One definition drives the coloring page, the 3D body and the texture mapping.
 *
 * Coordinates are millimetres inside the page's DRAWING rectangle: origin at its top-left,
 * x right, y down, 0..230 by 0..115. The front of the vehicle points right (+x).
 * Paths are SVG path data (absolute or relative commands, including curves).
 */
export interface WheelDef {
  x: number;
  y: number;
  radius: number;
}

export type SoundKind = 'honk' | 'siren' | 'jingle';

export interface VehicleDef {
  id: VehicleType;
  /** Stable forever: printed pages encode it. Never reorder or reuse. */
  pageIndex: number;
  /** Closed outline of the body, without wheels. This is what is extruded. */
  body: string;
  /** Closed outlines of the windows. Drawn on the page and rendered as glass-like insets or decals. */
  windows: string[];
  /** Extra line art on the page only: doors, lights, bumpers. */
  details: string[];
  wheels: WheelDef[];
  /** Vehicle width (the extrusion depth), in the same millimetres. */
  width: number;
  /** World length in town units once built. A regular car is 2. */
  worldLength: number;
  sound: SoundKind;
}

export const VEHICLE_TYPES = [
  'car',
  'van',
  'pickup',
  'bus',
  'firetruck',
  'police',
  'ambulance',
  'monstertruck',
  'racecar',
  'icecream',
] as const;
export type VehicleType = (typeof VEHICLE_TYPES)[number];
