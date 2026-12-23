/** Smooth 2D paths on the ground plane. x is world x, z is world z; no Three.js here. */
export interface Vec {
  x: number;
  z: number;
}
export interface PathPoint extends Vec {
  /** Unit tangent. */ tx: number;
  tz: number;
}

/** Straight run, or a quarter-style arc: positive `turn` (radians) is to the right. */
export type Piece = { line: number } | { radius: number; turn: number };

const STEP = 0.1;

/** Right-hand side of a direction, seen from above with +x right and +z down. */
export function rightOf(d: Vec): Vec {
  return { x: -d.z, z: d.x };
}

/** Points along a centreline, shifted `offset` to the right of the direction of travel. */
export function trace(start: Vec, heading: Vec, pieces: readonly Piece[], offset = 0): PathPoint[] {
  const out: PathPoint[] = [];
  let p = { ...start };
  let angle = Math.atan2(heading.z, heading.x);
  const push = (at: Vec, a: number) => {
    const tx = Math.cos(a);
    const tz = Math.sin(a);
    out.push({ x: at.x - tz * offset, z: at.z + tx * offset, tx, tz });
  };
  push(p, angle);
  for (const piece of pieces) {
    if ('line' in piece) {
      if (piece.line <= 1e-6) continue;
      const n = Math.max(1, Math.ceil(piece.line / STEP));
      const from = p;
      const at = (d: number) => ({
        x: from.x + Math.cos(angle) * d,
        z: from.z + Math.sin(angle) * d,
      });
      for (let i = 1; i <= n; i++) push(at((piece.line * i) / n), angle);
      p = at(piece.line);
    } else {
      const side = Math.sign(piece.turn);
      const startAngle = angle;
      const centre = {
        x: p.x - Math.sin(angle) * piece.radius * side,
        z: p.z + Math.cos(angle) * piece.radius * side,
      };
      const at = (a: number) => ({
        x: centre.x + Math.sin(a) * piece.radius * side,
        z: centre.z - Math.cos(a) * piece.radius * side,
      });
      const n = Math.max(1, Math.ceil((piece.radius * Math.abs(piece.turn)) / STEP));
      for (let i = 1; i <= n; i++) {
        const a = startAngle + (piece.turn * i) / n;
        push(at(a), a);
      }
      angle = startAngle + piece.turn;
      p = at(angle);
    }
  }
  return out;
}

/** The same line travelled the other way. */
export function reversed(points: readonly PathPoint[]): PathPoint[] {
  return points.map((p) => ({ x: p.x, z: p.z, tx: -p.tx, tz: -p.tz })).reverse();
}

/** A polyline that can be looked up by distance travelled. */
export class Path {
  readonly length: number;
  private readonly at: number[] = [0];
  readonly points: readonly PathPoint[];

  constructor(points: readonly PathPoint[]) {
    this.points = points;
    let total = 0;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1]!;
      const b = points[i]!;
      total += Math.hypot(b.x - a.x, b.z - a.z);
      this.at.push(total);
    }
    this.length = total;
  }

  get start(): PathPoint {
    return this.points[0]!;
  }
  get end(): PathPoint {
    return this.points[this.points.length - 1]!;
  }

  /** Distances outside the path are clamped to its ends. */
  pointAt(s: number): PathPoint {
    if (s <= 0) return this.start;
    if (s >= this.length) return this.end;
    let lo = 0;
    let hi = this.at.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (this.at[mid]! <= s) lo = mid;
      else hi = mid;
    }
    const a = this.points[lo]!;
    const b = this.points[hi]!;
    const from = this.at[lo]!;
    const t = (s - from) / (this.at[hi]! - from);
    const mix = (u: number, v: number) => u + (v - u) * t;
    return { x: mix(a.x, b.x), z: mix(a.z, b.z), tx: mix(a.tx, b.tx), tz: mix(a.tz, b.tz) };
  }

  /** Radius of the bend at s; Infinity on a straight. */
  radiusAt(s: number): number {
    const a = this.pointAt(s - 0.15);
    const b = this.pointAt(s + 0.15);
    const turn = Math.abs(Math.atan2(a.tx * b.tz - a.tz * b.tx, a.tx * b.tx + a.tz * b.tz));
    return turn < 1e-3 ? Infinity : Math.hypot(b.x - a.x, b.z - a.z) / turn;
  }
}
