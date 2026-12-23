interface Point {
  x: number;
  y?: number;
  z: number;
}
export interface Spot {
  x: number;
  y: number;
  z: number;
  /** Unit direction of travel on the ground. */
  tx: number;
  tz: number;
}

const STEP = 0.1;

/** A smooth line with evenly spaced samples, so that looking up a distance is instant. */
export class Track {
  readonly length: number;
  readonly closed: boolean;
  private readonly step: number;
  private readonly count: number;
  /** x, y, z, tx, tz per sample. */
  private readonly samples: Float32Array;

  /** `smooth` is the length over which corners are rounded off. */
  constructor(points: readonly Point[], closed: boolean, smooth = 0) {
    this.closed = closed;
    const clean = points.filter((p, i) => {
      const q = points[i - 1];
      return !q || Math.hypot(p.x - q.x, p.z - q.z) > 1e-6;
    });
    const first = clean[0] ?? { x: 0, z: 0 };
    const last = clean[clean.length - 1] ?? first;
    if (closed && Math.hypot(first.x - last.x, first.z - last.z) > 1e-6) clean.push(first);
    if (clean.length < 2) clean.push(first, { ...first, x: first.x + 0.01 });

    let line = resample(clean, closed);
    const reach = Math.round(smooth / 2 / STEP);
    if (reach > 0) line = resample(blur(line, reach, closed), closed);

    let total = 0;
    const n = line.length - 1;
    for (let i = 0; i < n; i++)
      total += Math.hypot(line[i + 1]!.x - line[i]!.x, line[i + 1]!.z - line[i]!.z);
    this.length = Math.max(total, 1e-3);
    this.count = n;
    this.step = this.length / n;
    this.samples = new Float32Array((n + 1) * 5);
    for (let i = 0; i <= n; i++) {
      const p = line[i]!;
      const a = line[closed ? (i - 1 + n) % n : Math.max(0, i - 1)]!;
      const b = line[closed ? (i + 1) % n : Math.min(n, i + 1)]!;
      const d = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      this.samples.set([p.x, p.y, p.z, (b.x - a.x) / d, (b.z - a.z) / d], i * 5);
    }
  }

  /** Distances wrap around on a closed track and stop at the ends of an open one. */
  sample(s: number, out: Spot): Spot {
    let u = s / this.step;
    if (this.closed) {
      u %= this.count;
      if (u < 0) u += this.count;
    } else u = Math.min(this.count, Math.max(0, u));
    const i = Math.min(this.count - 1, Math.floor(u));
    const t = u - i;
    const a = i * 5;
    const d = this.samples;
    const mix = (k: number) => d[a + k]! + (d[a + k + 5]! - d[a + k]!) * t;
    out.x = mix(0);
    out.y = mix(1);
    out.z = mix(2);
    const tx = mix(3);
    const tz = mix(4);
    const l = Math.hypot(tx, tz) || 1;
    out.tx = tx / l;
    out.tz = tz / l;
    return out;
  }

  /** Distance along the track of the place nearest to a point. */
  nearest(x: number, z: number): number {
    let best = Infinity;
    let at = 0;
    for (let i = 0; i <= this.count; i++) {
      const d = Math.hypot(this.samples[i * 5]! - x, this.samples[i * 5 + 2]! - z);
      if (d < best) {
        best = d;
        at = i;
      }
    }
    return at * this.step;
  }

  distanceTo(x: number, z: number): number {
    let best = Infinity;
    for (let i = 0; i <= this.count; i++)
      best = Math.min(best, Math.hypot(this.samples[i * 5]! - x, this.samples[i * 5 + 2]! - z));
    return best;
  }
}

export const newSpot = (): Spot => ({ x: 0, y: 0, z: 0, tx: 1, tz: 0 });

interface Solid {
  x: number;
  y: number;
  z: number;
}

/** Evenly spaced points; a closed line repeats its first point at the end. */
function resample(points: readonly Point[], closed: boolean): Solid[] {
  const at = [0];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    at.push(at[i - 1]! + Math.hypot(b.x - a.x, b.z - a.z));
  }
  const total = at[at.length - 1]!;
  const n = Math.max(4, Math.round(total / STEP));
  const out: Solid[] = [];
  let k = 0;
  for (let i = 0; i <= n; i++) {
    const s = (total * i) / n;
    while (k < points.length - 2 && at[k + 1]! < s) k++;
    const a = points[k]!;
    const b = points[k + 1]!;
    const t = Math.min(1, Math.max(0, (s - at[k]!) / (at[k + 1]! - at[k]! || 1)));
    out.push({
      x: a.x + (b.x - a.x) * t,
      y: (a.y ?? 0) + ((b.y ?? 0) - (a.y ?? 0)) * t,
      z: a.z + (b.z - a.z) * t,
    });
  }
  if (closed) out[n] = { ...out[0]! };
  return out;
}

function blur(line: readonly Solid[], reach: number, closed: boolean): Solid[] {
  const n = line.length - 1;
  const out = line.map((_, i) => {
    // An open line keeps its ends in place by averaging over less near them.
    const r = closed ? Math.min(reach, Math.floor(n / 4)) : Math.min(reach, i, n - i);
    const sum = { x: 0, y: 0, z: 0 };
    for (let k = -r; k <= r; k++) {
      const p = line[closed ? (((i + k) % n) + n) % n : i + k]!;
      sum.x += p.x;
      sum.y += p.y;
      sum.z += p.z;
    }
    const w = 2 * r + 1;
    return { x: sum.x / w, y: sum.y / w, z: sum.z / w };
  });
  if (closed) out[n] = { ...out[0]! };
  return out;
}
