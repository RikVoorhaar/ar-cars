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
  /**
   * 'extrude' (default) gives the side view a width; 'round' spins it around its vertical middle,
   * 'barrel' around its horizontal one.
   */
  shape?: 'extrude' | 'round' | 'barrel';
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
  /** A rod that joins the wheels and goes around with them, at this distance from their centres. */
  crank?: number;
}

/** A closed shape that makes the vehicle what it is, such as a cross. Printed like the details. */
export interface AccentDef {
  path: string;
  /** Used when there is no drawing at all, or when a vehicle with a livery has this left blank. */
  color: string;
  /** Continues around the edge onto the front. At most one per vehicle. */
  wrap?: boolean;
}

/**
 * Big eyes in the headlights, which blink now and then, and a cheerful mouth. Every vehicle has
 * them; without a definition they go where the headlights would be.
 */
export interface FaceDef {
  /** Height of the eyes in the drawing. */
  y: number;
  radius: number;
  /** Distance of each eye from the centre line. */
  z: number;
  /** Where the eyes are when a prop sticks out before the body there. */
  x?: number;
}

export type SoundKind =
  | 'backup'
  | 'digger'
  | 'honk'
  | 'siren'
  | 'jingle'
  | 'whistle'
  | 'horn'
  | 'metro'
  | 'bell'
  | 'toot'
  | 'sonar'
  | 'tractor';

/**
 * A vehicle that runs on rails instead of streets.
 * - engine: pulls its own train, and scanned wagons couple onto it
 * - wagon: couples behind the newest engine that has room; waits in the rail yard without one
 * - unit: one drawing becomes a short complete train, with a second car facing backwards
 */
export interface RailRole {
  role: 'engine' | 'wagon' | 'unit';
  line: 'railway' | 'sTrain' | 'metro' | 'lightRail';
}

/** A vehicle that floats instead of driving. It has no wheels. */
export interface BoatRole {
  /** Height in the drawing where the water is; what is below cannot be seen in the town. */
  waterline: number;
  /** Seen from above, the hull narrows from here to this fraction of its width at the front. */
  prow?: { from: number; width: number };
}

export interface VehicleDef {
  /** Set for boats only. */
  boat?: BoatRole;
  /** Set for trains only. */
  rail?: RailRole;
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
  /** False when the body stays clear of the wheels, so that nothing is cut out of it. */
  arches?: boolean;
  /** Toy color of the wheels, for a vehicle with a livery. */
  wheelColor?: string;
  /** Narrowing from the axles to the top of the drawing area, as a fraction. Default 0.2. */
  taper?: number;
  /** Vehicle width (the extrusion depth), in the same millimetres. */
  width: number;
  /** World length in town units once built. A regular car is 2. */
  worldLength: number;
  sound: SoundKind;
  /** Known by its colors: the body and the accents keep their toy color as long as they are left blank. */
  livery?: boolean;
  /** Tinted windows instead of light blue ones. */
  darkGlass?: boolean;
  /** The window that touches the front edge goes all the way around the front. */
  wrapGlass?: boolean;
  /** A dark sign with a sun on the front, between these heights in the drawing. */
  display?: { from: number; to: number };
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
  'citybus',
  'steamengine',
  'carriage',
  'freightwagon',
  'redtrain',
  'metrotrain',
  'tram',
  'sailboat',
  'tugboat',
  'ferry',
  'submarine',
  'pirateship',
  'containership',
  'dumptruck',
  'garbagetruck',
  'excavator',
  'tractor',
  'farmtrailer',
  'combine',
] as const;
export type VehicleType = (typeof VEHICLE_TYPES)[number];
