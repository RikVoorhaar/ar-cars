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
  /** Tire width in mm. Default: a fifth of the vehicle width. */
  width?: number;
  /** How far the tire sticks out from the side of the vehicle, in mm. Default 3. */
  outset?: number;
}

/**
 * An extra solid on the body: a light bar, a ladder, an awning. The path is its side view; one or
 * more closed subpaths, each a solid of its own. The child colors it on the page like everything
 * else; as long as that part is left blank it has its own bright toy color.
 */
export interface PropDef {
  path: string;
  /** 'extrude' (default) gives the side view a width; 'round' spins it around its vertical middle. */
  shape?: 'extrude' | 'round';
  /** Extrusion width in mm. Unused for round props. */
  width?: number;
  /** Distances from the vehicle's centre line; one copy each. Default [0]. */
  z?: number[];
  /** Toy color for when it isn't colored in. An array gives each copy its own. */
  color: string | string[];
  /** Rounding of the edges in mm. Default 2.5; 0 gives a plain box. */
  bevel?: number;
  /** How much further out the lower edge is than the upper one, in mm, as with an awning. */
  flare?: number;
  /** On the page: 'behind' the body (default), 'front' of it, or 'none', which keeps the toy color. */
  page?: 'behind' | 'front' | 'none';
  /** Glows gently; copies take turns. */
  lamp?: boolean;
}

/** A closed shape that makes the vehicle what it is, such as a cross. Printed like the details. */
export interface AccentDef {
  path: string;
  /** Used only when there is no drawing at all. */
  color: string;
}

/** Big eyes in the headlights, which blink now and then, and a cheerful mouth. */
export interface FaceDef {
  /** Height of the eyes in the drawing. */
  y: number;
  radius: number;
  /** Distance of each eye from the centre line. */
  z: number;
}

export type SoundKind = 'honk' | 'siren' | 'jingle';

export interface VehicleDef {
  id: VehicleType;
  /** For menus and the printed page, e.g. "Fire truck". */
  name: string;
  /** Color of the toy without a drawing, and a hint of it on the roof of a page left blank. */
  color: string;
  /** Stable forever: printed pages encode it. Never reorder or reuse. */
  pageIndex: number;
  /** Closed outline of the body, without wheels. This is what is extruded. */
  body: string;
  /** Closed outlines of the windows. Drawn on the page and rendered as glass-like insets or decals. */
  windows: string[];
  /** Extra line art on the page only: doors, lights, bumpers. */
  details: string[];
  accents?: AccentDef[];
  props?: PropDef[];
  face?: FaceDef;
  /** Hollows out the top of the body between two x positions: a truck bed. */
  bed?: { from: number; to: number; depth: number };
  wheels: WheelDef[];
  /** Narrowing from the axles to the top of the drawing area, as a fraction. Default 0.2. */
  taper?: number;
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
  'comet',
] as const;
export type VehicleType = (typeof VEHICLE_TYPES)[number];
