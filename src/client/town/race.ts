import type { FlatPoint, RailLine } from './layoutTypes.ts';
import { trace } from './path.ts';
import {
  BRIDGE_NODE,
  HEIGHT,
  layStreets,
  NODES,
  PLAN,
  type PlanNode,
  roundedRoute,
  type Street,
  streets,
} from './plan.ts';
import { closedLine, evenly, level } from './railLines.ts';
import type { Bounds } from './view.ts';

/**
 * The racing area in the north, behind the S-train. A bridge leads to it from the street along the
 * harbor, so all cars can come and drive laps. The steam railway takes its own fast lap around the
 * outside, next to the loop of the bullet train.
 */

/** How many times faster everything goes here. */
export const RACE_PACE = 2.5;

/** The bridge goes straight north from the corner of the street along the harbor. */
const CORNER = BRIDGE_NODE;
export const BRIDGE = {
  x: NODES[CORNER]!.x,
  /** The straight slopes; the deck lies in between. */
  south: [-37.4, -45.1],
  north: [-52.7, -60],
  top: 2.4,
  /** From here to there it is a bridge and no street. */
  from: -36.4,
  to: -61,
} as const;

/** Where the bridge meets the circuit, and the start and finish on the other side. */
export const RACE_NODES: readonly PlanNode[] = [
  { x: BRIDGE.x, z: -62.5, kind: 'cross' },
  { x: -20, z: -74, kind: 'cross' },
];
const [ENTRY, FINISH] = [NODES.length, NODES.length + 1];
export const START = RACE_NODES[1]!;

const allNodes = [...NODES, ...RACE_NODES];
/** The circuit goes one way, with two lanes: counterclockwise seen from above. */
export const raceStreets: readonly Street[] = [
  ...layStreets(allNodes, [[CORNER, ENTRY, []]]).map((s) => ({ ...s, race: 'bridge' as const })),
  ...layStreets(allNodes, [
    [
      ENTRY,
      FINISH,
      [
        { x: -7, z: -62.5, r: 3 },
        { x: -7, z: -74, r: 4.5 },
      ],
    ],
    [
      FINISH,
      ENTRY,
      [
        { x: -34, z: -74, r: 5 },
        { x: -34, z: -56, r: 5 },
        { x: -19, z: -56, r: 3.5 },
        { x: -19, z: -62.5, r: 3 },
      ],
    ],
  ]).map((s) => ({ ...s, race: 'circuit' as const })),
];

/** Everything that cars can drive on. */
export const ALL_NODES: readonly PlanNode[] = allNodes;
export const ALL_STREETS: readonly Street[] = [...streets, ...raceStreets];

/** The middle of the circuit all the way around. */
export const CIRCUIT: readonly FlatPoint[] = raceStreets
  .filter((s) => s.race === 'circuit')
  .flatMap((s) => {
    const line = trace(s.start, s.heading, s.pieces);
    const next = allNodes[s.to]!;
    return [...line, { x: next.x, z: next.z }];
  });

/** Height of the asphalt; only the bridge is not flat. */
export function roadHeight(x: number, z: number): number {
  if (Math.abs(x - BRIDGE.x) > PLAN.roadHalfWidth + 0.4 || z > BRIDGE.from || z < BRIDGE.to)
    return 0;
  const { south, north, top } = BRIDGE;
  let sum = 0;
  // Averaged over a car's length, so that the slopes begin and end gently.
  for (let k = -4; k <= 4; k++) {
    const at = z + k * 0.2;
    const up = Math.min(
      (south[0] - at) / (south[0] - south[1]),
      (at - north[1]) / (north[0] - north[1]),
    );
    sum += Math.min(1, Math.max(0, up));
  }
  return (sum / 9) * top;
}

/** How much faster one goes here: everybody speeds up on the way into the area. */
export function racePace(x: number, z: number): number {
  if (x < RACE.bounds.minX || x > RACE.bounds.maxX) return 1;
  const t = Math.min(1, Math.max(0, (-51 - z) / 7));
  return 1 + (RACE_PACE - 1) * t * t * (3 - 2 * t);
}

/** Corners of the way that the steam railway takes around the area. */
export const RACE_DETOUR = [
  { x: -40.6, z: -82, r: 9 },
  { x: -0.5, z: -82, r: 9 },
  { x: -0.5, z: -44, r: 4.5 },
];

/** The bullet train's own loop, right beside it. */
const line: RailLine = {
  points: level(
    closedLine({ x: -20, z: -80.2 }, [
      { x: -2.3, z: -80.2, r: 7.2 },
      { x: -2.3, z: -51, r: 6 },
      { x: -38.8, z: -51, r: 6 },
      { x: -38.8, z: -80.2, r: 7.2 },
    ]),
    HEIGHT.country,
  ),
  stations: [],
  tunnels: [],
};

/** Switches between both of them. */
const link = (a: FlatPoint, b: FlatPoint) => {
  const middle = (a.z + b.z) / 2;
  const { start, heading, pieces } = roundedRoute(
    [
      a,
      { x: a.x, z: middle - Math.sign(b.z - a.z) * 0.9, r: 3.4 },
      { x: b.x, z: middle + Math.sign(b.z - a.z) * 0.9, r: 3.4 },
      b,
    ],
    0,
    0,
  );
  return level(evenly(trace(start, heading, pieces)), HEIGHT.country - 0.012);
};

export const RACE = {
  bounds: { minX: -43, maxX: 1.6, minZ: -84, maxZ: -48.6 } as Bounds,
  line,
  links: [
    link({ x: -40.6, z: -60 }, { x: -38.8, z: -66 }),
    link({ x: -2.3, z: -66 }, { x: -0.5, z: -60 }),
  ],
  /** Where the steam railway and the S-train cross at the same level. */
  diamonds: [
    { x: -40.6, z: -44.79 },
    { x: -0.17, z: -46.8 },
  ],
  /** Seats for the audience, along the straight with the finish. */
  stands: [
    { x: -27.6, z: -77.65, width: 9.4, depth: 2.7 },
    { x: -12.8, z: -77.65, width: 8, depth: 2.7 },
  ],
  pits: { x: -26.4, z: -67.6, width: 9, depth: 2.2 },
  tower: { x: -19.6, z: -67.6, width: 1.8, depth: 1.8 },
  podium: { x: -13.6, z: -67.8, width: 3.4, depth: 1.4 },
  /** Shows the fastest car of all. */
  turntable: { x: -6.9, z: -56.2, width: 3.4, depth: 3.4 },
};
export type RaceTown = typeof RACE;

export function isInRace(x: number, z: number, margin = 0): boolean {
  const { minX, maxX, minZ, maxZ } = RACE.bounds;
  return x > minX - margin && x < maxX + margin && z > minZ - margin && z < maxZ + margin;
}
export const isOnBridge = (x: number, z: number, margin = 0): boolean =>
  Math.abs(x - BRIDGE.x) < PLAN.roadHalfWidth + 0.35 + margin &&
  z < BRIDGE.from + margin &&
  z > BRIDGE.to - margin;
