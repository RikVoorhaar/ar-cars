import { trace, type PathPoint, type Piece, type Vec } from './path.ts';

/**
 * The street plan: where the junctions, the streets between them and the river are. Lanes,
 * sidewalks, blocks and scenery are all derived from it.
 */
export const PLAN = {
  /** Distance from the centreline to the middle of a lane. */
  laneOffset: 0.75,
  roadHalfWidth: 1.5,
  sidewalk: 0.55,
  /** Distance from the middle of a junction to its stop lines. */
  junction: 2.5,
  /** Where cars come out of the tunnel, and how much road is hidden inside it. */
  tunnelX: -29.3,
  tunnelZ: 5.3,
  tunnelDepth: 5,
  /** From the outer edge of the tracks at a level crossing to the stop lines in front of it. */
  railCrossing: 0.35,
} as const;

/** Measures of the roundabout. */
export const ROUNDABOUT = {
  /** Distance from the middle to the stop lines. */
  reach: 4.2,
  lane: 2.6,
  laneFillet: 3,
  kerb: 3.75,
  kerbFillet: 0.9,
  island: 1.65,
} as const;

/** Heights of the ground: outside the streets, on sidewalks, inside the blocks. */
export const HEIGHT = { country: -0.05, sidewalk: 0.07, block: 0.11 } as const;

export interface PlanNode extends Vec {
  /** At 'rails' trains cross a street; cars go straight on, one way or the other. */
  kind: 'cross' | 'roundabout' | 'tunnel' | 'rails';
  /** At 'rails': how far the tracks reach along the street, from the middle. */
  half?: number;
  /** An arm in the direction x, z that is longer, across the tracks of another node. */
  far?: { x: number; z: number; reach: number; over: number };
}
/** The light rail has a single track. */
export const SINGLE_TRACK = 0.95;
/** The level crossing on the way to the construction site: the railway and the S-train together. */
export const OVERPASS = { x: 21, railway: -44, sTrain: -46.8 } as const;
/**
 * The way to the farm crosses the same two lines in the south. There is no room for a car between
 * the junction in front of them and the tracks, so cars cross both in one go: the southern arm of
 * that junction reaches to the other side.
 */
export const FARM_ROAD = { x: 26, junction: 16.8, railway: 22.9, sTrain: 25.9 } as const;
const FARM_CROSSING = 26;
const farmCrossing = {
  x: FARM_ROAD.x,
  z: (FARM_ROAD.railway + FARM_ROAD.sTrain) / 2,
  half: (FARM_ROAD.sTrain - FARM_ROAD.railway) / 2 + SINGLE_TRACK,
};
/** The street along the harbor. */
export const QUAY_Z = -35.5;

export const NODES: readonly PlanNode[] = [
  { x: -25, z: 5.3, kind: 'cross' }, // 0, where the tunnel road arrives
  { x: -12.5, z: -5, kind: 'cross' }, // 1
  { x: -12.5, z: 5.3, kind: 'cross' }, // 2
  { x: -12.5, z: 16.8, kind: 'cross' }, // 3
  { x: 0, z: -16, kind: 'cross' }, // 4
  { x: 0, z: -5, kind: 'cross' }, // 5
  { x: 0, z: 5.3, kind: 'cross' }, // 6
  { x: 0, z: 16.8, kind: 'cross' }, // 7
  { x: 14, z: -6.5, kind: 'cross' }, // 8
  { x: 14, z: 5.3, kind: 'roundabout' }, // 9
  { x: 14, z: 16.8, kind: 'cross' }, // 10
  { x: 26, z: 5.3, kind: 'cross' }, // 11
  { x: PLAN.tunnelX - PLAN.tunnelDepth, z: PLAN.tunnelZ, kind: 'tunnel' }, // 12
  { x: -12.5, z: -16, kind: 'cross' }, // 13, to the zoo and the harbor
  { x: 26, z: -6.5, kind: 'cross' }, // 14
  {
    x: FARM_ROAD.x,
    z: FARM_ROAD.junction,
    kind: 'cross',
    far: {
      x: 0,
      z: 1,
      reach: farmCrossing.z + farmCrossing.half + PLAN.railCrossing - FARM_ROAD.junction,
      over: FARM_CROSSING,
    },
  }, // 15, to the farm
  { x: 34.6, z: -6.5, kind: 'rails' }, // 16
  { x: 48, z: 5.15, kind: 'rails' }, // 17
  { x: 43, z: 16.8, kind: 'rails' }, // 18
  { x: 34.6, z: 16.8, kind: 'rails' }, // 19
  { x: -12.5, z: QUAY_Z, kind: 'cross' }, // 20, where the bridge to the racing area begins
  { x: OVERPASS.x, z: QUAY_Z, kind: 'cross' }, // 21, to the construction site
  {
    x: OVERPASS.x,
    z: (OVERPASS.railway + OVERPASS.sTrain) / 2,
    kind: 'rails',
    half: (OVERPASS.railway - OVERPASS.sTrain) / 2 + SINGLE_TRACK,
  }, // 22
  { x: OVERPASS.x, z: -56, kind: 'cross' }, // 23, the construction site
  { x: 36, z: -56, kind: 'cross' }, // 24
  { x: 36, z: -76, kind: 'cross' }, // 25
  { ...farmCrossing, kind: 'rails' }, // 26, on an arm of 15
  { x: FARM_ROAD.x, z: 34.3, kind: 'cross' }, // 27, the farm
  { x: 41, z: 34.3, kind: 'cross' }, // 28
  { x: 41, z: 56, kind: 'cross' }, // 29
];
/** Where the bridge to the racing area begins. */
export const BRIDGE_NODE = 20;
/** Junctions of the construction site. */
export const SITE_NODES: readonly number[] = [23, 24, 25];
/** Junctions of the farm. */
export const FARM_NODES: readonly number[] = [27, 28, 29];
const TUNNEL_NODE = 12;

/** Streets as [from, to, rounded corners on the way]. */
export type StreetPlan = readonly (readonly [
  number,
  number,
  readonly { x: number; z: number; r: number }[],
])[];
const STREETS: StreetPlan = [
  [0, 1, [{ x: -25, z: -5, r: 4 }]],
  [0, 2, []],
  [0, 3, [{ x: -25, z: 16.8, r: 5 }]],
  [1, 2, []],
  [2, 3, []],
  [1, 13, []],
  [13, 4, []],
  [1, 5, []],
  [2, 6, []],
  [3, 7, []],
  [4, 5, []],
  [5, 6, []],
  [6, 7, []],
  [4, 8, [{ x: 14, z: -16, r: 5 }]],
  [6, 9, []],
  [7, 10, []],
  [8, 9, []],
  [9, 10, []],
  [8, 14, []],
  [14, 11, []],
  [9, 11, []],
  [10, 15, []],
  [11, 15, []],
  // Along the harbor and back past the farm.
  [13, 20, []],
  [20, 21, []],
  [
    21,
    14,
    [
      { x: 29.4, z: QUAY_Z, r: 4 },
      { x: 29.4, z: -14.9, r: 4 },
      { x: 26, z: -11.5, r: 4 },
    ],
  ],
  // Around the new quarter.
  [14, 16, []],
  [16, 17, [{ x: 48, z: -6.5, r: 4 }]],
  [17, 18, [{ x: 48, z: 16.8, r: 3.5 }]],
  [18, 19, []],
  [19, 15, []],
  // Across the tracks to the construction site, and around it.
  [21, 22, []],
  [22, 23, []],
  [23, 24, []],
  [24, 25, []],
  [23, 25, [{ x: OVERPASS.x, z: -76, r: 4 }]],
  [
    24,
    25,
    [
      { x: 50, z: -56, r: 4 },
      { x: 50, z: -76, r: 4 },
    ],
  ],
  [TUNNEL_NODE, 0, []],
  // Around the fields of the farm.
  [15, 27, []],
  [27, 28, []],
  [28, 29, []],
  [27, 29, [{ x: FARM_ROAD.x, z: 56, r: 4 }]],
  [
    28,
    29,
    [
      { x: 56, z: 34.3, r: 4 },
      { x: 56, z: 56, r: 4 },
    ],
  ],
];

/** A centreline between two stop lines, ready for `trace`. */
export interface Street {
  from: number;
  to: number;
  start: Vec;
  heading: Vec;
  pieces: Piece[];
  /** Part of the racing area: the bridge to it, or the circuit, which goes one way. */
  race?: 'bridge' | 'circuit';
}

/** How far a junction reaches on its arm in this direction. */
const reachOf = (node: PlanNode, arm: Vec) => {
  const { far } = node;
  if (far && far.x * arm.x + far.z * arm.z > 0.5) return far.reach;
  return {
    roundabout: ROUNDABOUT.reach,
    cross: PLAN.junction,
    rails: (node.half ?? SINGLE_TRACK) + PLAN.railCrossing,
    tunnel: 0,
  }[node.kind];
};
const towards = (a: Vec, b: Vec): Vec => {
  const d = Math.hypot(b.x - a.x, b.z - a.z);
  return { x: (b.x - a.x) / d, z: (b.z - a.z) / d };
};

export function roundedRoute(
  points: readonly { x: number; z: number; r?: number }[],
  startCut: number,
  endCut: number,
): { start: Vec; heading: Vec; pieces: Piece[] } {
  const pieces: Piece[] = [];
  const first = points[0]!;
  let start: Vec = first;
  let heading: Vec = { x: 1, z: 0 };
  let used = startCut;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const d = { x: (b.x - a.x) / length, z: (b.z - a.z) / length };
    if (i === 1) {
      heading = d;
      start = { x: a.x + d.x * startCut, z: a.z + d.z * startCut };
    }
    const c = points[i + 1];
    if (!c) {
      pieces.push({ line: length - used - endCut });
      break;
    }
    const next = Math.hypot(c.x - b.x, c.z - b.z);
    const e = { x: (c.x - b.x) / next, z: (c.z - b.z) / next };
    const turn = Math.atan2(d.x * e.z - d.z * e.x, d.x * e.x + d.z * e.z);
    const radius = b.r ?? 1;
    const cut = radius * Math.tan(Math.abs(turn) / 2);
    pieces.push({ line: length - used - cut }, { radius, turn });
    used = cut;
  }
  return { start, heading, pieces };
}

export const layStreets = (nodes: readonly PlanNode[], plan: StreetPlan): Street[] =>
  plan.map(([from, to, corners]) => {
    const [a, b] = [nodes[from]!, nodes[to]!];
    return {
      from,
      to,
      ...roundedRoute(
        [a, ...corners, b],
        reachOf(a, towards(a, corners[0] ?? b)),
        reachOf(b, towards(b, corners.at(-1) ?? a)),
      ),
    };
  });
export const streets: readonly Street[] = layStreets(NODES, STREETS);

/** The way around a roundabout: in at `offset` right of the arm's middle, out after `turn`. */
export function roundaboutPieces(
  offset: number,
  radius: number,
  fillet: number,
  turn: number,
): Piece[] {
  const across = offset + fillet;
  const reach = Math.sqrt((radius + fillet) ** 2 - across ** 2);
  const bend = Math.acos(across / (radius + fillet));
  const line = { line: ROUNDABOUT.reach - reach };
  return [
    line,
    { radius: fillet, turn: bend },
    { radius, turn: turn - 2 * bend },
    { radius: fillet, turn: bend },
    line,
  ];
}

/** A street in one of its two directions. */
/** Around a corner that is this far ahead, to a point this far beyond it. */
export function bendPieces(ahead: number, beyond: number, turn: number): Piece[] {
  if (Math.abs(ahead - beyond) < 1e-6) return [{ radius: ahead, turn }];
  const radius = Math.min(ahead, beyond);
  const bend = { radius, turn };
  return ahead > beyond ? [{ line: ahead - radius }, bend] : [bend, { line: beyond - radius }];
}

interface Way {
  from: number;
  to: number;
  start: Vec;
  heading: Vec;
  pieces: Piece[];
  /** Direction on arrival. */
  arrival: Vec;
}
const round = (d: Vec): Vec => ({ x: Math.round(d.x), z: Math.round(d.z) });
const ways: Way[] = streets.flatMap((s) => {
  const line = trace(s.start, s.heading, s.pieces);
  const end = line[line.length - 1]!;
  const arrival = round({ x: end.tx, z: end.tz });
  return [
    { ...s, heading: round(s.heading), arrival },
    {
      from: s.to,
      to: s.from,
      start: { x: end.x, z: end.z },
      heading: { x: -arrival.x, z: -arrival.z },
      pieces: s.pieces.map((p) => ('line' in p ? p : { ...p, turn: -p.turn })).reverse(),
      arrival: round({ x: -s.heading.x, z: -s.heading.z }),
    },
  ];
});
/** The way that keeps the same block on the right-hand side after `way`. */
function following(way: Way): Way | null {
  const { x, z } = way.arrival;
  for (const d of [
    { x: -z, z: x },
    { x, z },
    { x: z, z: -x },
  ]) {
    const next = ways.find((w) => w.from === way.to && w.heading.x === d.x && w.heading.z === d.z);
    if (next) return next;
  }
  return null;
}

/** From one arm of a junction to the next, `offset` right of the middle of the streets. */
function corner(from: Way, to: Way, offset: number): PathPoint[] {
  const node = NODES[from.to]!;
  const a = from.arrival;
  const reach = reachOf(node, { x: -a.x, z: -a.z });
  const away = reachOf(node, to.heading);
  const start = {
    x: node.x - a.x * reach - a.z * offset,
    z: node.z - a.z * reach + a.x * offset,
  };
  const straight = a.x === to.heading.x && a.z === to.heading.z;
  const left = to.heading.x === a.z && to.heading.z === -a.x;
  const extra = offset - PLAN.roadHalfWidth;
  const pieces: Piece[] = straight
    ? [{ line: reach + away }]
    : node.kind === 'roundabout'
      ? roundaboutPieces(
          offset,
          ROUNDABOUT.kerb + extra,
          ROUNDABOUT.kerbFillet - extra,
          Math.PI / 2,
        )
      : bendPieces(
          left ? reach + offset : reach - offset,
          left ? away + offset : away - offset,
          left ? -Math.PI / 2 : Math.PI / 2,
        );
  return trace(start, a, pieces);
}

/** The outline of a junction's asphalt. */
export function junctionOutline(node: number): PathPoint[] {
  const first = ways.find((w) => w.to === node)!;
  const out: PathPoint[] = [];
  let way = first;
  do {
    const next = following(way)!;
    out.push(...corner(way, next, PLAN.roadHalfWidth));
    way = ways.find((w) => w.to === node && isReverse(w, next))!;
  } while (way !== first);
  return out;
}
const isReverse = (a: Way, b: Way) =>
  a.arrival.x === -b.heading.x && a.arrival.z === -b.heading.z && a.to === b.from;

const SIDEWALK_MIDDLE = PLAN.roadHalfWidth + PLAN.sidewalk / 2;

/**
 * The middle of every sidewalk: one closed line around each block, with the block on the right,
 * and one along the outside of the town, open where it ends at both sides of the tunnel.
 */
export const { blocks, outside } = ((): { blocks: PathPoint[][]; outside: PathPoint[] } => {
  const closed: PathPoint[][] = [];
  let open: PathPoint[] = [];
  const done = new Set<Way>();
  const walk = (first: Way): PathPoint[] => {
    const points: PathPoint[] = [];
    let way: Way | null = first;
    while (way && !done.has(way)) {
      done.add(way);
      points.push(...trace(way.start, way.heading, way.pieces, SIDEWALK_MIDDLE));
      const next = following(way);
      if (next) points.push(...corner(way, next, SIDEWALK_MIDDLE));
      way = next;
    }
    return simplify(points);
  };
  open = walk(ways.find((w) => w.from === TUNNEL_NODE)!);
  for (const way of ways) if (!done.has(way)) closed.push(walk(way).slice(0, -1));
  return { blocks: closed, outside: open };
})();

/** The old town's blocks are raised a little; around the harbor and in the new quarter they are not. */
const isRaised = (block: readonly Vec[]) => block.every((p) => p.z > -20 && p.z < 30 && p.x < 40);
export const raisedBlocks = blocks.filter(isRaised);
export const lowBlocks = blocks.filter((block) => !isRaised(block));

/** Footpaths between the new buildings; each closes a round together with some sidewalks. */
const rounds: readonly (readonly { x: number; z: number; r: number }[])[] = [
  [
    { x: 27.775, z: -4.725, r: 0.725 },
    { x: 32.7, z: -4.725, r: 0.8 },
    { x: 32.7, z: 15.025, r: 0.8 },
    { x: 27.775, z: 15.025, r: 0.725 },
  ],
  [
    { x: 36.4, z: -4.725, r: 0.8 },
    { x: 46.225, z: -4.725, r: 2.225 },
    { x: 46.225, z: 3.3, r: 0.8 },
    { x: 41.2, z: 3.3, r: 0.8 },
    { x: 41.2, z: 15.025, r: 0.8 },
    { x: 36.4, z: 15.025, r: 0.8 },
  ],
  // The square by the metro.
  [
    { x: 35.6, z: -22.2, r: 0.8 },
    { x: 48.6, z: -22.2, r: 0.8 },
    { x: 48.6, z: -16.9, r: 0.8 },
    { x: 35.6, z: -16.9, r: 0.8 },
  ],
];
/** Rounds for walkers in the new quarter, where the sidewalks are cut by the light rail. */
export const footpaths: readonly PathPoint[][] = rounds.map((corners) => {
  const [a, b] = [corners[0]!, corners[1]!];
  const middle = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
  const { start, heading, pieces } = roundedRoute([middle, ...corners.slice(1), a, middle], 0, 0);
  return simplify(trace(start, heading, pieces)).slice(0, -1);
});

/** Drops points on straights and most of those in bends. */
export function simplify(points: readonly PathPoint[], bend = 0.16): PathPoint[] {
  const out = [points[0]!];
  const same = (a: PathPoint, b: PathPoint) => a.tx * b.tx + a.tz * b.tz > 1 - 1e-9;
  for (let i = 1; i < points.length; i++) {
    const p = points[i]!;
    const last = out[out.length - 1]!;
    if (Math.hypot(p.x - last.x, p.z - last.z) < 1e-4) continue;
    const next = points[i + 1];
    const turned = (q: PathPoint) => p.tx * q.tx + p.tz * q.tz < Math.cos(bend);
    // Always keep the points where a straight begins or ends.
    if (!next || turned(last) || turned(next) || same(last, p) !== same(p, next)) out.push(p);
  }
  return out;
}

/** Moves a line sideways; positive is to the right. */
export function shifted(points: readonly PathPoint[], offset: number): PathPoint[] {
  return points.map((p) => ({ ...p, x: p.x - p.tz * offset, z: p.z + p.tx * offset }));
}

/** The river runs from the back to the front, sunk into the ground. */
export const RIVER = {
  /** Half widths at the top of the banks and at the water line. */
  bank: 2.3,
  water: 1.9,
  level: -1.15,
} as const;
export function riverX(z: number): number {
  // Beyond the town it wanders off a little more.
  const away = Math.max(0, z - 26, -z - 47);
  return 7 + (1.2 + away * 0.06) * Math.cos((2 * Math.PI * (z + 5.1)) / 21) + away * 0.12;
}
/** The harbor basin opens onto the east side of the river; its other sides are quay walls. */
export const HARBOR = { maxX: 26, minZ: -33.35, maxZ: -26.4 } as const;
export const isHarbor = (x: number, z: number, margin = 0) =>
  x > riverX(z) && x < HARBOR.maxX + margin && z > HARBOR.minZ - margin && z < HARBOR.maxZ + margin;
/**
 * The sea in the east. A straight quay between two heights on the map; north of it the land goes on
 * for a bit, with the rail yard, and south of it is a beach.
 */
export const SEA = {
  quay: 62.2,
  north: -17.6,
  south: 14.6,
  corner: 74.4,
  level: RIVER.level,
} as const;
/** Where the land ends. */
export function coastX(z: number): number {
  if (z < SEA.north) return SEA.corner + Math.sin((z - SEA.north) * 0.16) * 1.1;
  if (z <= SEA.south) return SEA.quay;
  const t = Math.min(1, (z - SEA.south) / 12);
  return SEA.quay + 4.5 * t * t * (3 - 2 * t) + Math.sin((z - SEA.south) * 0.2) * 1.3 * t;
}
export const isSea = (x: number, z: number, margin = 0) =>
  x > SEA.quay - margin && [z - margin, z, z + margin].some((v) => x > coastX(v) - margin);
/** Whether there is water here, or a bank or quay wall that goes down to it. */
export const isRiver = (x: number, z: number, margin = 0) =>
  Math.abs(x - riverX(z)) < RIVER.bank + margin || isHarbor(x, z, margin) || isSea(x, z, margin);

export function insidePolygon(points: readonly Vec[], x: number, z: number): boolean {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i]!;
    const b = points[j]!;
    if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside;
}
