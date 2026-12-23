import type { Point } from '../../shared/page.ts';

/** Row-major 3x3 matrix mapping (x, y, 1) to homogeneous coordinates. */
export type Homography = readonly number[];

export function project(h: Homography, x: number, y: number): Point {
  const w = h[6]! * x + h[7]! * y + h[8]!;
  return { x: (h[0]! * x + h[1]! * y + h[2]!) / w, y: (h[3]! * x + h[4]! * y + h[5]!) / w };
}

/** Homogeneous scale at (x, y). The sign changes across the horizon. */
export function depth(h: Homography, x: number, y: number): number {
  return h[6]! * x + h[7]! * y + h[8]!;
}

export function multiply(a: Homography, b: Homography): number[] {
  const out: number[] = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      out.push(a[r * 3]! * b[c]! + a[r * 3 + 1]! * b[c + 3]! + a[r * 3 + 2]! * b[c + 6]!);
    }
  }
  return out;
}

/** Solves the symmetric system a·x = b (a is row-major n x n) in place. Null if singular. */
export function solve(a: Float64Array, b: Float64Array): Float64Array | null {
  const n = b.length;
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(a[r * n + col]!) > Math.abs(a[pivot * n + col]!)) pivot = r;
    }
    if (Math.abs(a[pivot * n + col]!) < 1e-12) return null;
    if (pivot !== col) {
      for (let c = 0; c < n; c++) {
        const t = a[col * n + c]!;
        a[col * n + c] = a[pivot * n + c]!;
        a[pivot * n + c] = t;
      }
      const t = b[col]!;
      b[col] = b[pivot]!;
      b[pivot] = t;
    }
    for (let r = col + 1; r < n; r++) {
      const f = a[r * n + col]! / a[col * n + col]!;
      if (f === 0) continue;
      for (let c = col; c < n; c++) a[r * n + c]! -= f * a[col * n + c]!;
      b[r]! -= f * b[col]!;
    }
  }
  for (let r = n - 1; r >= 0; r--) {
    let s = b[r]!;
    for (let c = r + 1; c < n; c++) s -= a[r * n + c]! * b[c]!;
    b[r] = s / a[r * n + r]!;
  }
  return b;
}

/** Moves the centroid to the origin and the mean distance to sqrt(2). */
function normalizer(points: readonly Point[]): { scale: number; x: number; y: number } {
  let x = 0;
  let y = 0;
  for (const p of points) {
    x += p.x / points.length;
    y += p.y / points.length;
  }
  let d = 0;
  for (const p of points) d += Math.hypot(p.x - x, p.y - y) / points.length;
  return { scale: Math.SQRT2 / Math.max(d, 1e-9), x, y };
}

/** Least-squares homography from -> to (normalized DLT). Needs at least 4 points. */
export function fitHomography(from: readonly Point[], to: readonly Point[]): Homography | null {
  const nf = normalizer(from);
  const nt = normalizer(to);
  const ata = new Float64Array(64);
  const atb = new Float64Array(8);
  const row = new Float64Array(8);
  const add = (rhs: number) => {
    for (let i = 0; i < 8; i++) {
      if (row[i] === 0) continue;
      for (let j = 0; j < 8; j++) ata[i * 8 + j]! += row[i]! * row[j]!;
      atb[i]! += row[i]! * rhs;
    }
  };
  for (let i = 0; i < from.length; i++) {
    const x = (from[i]!.x - nf.x) * nf.scale;
    const y = (from[i]!.y - nf.y) * nf.scale;
    const u = (to[i]!.x - nt.x) * nt.scale;
    const v = (to[i]!.y - nt.y) * nt.scale;
    row.set([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    add(u);
    row.set([0, 0, 0, x, y, 1, -v * x, -v * y]);
    add(v);
  }
  const h = solve(ata, atb);
  if (!h) return null;
  const s = nf.scale;
  const denormalize = [1 / nt.scale, 0, nt.x, 0, 1 / nt.scale, nt.y, 0, 0, 1];
  const normalize = [s, 0, -s * nf.x, 0, s, -s * nf.y, 0, 0, 1];
  return multiply(multiply(denormalize, [...h, 1]), normalize);
}
