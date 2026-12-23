import type { CityLayout, FlatPoint } from './layoutTypes.ts';
import { trace } from './path.ts';
import { blocks, HEIGHT, RIVER, riverX, roundedRoute } from './plan.ts';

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
  | 'castle';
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
  building('books', -9.9, -19.3, [2.4, 1.6, 1.4], 0),
  building('bakery', -7.2, -19.3, [2.4, 1.6, 1.4], 1),
  building('toys', -4.5, -19.3, [2.4, 1.6, 1.5], 2),
  building('fruit', -1.8, -19.3, [2.4, 1.6, 1.4], 3),
  building('flowers', 0.9, -19.3, [2.4, 1.6, 1.4], 4),
  building('icecream', 10.6, -19.35, [2.4, 1.6, 1.4], 5),
  building('tower', -10, -21.5, [2.5, 2.2, 4.6], 0),
  building('tower', -7, -21.5, [2.4, 2.2, 6.8], 1),
  building('tower', -4, -21.5, [2.6, 2.2, 5.4], 2),
  building('tower', -1.1, -21.5, [2.2, 2.2, 7.6], 3),
  building('tower', 1.8, -21.5, [2.5, 2.2, 5], 4),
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
  building('castle', -34.2, -19.8, [5, 4, 2.2], 0),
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
];

/** Middle of the railway, on the ground. It runs clockwise, seen from above. */
const railway = (() => {
  const corners = [
    { x: -34.2, z: -9, r: 6 },
    { x: -25.5, z: -23.7, r: 6 },
    { x: 30.2, z: -23.7, r: 8 },
    { x: 30.2, z: 22.9, r: 8 },
    { x: -26.5, z: 22.9, r: 6 },
    { x: -34.2, z: 14.5, r: 6 },
  ];
  // Start and end halfway the last side, which is straight.
  const start = { x: -34.2, z: 2.75 };
  const { start: from, heading, pieces } = roundedRoute([start, ...corners, start], 0, 0);
  const line = trace(from, heading, pieces);
  const points: { x: number; y: number; z: number }[] = [];
  for (let i = 0; i < line.length - 3; i += 5)
    points.push({ x: line[i]!.x, y: HEIGHT.country, z: line[i]!.z });
  return points;
})();

/** Where the platform is. */
export const PLATFORM = { x: -6.2, z: 21.5, width: 7.6, depth: 1.1, y: 0.17 } as const;

const nearest = (points: readonly FlatPoint[], x: number, z: number) =>
  points.reduce(
    (best, p, i) =>
      Math.hypot(p.x - x, p.z - z) < Math.hypot(points[best]!.x - x, points[best]!.z - z)
        ? i
        : best,
    0,
  );

export const LAYOUT: CityLayout = {
  bounds: { minX: -40.5, maxX: 31.5, minZ: -25.5, maxZ: 24.5 },
  sites: {
    fair: { x: -22.2, z: -11.3, turn: 0, width: 8.2, depth: 7.2, y: HEIGHT.country },
    construction: { x: -6.15, z: -10.1, turn: 0, width: 8, depth: 6, y: IN },
    helipad: { x: -17.2, z: 0.2, turn: 0, width: 5, depth: 5, y: IN },
    square: { x: -5.12, z: 0.04, turn: 0, width: 6, depth: 6, y: IN },
    football: { x: -18.8, z: 10, turn: 0, width: 8, depth: 5, y: IN },
    pond: { x: -6.25, z: 11.6, turn: 0, width: 7, depth: 5, y: IN },
    playground: { x: 20.6, z: 0.3, turn: 0, width: 6, depth: 5, y: IN },
    farm: { x: 22.2, z: -17, turn: 0, width: 9, depth: 7, y: HEIGHT.country },
  },
  walkways: blocks.map((points) => ({
    points: points.map(({ x, z }) => ({ x, z })),
    y: HEIGHT.sidewalk,
  })),
  railway,
  station: nearest(railway, PLATFORM.x, 22.9),
  river: {
    // Both ends are out of sight, so a boat can turn around there.
    points: Array.from({ length: 63 }, (_, i) => ({
      x: riverX(-31 + i),
      y: RIVER.level,
      z: -31 + i,
    })),
    closed: false,
  },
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
