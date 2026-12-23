import { Path, reversed, trace, type PathPoint, type Piece, type Vec } from './path.ts';
import {
  bendPieces,
  FARM_NODES,
  PLAN,
  ROUNDABOUT,
  roundaboutPieces,
  SITE_NODES,
  type PlanNode,
  type Street,
} from './plan.ts';
import { ALL_NODES, ALL_STREETS, RACE_PACE, racePace } from './race.ts';

/** Widest vehicle that fits everywhere without touching oncoming traffic. */
export const MAX_CAR_WIDTH = 1.1;
export const MAX_CAR_LENGTH = 3.6;
const MIN_CAR_LENGTH = 1.8;
/** Axles sit this fraction of the length from each end; they are what follows the path. */
const AXLE_INSET = 0.22;
const SWEEP_START = 0.1;
const SWEEP_STEP = 0.2;
/** A little wider, for the lengths in between. */
const SWEEP_WIDTH = MAX_CAR_WIDTH + 0.16;

export interface Lane {
  id: number;
  /** 'turn' lanes cross a junction and must be reserved; the others are plain road. */
  kind: 'road' | 'turn' | 'entrance';
  path: Path;
  /** Lanes that can follow this one. Turns always have exactly one. */
  next: number[];
  /** For the short lanes across the tracks: the id of that crossing. */
  crossing?: number;
  /** In the racing area. Only race cars use the inner lane of the circuit. */
  race?: 'bridge' | 'inner' | 'outer';
  /** On the construction site, whose own vehicles never leave it. */
  site?: boolean;
  /** On the farm, whose own tractors never leave it either. */
  farm?: boolean;
  /** How many times faster cars go here than elsewhere. */
  pace?: (s: number) => number;
  /** Turn lanes that share space with this one. */
  conflicts: ReadonlyMap<number, Conflict>;
}
/** Where a turn meets another turn, as distances along it. */
export interface Conflict {
  /** A front bumper that stays before this is still out of the other's way. */
  enter: number;
  /** A tail that is past this is out of the other's way again. */
  clear: number;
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

/** Of the city, or of another set of streets without a tunnel. */
export function createNetwork(
  nodes: readonly PlanNode[] = ALL_NODES,
  plan: readonly Street[] = ALL_STREETS,
): Network {
  const lanes: (Omit<Lane, 'conflicts'> & { conflicts: Map<number, Conflict> })[] = [];
  const add = (kind: Lane['kind'], points: PathPoint[]) => {
    const lane: (typeof lanes)[number] = {
      id: lanes.length,
      kind,
      path: new Path(points),
      next: [],
      conflicts: new Map(),
    };
    lanes.push(lane);
    return lane;
  };

  const centrelines: PathPoint[][] = [];
  /** Roads that arrive at and leave from each junction. */
  const arriving = nodes.map((): number[] => []);
  const leaving = nodes.map((): number[] => []);
  let entrance = 0;
  for (const { from, to, start, heading, pieces, race } of plan) {
    const ahead = trace(start, heading, pieces, PLAN.laneOffset);
    if (nodes[from]!.kind === 'tunnel') {
      entrance = add('entrance', ahead).id;
      arriving[to]!.push(entrance);
      centrelines.push(trace(start, heading, pieces).filter((p) => p.x > PLAN.tunnelX));
      continue;
    }
    // The racing area has markings of its own.
    if (!race) centrelines.push(trace(start, heading, pieces));
    const other = trace(start, heading, pieces, -PLAN.laneOffset);
    const there = add('road', ahead).id;
    const back = add('road', race === 'circuit' ? other : reversed(other)).id;
    leaving[from]!.push(there);
    arriving[to]!.push(there);
    if (race === 'circuit') {
      leaving[from]!.push(back);
      arriving[to]!.push(back);
      Object.assign(lanes[there]!, { race: 'outer', pace: () => RACE_PACE });
      Object.assign(lanes[back]!, { race: 'inner', pace: () => RACE_PACE });
      continue;
    }
    if (race)
      for (const lane of [lanes[there]!, lanes[back]!]) {
        lane.race = 'bridge';
        lane.pace = (s) => {
          const { x, z } = lane.path.pointAt(s);
          return racePace(x, z);
        };
      }
    if (!race && nodes === ALL_NODES)
      for (const [place, own] of [
        ['site', SITE_NODES],
        ['farm', FARM_NODES],
      ] as const)
        if (own.includes(from) && own.includes(to))
          lanes[there]![place] = lanes[back]![place] = true;
    leaving[to]!.push(back);
    arriving[from]!.push(back);
  }

  const roads = lanes.slice();
  const junctions: Junction[] = [];
  let crossings = 0;
  nodes.forEach((node, n) => {
    if (node.kind === 'tunnel') return;
    const turns: number[] = [];
    const crossing = node.kind === 'rails' ? crossings++ : undefined;
    for (const from of arriving[n]!.map((id) => lanes[id]!)) {
      for (const to of leaving[n]!.map((id) => lanes[id]!)) {
        const a = from.path.end;
        const b = to.path.start;
        const dot = a.tx * b.tx + a.tz * b.tz;
        if (dot < -0.5) continue; // no U-turns
        const ahead = (b.x - a.x) * a.tx + (b.z - a.z) * a.tz;
        const aside = Math.abs((b.z - a.z) * a.tx - (b.x - a.x) * a.tz);
        // Nobody changes lanes on a junction of the circuit.
        if ((from.race || to.race) && Math.abs(aside - (dot > 0.5 ? 0 : ahead)) > 0.01) continue;
        const bend = dot > 0.5 ? 0 : (Math.sign(a.tx * b.tz - a.tz * b.tx) * Math.PI) / 2;
        const pieces: Piece[] =
          node.kind === 'roundabout'
            ? roundaboutPieces(PLAN.laneOffset, ROUNDABOUT.lane, ROUNDABOUT.laneFillet, bend)
            : bend
              ? bendPieces(ahead, aside, bend)
              : [{ line: ahead }];
        const turn = add('turn', trace(a, { x: a.tx, z: a.tz }, pieces));
        if (crossing !== undefined) turn.crossing = crossing;
        // One arm of it leads across the tracks.
        const { far } = node;
        if (far && (far.z * a.tz + far.x * a.tx < -0.5 || far.z * b.tz + far.x * b.tx > 0.5))
          turn.crossing = nodes.slice(0, far.over).filter((n) => n.kind === 'rails').length;
        if (from.race && to.race) {
          turn.race = to.race;
          turn.pace = () => RACE_PACE;
        }
        from.next.push(turn.id);
        turn.next.push(to.id);
        turns.push(turn.id);
      }
    }
    junctions.push({ x: node.x, z: node.z, turns });
  });

  // Two turns conflict when vehicles could touch while using both. Short and long ones cut
  // corners differently, so both are tried.
  const sweeps = new Map<number, { front: number; length: number; pose: Pose }[]>();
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
      sweeps.set(
        id,
        [MIN_CAR_LENGTH, MAX_CAR_LENGTH].flatMap((length) => {
          const n = Math.ceil((turn.path.length + length) / SWEEP_STEP);
          return Array.from({ length: n }, (_, i) => {
            const front = SWEEP_START + i * SWEEP_STEP;
            return { front, length, pose: carPose(length, (d) => at(front - d)) };
          });
        }),
      );
    }
  }
  for (const { turns } of junctions) {
    for (const a of turns)
      for (const b of turns) {
        if (a === b) continue;
        let enter = Infinity;
        let clear = -Infinity;
        for (const p of sweeps.get(a)!) {
          if (p.front >= enter && p.front - p.length <= clear) continue;
          const touches = sweeps
            .get(b)!
            .some(
              (q) => overlapDepth(p.pose, p.length, SWEEP_WIDTH, q.pose, q.length, SWEEP_WIDTH) > 0,
            );
          if (!touches) continue;
          enter = Math.min(enter, p.front);
          clear = Math.max(clear, p.front - p.length);
        }
        if (enter === Infinity) continue;
        lanes[a]!.conflicts.set(b, { enter: enter - SWEEP_STEP, clear: clear + SWEEP_STEP });
      }
  }

  return { lanes, junctions, centrelines, entrance, tunnelMouth: PLAN.tunnelDepth };
}
