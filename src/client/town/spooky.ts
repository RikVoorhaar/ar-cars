import type { Building } from './layout.ts';
import type { FlatPoint, RailLine, Site } from './layoutTypes.ts';
import { trace } from './path.ts';
import {
  HEIGHT,
  layStreets,
  PLAN,
  roundedRoute,
  simplify,
  type PlanNode,
  type Street,
} from './plan.ts';
import { closedLine, level, nearest } from './railLines.ts';

/**
 * Where everything in the Halloween neighborhood is. It lies in the south, across the tracks, with
 * a railway of its own around it and a street loop that is not connected to the city's streets.
 */
interface Rect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** Radii of the corners in the west and in the east. */
  west: number;
  east: number;
}
export type SpookyHouse = Building;

/** Middle of the streets: a ring, with one more street across its middle. */
const RING = { minX: -30, maxX: -5, minZ: 37.5, maxZ: 50.5, r: 5 } as const;
const MIDDLE = -17.5;
const nodes: readonly PlanNode[] = [
  { x: MIDDLE, z: RING.minZ, kind: 'cross' },
  { x: MIDDLE, z: RING.maxZ, kind: 'cross' },
];
const around = (x: number) => [
  { x, z: RING.minZ, r: RING.r },
  { x, z: RING.maxZ, r: RING.r },
];
const streets: readonly Street[] = layStreets(nodes, [
  [0, 1, []],
  [0, 1, around(RING.minX)],
  [0, 1, around(RING.maxX)],
]);

/** The ring grown by this much, and both blocks inside it shrunk by the same distance. */
const outer = (by: number): Rect => ({
  minX: RING.minX - by,
  maxX: RING.maxX + by,
  minZ: RING.minZ - by,
  maxZ: RING.maxZ + by,
  west: RING.r + by,
  east: RING.r + by,
});
const inner = (by: number): [Rect, Rect] => {
  const ends = { minZ: RING.minZ + by, maxZ: RING.maxZ - by };
  // Corners at the junctions are as sharp as those in the city.
  const [wide, tight] = [RING.r - by, Math.max(0.2, PLAN.junction - by)];
  return [
    { ...ends, minX: RING.minX + by, maxX: MIDDLE - by, west: wide, east: tight },
    { ...ends, minX: MIDDLE + by, maxX: RING.maxX - by, west: tight, east: wide },
  ];
};
/** The outline, clockwise as seen from above. */
export function outline({ minX, maxX, minZ, maxZ, west, east }: Rect) {
  const middle = { x: (minX + maxX) / 2, z: minZ };
  const { start, heading, pieces } = roundedRoute(
    [
      middle,
      { x: maxX, z: minZ, r: east },
      { x: maxX, z: maxZ, r: east },
      { x: minX, z: maxZ, r: west },
      { x: minX, z: minZ, r: west },
      middle,
    ],
    0,
    0,
  );
  return simplify(trace(start, heading, pieces)).slice(0, -1);
}
const inside = (r: Rect, x: number, z: number, margin = 0) => {
  const radius = x < (r.minX + r.maxX) / 2 ? r.west : r.east;
  const u = Math.abs(x - (r.minX + r.maxX) / 2) - (r.maxX - r.minX) / 2 + radius;
  const v = Math.abs(z - (r.minZ + r.maxZ) / 2) - (r.maxZ - r.minZ) / 2 + radius;
  const d = Math.hypot(Math.max(u, 0), Math.max(v, 0)) + Math.min(Math.max(u, v), 0) - radius;
  return d < margin;
};

const KERB = PLAN.roadHalfWidth;
const EDGE = KERB + PLAN.sidewalk;
/** Everything that the ground is drawn with. */
export const SHAPES = {
  road: outer(KERB),
  edge: outer(EDGE),
  blocks: inner(KERB),
  gardens: inner(EDGE),
} as const;

/** Streets and sidewalks, grown by `margin`. */
export const isSpookyPaved = (x: number, z: number, margin = 0): boolean =>
  inside(SHAPES.edge, x, z, margin) && !SHAPES.gardens.some((g) => inside(g, x, z, -margin));
/** Anywhere in the neighborhood, up to the S-train. */
export const isInSpooky = (x: number, z: number, margin = 0): boolean => {
  const { minX, maxX, minZ, maxZ } = SPOOKY.bounds;
  return x > minX - margin && x < maxX + margin && z > minZ - margin && z < maxZ + margin;
};
/** On the raised lawns inside the ring. */
export const inSpookyBlock = (x: number, z: number): boolean =>
  SHAPES.gardens.some((g) => inside(g, x, z));

const EAST = Math.PI / 2;
const house = (
  x: number,
  z: number,
  [width, depth, height]: [number, number, number],
  look: number,
  turn = 0,
): SpookyHouse => ({
  kind: 'house',
  style: 'house',
  x,
  z,
  width,
  depth,
  height,
  turn,
  look,
  y: inSpookyBlock(x, z) ? HEIGHT.block : HEIGHT.country,
});

const STATION = { x: -16, z: 31 };
const points = level(
  closedLine({ x: STATION.x + 9, z: STATION.z }, [
    { x: 1.5, z: 31, r: 6 },
    { x: 1.5, z: 57, r: 6 },
    { x: -36.5, z: 57, r: 6 },
    { x: -36.5, z: 31, r: 6 },
  ]),
  HEIGHT.country,
);
const line: RailLine = {
  points,
  stations: [nearest(points, STATION.x, STATION.z)],
  tunnels: [],
};

const yard = (x: number, z: number, width: number, depth: number): Site => ({
  x,
  z,
  width,
  depth,
  turn: 0,
  y: inSpookyBlock(x, z) ? HEIGHT.block : HEIGHT.country,
});
const graveyards: [Site, Site] = [yard(-23.6, 45.5, 6.6, 4), yard(-24, 54.3, 9, 2.5)];
/** Rows of graves with room to walk in between, leaving out where the crypt and the gates are. */
const graves: (FlatPoint & { y: number })[] = graveyards.flatMap((g, k) =>
  (k ? [-0.55] : [-1.35, 0.55]).flatMap((dz, row) =>
    Array.from({ length: k ? 6 : 5 }, (_, i) => ({
      x: g.x - g.width / 2 + 0.85 + i * (k ? 1.42 : 1.22) + (row % 2) * 0.12,
      z: g.z + dz + ((i * 7) % 3) * 0.08,
      y: g.y,
    })).filter((p) => k > 0 || row > 0 || p.x > g.x - 1.7),
  ),
);

export const SPOOKY = {
  bounds: { minX: -40, maxX: 4.5, minZ: 27.2, maxZ: 60.5 },
  line,
  /** The platform, between the S-train and the ghost train. */
  platform: { x: STATION.x, z: 29.6, turn: 0, width: 9.4, depth: 1.1, y: 0.17 } satisfies Site,
  stationHouse: { x: STATION.x, z: 28.2, width: 3.6, depth: 1.1, height: 1.15 },
  nodes,
  streets,
  /** Around both blocks, for children, and around the outside, for everybody. */
  walkways: inner(KERB + PLAN.sidewalk / 2).map((r) => ({
    points: outline(r),
    y: HEIGHT.sidewalk as number,
  })),
  promenade: { points: outline(outer(KERB + PLAN.sidewalk / 2)), y: HEIGHT.sidewalk as number },
  houses: [
    // Between the station and the street.
    house(-26.6, 34, [1.9, 1.4, 1.1], 3),
    house(-22.9, 34, [1.6, 1.4, 1.25], 0),
    house(-12.2, 34, [1.6, 1.4, 1.25], 4),
    house(-8.4, 34, [1.9, 1.4, 1.1], 1),
    // Along the west side, with their doors to the street.
    house(-33.5, 40.4, [1.8, 1.4, 1.1], 5, EAST),
    house(-33.5, 44, [1.6, 1.4, 1.25], 2, EAST),
    house(-33.5, 47.6, [1.8, 1.4, 1.1], 1, EAST),
    // Inside the blocks, and in the east.
    house(-25.4, 41.2, [1.9, 1.4, 1.1], 4),
    house(-21.9, 41.2, [1.6, 1.4, 1.25], 5),
    house(-8.7, 41.8, [1.7, 1.4, 1.15], 0),
    house(-1.2, 40.6, [1.6, 1.4, 1.2], 3),
    house(-1.2, 46.8, [1.7, 1.4, 1.1], 2),
  ] as readonly SpookyHouse[],
  /** The haunted house on its lawn. */
  mansion: { x: -12.6, z: 42, width: 3.2, depth: 2.2, height: 2.3, y: HEIGHT.block as number },
  graveyards,
  graves,
  crypt: { x: -26.05, z: 44.3, y: HEIGHT.block as number },
  pumpkins: [yard(-11.3, 46.8, 5.4, 2), yard(-12.6, 54.3, 6.4, 2.2)] as [Site, Site],
} as const;
export type SpookyTown = typeof SPOOKY;
