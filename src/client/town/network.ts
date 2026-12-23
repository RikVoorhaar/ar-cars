import { Path, reversed, trace, type PathPoint, type Piece, type Vec } from './path.ts';

/**
 * The street plan: a rounded rectangular loop, two cross streets, and an entrance road from a
 * tunnel in the west. Scenery is built from the same numbers, traffic only uses the lanes.
 */
export const PLAN = {
  /** Half extents of the loop's centreline. */
  halfX: 12.5,
  halfZ: 6,
  cornerRadius: 3.3,
  /** x of the two cross streets. */
  crossX: 5,
  /** Distance from the centreline to the middle of a lane. */
  laneOffset: 0.75,
  roadHalfWidth: 1.5,
  sidewalk: 0.55,
  /** Distance from the middle of a junction to its stop lines. */
  junction: 2.5,
  /** Where cars come out of the tunnel, and how much road is hidden inside it. */
  tunnelX: -17.2,
  tunnelDepth: 5.5,
} as const;

/** Widest vehicle that fits everywhere without touching oncoming traffic. */
export const MAX_CAR_WIDTH = 1.1;
export const MAX_CAR_LENGTH = 3.6;
/** Axles sit this fraction of the length from each end; they are what follows the path. */
const AXLE_INSET = 0.22;
const SWEEP_START = 0.1;
const SWEEP_STEP = 0.2;

export interface Lane {
  id: number;
  /** 'turn' lanes cross a junction and must be reserved; the others are plain road. */
  kind: 'road' | 'turn' | 'entrance';
  path: Path;
  /** Lanes that can follow this one. Turns always have exactly one. */
  next: number[];
  /**
   * Turn lanes that can not be used at the same time as this one. The value is how far along
   * this lane a car's tail must be before it is out of the way of that other turn.
   */
  conflicts: ReadonlyMap<number, number>;
}
export interface Junction {
  x: number;
  z: number;
  turns: number[];
}
export interface Network {
  lanes: readonly Lane[];
  junctions: readonly Junction[];
  /** Centrelines between junctions, for road markings. */
  centrelines: readonly PathPoint[][];
  entrance: number;
  /** Distance along the entrance lane at which a car's nose leaves the tunnel. */
  tunnelMouth: number;
}
export interface Pose extends Vec {
  /** Unit heading. */ hx: number;
  hz: number;
}

/** Pose of a car given a lookup for points a distance behind its front bumper. */
export function carPose(length: number, behind: (distance: number) => Vec): Pose {
  const front = behind(length * AXLE_INSET);
  const rear = behind(length * (1 - AXLE_INSET));
  const dx = front.x - rear.x;
  const dz = front.z - rear.z;
  const d = Math.hypot(dx, dz) || 1;
  return { x: (front.x + rear.x) / 2, z: (front.z + rear.z) / 2, hx: dx / d, hz: dz / d };
}

/** Penetration depth of two oriented car footprints; 0 when they are apart. */
export function overlapDepth(
  a: Pose,
  aLength: number,
  aWidth: number,
  b: Pose,
  bLength: number,
  bWidth: number,
): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  if (Math.hypot(dx, dz) > (aLength + bLength + aWidth + bWidth) / 2) return 0;
  const cos = Math.abs(a.hx * b.hx + a.hz * b.hz);
  const sin = Math.abs(a.hx * b.hz - a.hz * b.hx);
  const along = (h: Pose) => Math.abs(dx * h.hx + dz * h.hz);
  const across = (h: Pose) => Math.abs(dz * h.hx - dx * h.hz);
  return Math.max(
    0,
    Math.min(
      (aLength + bLength * cos + bWidth * sin) / 2 - along(a),
      (aWidth + bLength * sin + bWidth * cos) / 2 - across(a),
      (bLength + aLength * cos + aWidth * sin) / 2 - along(b),
      (bWidth + aLength * sin + aWidth * cos) / 2 - across(b),
    ),
  );
}

export function createNetwork(): Network {
  const { halfX: X, halfZ: Z, cornerRadius: R, crossX: C, junction: J, laneOffset } = PLAN;
  const EAST = { x: 1, z: 0 };
  const WEST = { x: -1, z: 0 };
  const SOUTH = { x: 0, z: 1 };
  const right: Piece = { radius: R, turn: Math.PI / 2 };
  const left: Piece = { radius: R, turn: -Math.PI / 2 };
  const toCorner = { line: X - R - C - J };

  const twoWay: [Vec, Vec, Piece[]][] = [
    [{ x: -C + J, z: -Z }, EAST, [{ line: 2 * (C - J) }]],
    [{ x: -C + J, z: Z }, EAST, [{ line: 2 * (C - J) }]],
    [{ x: -C, z: -Z + J }, SOUTH, [{ line: 2 * (Z - J) }]],
    [{ x: C, z: -Z + J }, SOUTH, [{ line: 2 * (Z - J) }]],
    [{ x: C + J, z: -Z }, EAST, [toCorner, right, { line: 2 * (Z - R) }, right, toCorner]],
    [{ x: -C - J, z: -Z }, WEST, [toCorner, left, { line: Z - R - J }]],
    [{ x: -X, z: J }, SOUTH, [{ line: Z - R - J }, left, toCorner]],
  ];

  const lanes: (Omit<Lane, 'conflicts'> & { conflicts: Map<number, number> })[] = [];
  const add = (kind: Lane['kind'], points: PathPoint[]) => {
    const lane = {
      id: lanes.length,
      kind,
      path: new Path(points),
      next: [] as number[],
      conflicts: new Map<number, number>(),
    };
    lanes.push(lane);
    return lane;
  };

  const centrelines: PathPoint[][] = [];
  for (const [start, heading, pieces] of twoWay) {
    centrelines.push(trace(start, heading, pieces));
    add('road', trace(start, heading, pieces, laneOffset));
    add('road', reversed(trace(start, heading, pieces, -laneOffset)));
  }
  const entranceStart = { x: PLAN.tunnelX - PLAN.tunnelDepth, z: 0 };
  const entrancePieces = [{ line: -X - J - entranceStart.x }];
  const entrance = add('entrance', trace(entranceStart, EAST, entrancePieces, laneOffset)).id;
  centrelines.push(trace({ x: PLAN.tunnelX, z: 0 }, EAST, [{ line: -X - J - PLAN.tunnelX }]));

  const junctions: Junction[] = [
    { x: -C, z: -Z },
    { x: C, z: -Z },
    { x: C, z: Z },
    { x: -C, z: Z },
    { x: -X, z: 0 },
  ].map((p) => ({ ...p, turns: [] }));

  const roads = lanes.slice();
  for (const node of junctions) {
    const near = (p: Vec) => Math.max(Math.abs(p.x - node.x), Math.abs(p.z - node.z)) < J + 0.01;
    for (const from of roads.filter((l) => near(l.path.end))) {
      for (const to of roads.filter((l) => near(l.path.start))) {
        const a = from.path.end;
        const b = to.path.start;
        const dot = a.tx * b.tx + a.tz * b.tz;
        if (dot < -0.5) continue; // no U-turns
        const ahead = (b.x - a.x) * a.tx + (b.z - a.z) * a.tz;
        const side = Math.sign(a.tx * b.tz - a.tz * b.tx);
        const piece = dot > 0.5 ? { line: ahead } : { radius: ahead, turn: (side * Math.PI) / 2 };
        const turn = add('turn', trace(a, { x: a.tx, z: a.tz }, [piece]));
        from.next.push(turn.id);
        turn.next.push(to.id);
        node.turns.push(turn.id);
      }
    }
  }

  // Two turns conflict when the largest vehicles could touch while using both.
  const sweeps = new Map<number, Pose[]>();
  for (const from of roads) {
    for (const id of from.next) {
      const turn = lanes[id]!;
      const to = lanes[turn.next[0]!]!;
      const at = (s: number) =>
        s < 0
          ? from.path.pointAt(from.path.length + s)
          : s > turn.path.length
            ? to.path.pointAt(s - turn.path.length)
            : turn.path.pointAt(s);
      const poses: Pose[] = [];
      for (let s = SWEEP_START; s < turn.path.length + MAX_CAR_LENGTH; s += SWEEP_STEP) {
        poses.push(carPose(MAX_CAR_LENGTH, (d) => at(s - d)));
      }
      sweeps.set(id, poses);
    }
  }
  for (const { turns } of junctions) {
    for (const a of turns)
      for (const b of turns) {
        if (a === b) continue;
        const last = sweeps
          .get(a)!
          .findLastIndex((p) =>
            sweeps
              .get(b)!
              .some(
                (q) =>
                  overlapDepth(p, MAX_CAR_LENGTH, MAX_CAR_WIDTH, q, MAX_CAR_LENGTH, MAX_CAR_WIDTH) >
                  0,
              ),
          );
        if (last >= 0)
          lanes[a]!.conflicts.set(b, SWEEP_START + (last + 1) * SWEEP_STEP - MAX_CAR_LENGTH);
      }
  }

  return { lanes, junctions, centrelines, entrance, tunnelMouth: PLAN.tunnelDepth };
}
