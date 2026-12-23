import type { CityLayout, Crossing, FlatPoint, RailLine, SolidPoint } from './layoutTypes.ts';
import { trace } from './path.ts';
import { PERCHES } from './perches.ts';
import {
  blocks,
  footpaths,
  HEIGHT,
  NODES,
  PLAN,
  RIVER,
  riverX,
  roundedRoute,
  SEA,
} from './plan.ts';

/**
 * Where everything in the city is. The scenery draws exactly these buildings, and leaves the
 * sites, the railway and the river free for the life in the city.
 */
export type BuildingStyle =
  | 'house'
  | 'canal'
  | 'tower'
  | 'bakery'
  | 'toys'
  | 'icecream'
  | 'fruit'
  | 'flowers'
  | 'books'
  | 'garage'
  | 'fire'
  | 'school'
  | 'station'
  | 'petrol'
  | 'boathouse'
  | 'castle'
  | 'warehouse'
  | 'shed'
  | 'glasshouse'
  | 'roundtower'
  | 'balconies'
  | 'market'
  | 'museum'
  | 'cafe'
  | 'greenroof';
export type Building = CityLayout['buildings'][number] & {
  style: BuildingStyle;
  /** Height of the ground here. */
  y: number;
  /** Picks the colors. */
  look: number;
};

const KIND: Partial<Record<BuildingStyle, Building['kind']>> = {
  house: 'house',
  canal: 'house',
  tower: 'tower',
  station: 'station',
  fire: 'other',
  school: 'other',
  petrol: 'other',
  boathouse: 'other',
  castle: 'other',
  warehouse: 'other',
  shed: 'other',
  glasshouse: 'tower',
  roundtower: 'tower',
  balconies: 'tower',
  market: 'other',
  museum: 'other',
  cafe: 'other',
  greenroof: 'other',
};
const EAST = Math.PI / 2;

/** Width, depth and height are those of the walls; roofs and awnings stick out a little. */
const building = (
  style: BuildingStyle,
  x: number,
  z: number,
  [width, depth, height]: [number, number, number],
  look = 0,
  turn = 0,
  y: number = HEIGHT.country,
): Building => ({ kind: KIND[style] ?? 'shop', style, x, z, width, depth, height, turn, look, y });

const IN = HEIGHT.block;
export const BUILDINGS: readonly Building[] = [
  // Downtown: shops along the northernmost street, towers behind them.
  building('books', -9, -19.3, [2.4, 1.6, 1.4], 0),
  building('bakery', -6.35, -19.3, [2.4, 1.6, 1.4], 1),
  building('toys', -3.7, -19.3, [2.4, 1.6, 1.5], 2),
  building('fruit', -1.05, -19.3, [2.4, 1.6, 1.4], 3),
  building('flowers', 1.6, -19.3, [2.4, 1.6, 1.4], 4),
  building('icecream', 10.6, -19.35, [2.4, 1.6, 1.4], 5),
  building('tower', -8.95, -21.5, [2.5, 2.2, 4.6], 0),
  building('tower', -6, -21.5, [2.4, 2.2, 6.8], 1),
  building('tower', -3, -21.5, [2.6, 2.2, 5.4], 2),
  building('tower', -0.1, -21.5, [2.2, 2.2, 7.6], 3),
  building('tower', 2.7, -21.5, [2.5, 2.2, 5], 4),
  building('tower', 11.15, -21.5, [2.5, 2.2, 5.8], 5),
  // Next to the fair.
  building('toys', -16.1, -9, [2.4, 1.6, 1.4], 1, EAST),
  building('icecream', -16.1, -11.9, [2.4, 1.6, 1.4], 0, EAST),
  // On the square.
  building('bakery', -9.45, -1.5, [2.4, 1.6, 1.3], 4, EAST, IN),
  building('flowers', -9.45, 1.5, [2.4, 1.6, 1.3], 2, EAST, IN),
  // Public buildings.
  building('fire', -21.2, 1.3, [2.9, 2.6, 1.8], 0, 0, IN),
  building('school', 20.7, -10.7, [5.2, 2.2, 1.7], 0),
  building('station', -6.2, 20.2, [4.6, 1.3, 1.3], 0),
  building('petrol', -21.4, 20.4, [1.5, 1.4, 1.1], 0),
  building('garage', -14.4, 20.5, [2.8, 1.6, 1.3], 3),
  building('boathouse', 3.2, 12.6, [1.5, 1.5, 0.95], 1, EAST, IN),
  // Beyond the railway, for explorers.
  building('castle', -34.6, -19.8, [5, 4, 2.2], 0),
  // Tall narrow houses along the river.
  building('canal', 4.1, -8.6, [1.45, 1.6, 1.7], 0, EAST, IN),
  building('canal', 4.1, -7.05, [1.45, 1.6, 1.95], 1, EAST, IN),
  building('canal', 4.1, -5.5, [1.45, 1.6, 1.6], 2, EAST, IN),
  building('canal', 4.1, -3.95, [1.45, 1.6, 1.85], 3, EAST, IN),
  building('canal', 4.1, -2.4, [1.45, 1.6, 1.7], 4, EAST, IN),
  // Homes with gardens.
  building('house', 19.4, 9.3, [1.9, 1.5, 1.1], 0, 0, IN),
  building('house', 22.4, 9, [1.6, 1.4, 1.3], 1, 0, IN),
  building('house', 17.5, 12.9, [1.7, 1.4, 1.2], 2, 0, IN),
  building('house', 20.5, 13, [1.9, 1.4, 1], 3, 0, IN),
  building('house', 10.7, 9.9, [1.8, 1.4, 1.1], 4, EAST, IN),
  building('house', 10.9, 12.45, [1.7, 1.3, 1.2], 5, EAST, IN),
  building('house', 2.6, 20.7, [1.8, 1.4, 1.1], 2),
  building('house', 12.6, 20.6, [1.9, 1.4, 1.1], 1),
  building('house', 15.9, 20.8, [1.6, 1.4, 1.3], 4),
  building('house', 19.2, 20.6, [1.9, 1.4, 1.1], 5),
  building('house', 22.4, 20.3, [1.6, 1.3, 1.15], 0),
  building('house', 26.6, 20.5, [1.9, 1.4, 1.1], 3),
  building('house', 30, 20.6, [1.6, 1.4, 1.25], 2),
  // Narrow houses in all colors along the harbor, with the river in between.
  ...[1.9, 2.3, 1.7, 2.1, 2.45].map((h, i) =>
    building('canal', -4.6 + i * 1.72, -39, [1.6, 1.6, h], [3, 5, 1, 6, 2][i]),
  ),
  ...[2.2, 1.8, 2.5, 2, 1.75, 2.35, 2.05].map((h, i) =>
    building('canal', 10.7 + i * 1.72, -39, [1.6, 1.6, h], [0, 7, 1, 4, 5, 3, 2][i]),
  ),
  building('warehouse', 23.6, -39.2, [2.7, 1.9, 2.1], 0),
  building('shed', 60.4, -27.4, [4, 3.6, 1.75], 0, -EAST),
  // The new quarter by the metro.
  building('glasshouse', 38, -19.6, [2.7, 2.5, 5.2], 0),
  building('roundtower', 42.3, -19.6, [2.8, 2.8, 4], 0),
  building('balconies', 46.4, -19.6, [2.7, 2.4, 3.3], 0),
  building('cafe', 46.8, -10.2, [2.6, 1.5, 1.1], 0),
  building('greenroof', 30.1, -2.3, [2.1, 1.9, 1.5], 0, EAST),
  building('greenroof', 30.1, 1.1, [2.1, 1.9, 2.1], 1, EAST),
  building('greenroof', 30.1, 4.5, [2.1, 1.9, 1.5], 2, EAST),
  building('greenroof', 30.1, 7.9, [2.1, 1.9, 2.1], 3, EAST),
  building('greenroof', 30.1, 11.3, [2.1, 1.9, 1.5], 4, EAST),
  building('market', 39.2, -1.6, [4, 3, 1.5], 0),
  building('museum', 44, -0.9, [2.6, 2.6, 1.3], 0),
];

/** Middles of the stops, on the track. */
export const S_STATIONS = [
  { x: -6.2, z: 25.9 },
  { x: 58.3, z: -1 },
  { x: 17.5, z: -46.8 },
  { x: -26, z: -46.8 },
] as const;
export const METRO_STATIONS = [
  { x: 19, z: -24.4 },
  { x: 38, z: -24.4 },
  { x: -22, z: -21.3 },
] as const;
export const TRAM_STOPS = [
  { x: 33, z: -17.5 },
  { x: 34.6, z: 5 },
  { x: 43, z: 11 },
  { x: 52.8, z: -9 },
  { x: 43, z: -29.9 },
] as const;

type Corner = FlatPoint & { r?: number };
const SPACING = 0.5;

/** Evenly spaced points along a closed line with rounded corners. It starts halfway a straight. */
function closedLine(start: FlatPoint, corners: readonly Corner[]): FlatPoint[] {
  const { start: from, heading, pieces } = roundedRoute([start, ...corners, start], 0, 0);
  // The last point is the first one again.
  return evenly(trace(from, heading, pieces)).slice(0, -1);
}

/** The same line with its points at about `SPACING`. */
function evenly(line: readonly FlatPoint[]): FlatPoint[] {
  const at = [0];
  for (let i = 1; i < line.length; i++)
    at.push(at[i - 1]! + Math.hypot(line[i]!.x - line[i - 1]!.x, line[i]!.z - line[i - 1]!.z));
  const length = at.at(-1)!;
  const n = Math.round(length / SPACING);
  let k = 0;
  return Array.from({ length: n + 1 }, (_, i) => {
    const s = (i / n) * length;
    while (k < line.length - 2 && at[k + 1]! < s) k++;
    const t = (s - at[k]!) / (at[k + 1]! - at[k]!);
    const [a, b] = [line[k]!, line[k + 1]!];
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
  });
}

const nearest = (points: readonly FlatPoint[], x: number, z: number) =>
  points.reduce(
    (best, p, i) =>
      Math.hypot(p.x - x, p.z - z) < Math.hypot(points[best]!.x - x, points[best]!.z - z)
        ? i
        : best,
    0,
  );

const level = (points: readonly FlatPoint[], y: number): SolidPoint[] =>
  points.map(({ x, z }) => ({ x, y, z }));

/** Middle of the railway, on the ground. It runs clockwise, seen from above. */
const railway = level(
  closedLine({ x: -34.2, z: 2.75 }, [
    { x: -34.2, z: -4.5, r: 6 },
    { x: -40.6, z: -13, r: 6 },
    { x: -40.6, z: -44, r: 5 },
    // Around the rail yard.
    { x: 68, z: -44, r: 5 },
    { x: 68, z: -24, r: 5 },
    { x: 55.5, z: -24, r: 5.8 },
    { x: 55.5, z: 22.9, r: 8 },
    { x: -26.5, z: 22.9, r: 6 },
    { x: -34.2, z: 14.5, r: 6 },
  ]),
  HEIGHT.country,
);

/** The S-train stays outside the railway all the way around, so it never meets a street. */
const sTrain: RailLine = (() => {
  const points = level(
    closedLine({ x: -38.2, z: 2.75 }, [
      { x: -38.2, z: -5.5, r: 7 },
      { x: -43.3, z: -13.5, r: 7 },
      { x: -43.3, z: -46.8, r: 8 },
      { x: 70.8, z: -46.8, r: 8 },
      { x: 70.8, z: -21.2, r: 7 },
      { x: 58.3, z: -21.2, r: 5.2 },
      { x: 58.3, z: 25.9, r: 10 },
      { x: -28, z: 25.9, r: 8 },
      { x: -38.2, z: 15, r: 8 },
    ]),
    HEIGHT.country,
  );
  return {
    points,
    stations: S_STATIONS.map((p) => nearest(points, p.x, p.z)),
    tunnels: [[nearest(points, -38.2, 10.5), nearest(points, -38.2, -0.1)]],
  };
})();

/**
 * Heights along a closed line through [index, height] pairs, rounded off where slopes meet; the
 * first is at 0.
 */
function slopes(count: number, at: readonly (readonly [number, number])[], ease: number): number[] {
  const height = (i: number) => {
    const wrapped = ((i % count) + count) % count;
    const last = at.findLastIndex(([k]) => k <= wrapped);
    const [k0, y0] = at[last]!;
    const [k1, y1] = at[last + 1] ?? [count, at[0]![1]];
    return y0 + ((y1 - y0) * (wrapped - k0)) / (k1 - k0);
  };
  return Array.from({ length: count }, (_, i) => {
    let sum = 0;
    for (let k = -ease; k <= ease; k++) sum += height(i + k);
    return sum / (2 * ease + 1);
  });
}

/** Top of the viaduct's deck. */
export const DECK = 3.2;
/** Mouths of the metro's tunnel. */
export const METRO_PORTALS = {
  west: { x: -31, z: -0.4 },
  east: { x: 43.6, z: -13 },
} as const;
const metro: RailLine = (() => {
  const flat = closedLine({ x: 10, z: -24.4 }, [
    { x: 50.2, z: -24.4, r: 5 },
    { x: 50.2, z: -13, r: 5 },
    // Below ground from here, under the old town and the river.
    { x: -24, z: -13, r: 5 },
    // Up again inside the hill.
    { x: -24, z: 9, r: 3.4 },
    { x: -31, z: 9, r: 3.4 },
    { x: -31, z: -21.3, r: 5 },
    { x: -16.6, z: -21.3, r: 6 },
    { x: -12.4, z: -24.4, r: 6 },
  ]);
  const at = (x: number, z: number) => nearest(flat, x, z);
  const { east, west } = METRO_PORTALS;
  const down = at(east.x, east.z);
  const up = at(west.x, west.z);
  const y = slopes(
    flat.length,
    [
      [0, DECK],
      [at(43.4, -24.4), DECK],
      [down, 0.15],
      // Steeper where nobody sees it.
      [down + 5, -0.19],
      [down + 24, -3.1],
      [up - 24, -3.1],
      [up - 5, -0.19],
      [up, 0.15],
      [at(-26.8, -21.3), DECK],
    ],
    4,
  );
  return {
    points: flat.map((p, i) => ({ x: p.x, y: y[i]!, z: p.z })),
    stations: METRO_STATIONS.map((p) => at(p.x, p.z)),
    tunnels: [[down, up]],
  };
})();

/** Runs beside the streets of the new quarter and crosses them where NODES says so. */
const lightRail: RailLine = (() => {
  const flat = closedLine({ x: 33, z: -20 }, [
    { x: 33, z: -12.2, r: 3 },
    { x: 34.6, z: -9.6, r: 3 },
    { x: 34.6, z: 20.8, r: 2.8 },
    { x: 43, z: 20.8, r: 2.8 },
    { x: 43, z: 5.15, r: 3 },
    { x: 52.8, z: 5.15, r: 3 },
    { x: 52.8, z: -29.9, r: 3 },
    { x: 33, z: -29.9, r: 3 },
  ]);
  const streets = NODES.filter((n) => n.kind === 'rails');
  const points = flat.map((p) => {
    // Up to the level of a street, over the width of its sidewalks too.
    const near = Math.min(...streets.map((n) => Math.hypot(n.x - p.x, n.z - p.z)));
    const t = Math.min(1, Math.max(0, (near - PLAN.roadHalfWidth - PLAN.sidewalk) / 1.5));
    return { x: p.x, y: HEIGHT.country * t, z: p.z };
  });
  return {
    points,
    stations: TRAM_STOPS.map((p) => nearest(points, p.x, p.z)),
    tunnels: [],
  };
})();

const crossings: Crossing[] = NODES.filter((n) => n.kind === 'rails').map(({ x, z }, id) => {
  const { points } = lightRail;
  const index = nearest(points, x, z);
  const [a, b] = [points[index - 1]!, points[index + 1]!];
  const alongX = Math.abs(b.x - a.x) > Math.abs(b.z - a.z);
  return { id, x, z, turn: alongX ? 0 : EAST, index, roadWidth: 2 * PLAN.roadHalfWidth };
});

/** The straight part of the sidings; their switches lie outside of it. */
const YARD = { x: 52, z: -37.2, turn: 0, width: 22, depth: 11.86, y: HEIGHT.country };
/** Where the sidings leave the railway in the north, and where they join it in the east. */
const SWITCH = { x: 23.5, z: -44 };
const EXIT = 68;
/**
 * They fan out from one diagonal track, and each one curves onto the railway again at the other
 * end, so that trains always drive through in the same direction.
 */
const sidings = Array.from({ length: 7 }, (_, i) => {
  const dz = 1.7 * (i + 1);
  const { x, z } = SWITCH;
  const corners: Corner[] = [
    { x, z },
    { x: x + 1.3, z, r: 2.9 },
    { x: x + 1.3 + dz, z: z + dz, r: 2.9 },
    { x: EXIT, z: z + dz, r: 3 },
    { x: EXIT, z: z + dz + 3.2 },
  ];
  const { start, heading, pieces } = roundedRoute(corners, 0, 0);
  const points = level(evenly(trace(start, heading, pieces)), YARD.y);
  const along = (x: number) => points.findIndex((p) => p.x >= x) * SPACING;
  return {
    points,
    // Clear of the diagonal track, and of the trains that leave from the other sidings.
    from: along(x + 1.3 + dz + 3.6),
    to: along(EXIT - 4),
  };
});

/** Middles of the places along the quay, between the jetties. */
export const BERTHS = Array.from({ length: 6 }, (_, i) => -11.5 + i * 4.5);
/** How far the jetties reach into the sea, and where the boats pass them. */
export const JETTY_END = 68.6;
const LANE = 71.6;
/** Boats go around an island, southwards along the port. */
const seaLane = level(
  closedLine({ x: LANE, z: 3 }, [
    { x: LANE, z: 25, r: 4 },
    { x: 84, z: 25, r: 4 },
    { x: 84, z: -15, r: 4 },
    { x: LANE, z: -15, r: 3 },
  ]),
  SEA.level,
);
/** From the quay, with the bow to the sea, onto the lane. */
const berths = BERTHS.map((z) => {
  const { start, heading, pieces } = roundedRoute(
    [
      { x: SEA.quay + 0.3, z },
      { x: LANE, z, r: 2.6 },
      { x: LANE, z: z + 3 },
    ],
    0,
    0,
  );
  return level(evenly(trace(start, heading, pieces)), SEA.level);
});

/** Where the platform is. */
export const PLATFORM = { x: -6.2, z: 21.5, width: 7.6, depth: 1.1, y: 0.17 } as const;

export const LAYOUT: CityLayout = {
  bounds: { minX: -45, maxX: 86, minZ: -48.6, maxZ: 27.5 },
  sites: {
    fair: { x: -22.2, z: -11.3, turn: 0, width: 8.2, depth: 7.2, y: HEIGHT.country },
    construction: { x: -6.15, z: -10.1, turn: 0, width: 8, depth: 6, y: IN },
    helipad: { x: -17.2, z: 0.2, turn: 0, width: 5, depth: 5, y: IN },
    square: { x: -5.12, z: 0.04, turn: 0, width: 6, depth: 6, y: IN },
    football: { x: -18.8, z: 10, turn: 0, width: 8, depth: 5, y: IN },
    pond: { x: -6.25, z: 11.6, turn: 0, width: 7, depth: 5, y: IN },
    playground: { x: 20.6, z: 0.3, turn: 0, width: 6, depth: 5, y: IN },
    farm: { x: 20.9, z: -17, turn: 0, width: 9, depth: 7, y: HEIGHT.country },
    zoo: { x: -26.75, z: -33.1, turn: 0, width: 24, depth: 17, y: HEIGHT.country },
    railYard: YARD,
  },
  // The light rail cuts the sidewalks inside the new quarter, which has footpaths instead.
  walkways: [...blocks.filter((b) => !b.some((p) => p.x > 40)), ...footpaths].map((points) => ({
    points: points.map(({ x, z }) => ({ x, z })),
    y: HEIGHT.sidewalk,
  })),
  railway,
  station: nearest(railway, PLATFORM.x, 22.9),
  rails: { sTrain, metro, lightRail },
  crossings,
  railYard: { sidings },
  perches: PERCHES,
  river: {
    // Both ends are out of sight, so a boat can turn around there.
    points: Array.from({ length: 90 }, (_, i) => ({
      x: riverX(-55 + i),
      y: RIVER.level,
      z: -55 + i,
    })),
    closed: false,
  },
  port: { lane: seaLane, berths },
  buildings: BUILDINGS.map(({ x, z, width, depth, height, turn, kind }) => ({
    x,
    z,
    width,
    depth,
    height,
    turn,
    kind,
  })),
};
