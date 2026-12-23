/**
 * Pure 2D geometry shared by the printed page and the 3D body, so both use exactly the same
 * silhouette. All coordinates are drawing millimetres (y down).
 */
import type { Point, Rect } from './page.ts';
import type { VehicleDef, WheelDef } from './vehicles/index.ts';

/** Space between a tire and the wheel arch cut out of the body. */
export const ARCH_GAP = 4;
/** Hub radius as a fraction of the wheel radius. */
export const HUB_RATIO = 0.6;
/** Directions of the spokes of a train wheel. */
export const SPOKES = [0, 1, 2, 3, 4, 5].map((i) => ((i * 60 - 90) * Math.PI) / 180);

const TOKEN = /[a-df-z]|[-+]?(?:\d*\.\d+|\d+)(?:e[-+]?\d+)?/gi;
const ARG_COUNT: Record<string, number> = {
  M: 2,
  L: 2,
  H: 1,
  V: 1,
  C: 6,
  S: 4,
  Q: 4,
  T: 2,
  A: 7,
  Z: 0,
};

/**
 * Flattens SVG path data into one polyline per subpath with points at most `step` apart.
 * Arc flags must be separated by spaces or commas. Closed subpaths don't repeat their first point.
 */
export function flattenPath(d: string, step = 1): Point[][] {
  const tokens = d.match(TOKEN) ?? [];
  const paths: Point[][] = [];
  let line: Point[] = [];
  let at: Point = { x: 0, y: 0 };
  let start = at;
  let control: Point | null = null;
  let previous = '';
  let i = 0;

  const curve = (roughLength: number, f: (t: number) => Point) => {
    const n = Math.max(1, Math.ceil(roughLength / step));
    for (let k = 1; k <= n; k++) line.push(f(k / n));
    at = line[line.length - 1]!;
  };
  const lineTo = (p: Point) => {
    const from = at;
    curve(distance(from, p), (t) => mix(from, p, t));
  };

  while (i < tokens.length) {
    let command = tokens[i]!;
    if (/[a-z]/i.test(command)) i++;
    else if (previous === '' || /z/i.test(previous)) throw new Error(`Bad path data: ${d}`);
    else command = previous === 'M' ? 'L' : previous === 'm' ? 'l' : previous;
    const kind = command.toUpperCase();
    const count = ARG_COUNT[kind];
    if (count === undefined) throw new Error(`Unknown path command ${command}`);
    const a = tokens.slice(i, i + count).map(Number);
    if (a.length < count || a.some(Number.isNaN)) throw new Error(`Bad path data: ${d}`);
    i += count;

    const from = at;
    const relative = command !== kind;
    const point = (k: number): Point =>
      relative ? { x: from.x + a[k]!, y: from.y + a[k + 1]! } : { x: a[k]!, y: a[k + 1]! };
    const reflected = (kinds: string): Point =>
      control && kinds.includes(previous.toUpperCase())
        ? { x: 2 * from.x - control.x, y: 2 * from.y - control.y }
        : from;
    let nextControl: Point | null = null;

    switch (kind) {
      case 'M':
        at = start = point(0);
        line = [at];
        paths.push(line);
        break;
      case 'L':
        lineTo(point(0));
        break;
      case 'H':
        lineTo({ x: a[0]! + (relative ? from.x : 0), y: from.y });
        break;
      case 'V':
        lineTo({ x: from.x, y: a[0]! + (relative ? from.y : 0) });
        break;
      case 'C':
      case 'S': {
        const c1 = kind === 'C' ? point(0) : reflected('CS');
        const c2 = point(kind === 'C' ? 2 : 0);
        const to = point(kind === 'C' ? 4 : 2);
        nextControl = c2;
        curve(distance(from, c1) + distance(c1, c2) + distance(c2, to), (t) => {
          const p = mix(c1, c2, t);
          return mix(mix(mix(from, c1, t), p, t), mix(p, mix(c2, to, t), t), t);
        });
        break;
      }
      case 'Q':
      case 'T': {
        const c = kind === 'Q' ? point(0) : reflected('QT');
        const to = point(kind === 'Q' ? 2 : 0);
        nextControl = c;
        curve(distance(from, c) + distance(c, to), (t) => mix(mix(from, c, t), mix(c, to, t), t));
        break;
      }
      case 'A': {
        const to = point(5);
        const arc = arcCurve(from, a, to);
        if (arc) curve(arc.length, arc.at);
        else lineTo(to);
        break;
      }
      case 'Z':
        if (distance(at, start) > 1e-6) lineTo(start);
        if (line.length > 1) line.pop();
        at = start;
        break;
    }
    control = nextControl;
    previous = command;
  }
  return paths;
}

/** SVG elliptical arc, endpoint to centre form (SVG 1.1 appendix F.6). */
function arcCurve(from: Point, a: number[], to: Point) {
  let rx = Math.abs(a[0]!);
  let ry = Math.abs(a[1]!);
  if (!rx || !ry || distance(from, to) < 1e-9) return null;
  const phi = (a[2]! * Math.PI) / 180;
  const cos = Math.cos(phi);
  const sin = Math.sin(phi);
  const dx = (from.x - to.x) / 2;
  const dy = (from.y - to.y) / 2;
  const x1 = cos * dx + sin * dy;
  const y1 = -sin * dx + cos * dy;
  const grow = Math.sqrt(Math.max(1, (x1 / rx) ** 2 + (y1 / ry) ** 2));
  rx *= grow;
  ry *= grow;
  const d = (rx * y1) ** 2 + (ry * x1) ** 2;
  const k = (a[3] === a[4] ? -1 : 1) * Math.sqrt(Math.max(0, ((rx * ry) ** 2 - d) / d));
  const cx1 = (k * rx * y1) / ry;
  const cy1 = (-k * ry * x1) / rx;
  const cx = cos * cx1 - sin * cy1 + (from.x + to.x) / 2;
  const cy = sin * cx1 + cos * cy1 + (from.y + to.y) / 2;
  const t0 = Math.atan2((y1 - cy1) / ry, (x1 - cx1) / rx);
  let sweep = Math.atan2((-y1 - cy1) / ry, (-x1 - cx1) / rx) - t0;
  if (a[4] && sweep < 0) sweep += 2 * Math.PI;
  if (!a[4] && sweep > 0) sweep -= 2 * Math.PI;
  return {
    length: Math.abs(sweep) * Math.max(rx, ry),
    at: (t: number): Point => {
      const x = rx * Math.cos(t0 + sweep * t);
      const y = ry * Math.sin(t0 + sweep * t);
      return { x: cx + cos * x - sin * y, y: cy + sin * x + cos * y };
    },
  };
}

/**
 * The body silhouette with the wheel arches cut out: evenly dense, clockwise as seen on the
 * page, starting at its lowest point.
 */
export function bodyOutline(def: VehicleDef, step = 1): Point[] {
  let outline = flattenPath(def.body, step)[0] ?? [];
  if (signedArea(outline) < 0) outline.reverse();
  if (def.arches !== false) for (const wheel of def.wheels) outline = cutArch(outline, wheel, step);
  let lowest = 0;
  outline.forEach((p, i) => {
    if (p.y > outline[lowest]!.y + 1e-6) lowest = i;
  });
  return [...outline.slice(lowest), ...outline.slice(0, lowest)];
}

function cutArch(outline: Point[], wheel: WheelDef, step: number): Point[] {
  const radius = wheel.radius + ARCH_GAP;
  const inside = (p: Point) => distance(p, wheel) < radius;
  const first = outline.findIndex((p) => !inside(p));
  if (first < 0 || !outline.some(inside)) return outline;

  const crossing = (a: Point, b: Point): Point => {
    let lo = 0;
    let hi = 1;
    const aInside = inside(a);
    for (let k = 0; k < 24; k++) {
      const t = (lo + hi) / 2;
      if (inside(mix(a, b, t)) === aInside) lo = t;
      else hi = t;
    }
    return mix(a, b, hi);
  };
  const angle = (p: Point) => Math.atan2(p.y - wheel.y, p.x - wheel.x);
  const onCircle = (t: number): Point => ({
    x: wheel.x + radius * Math.cos(t),
    y: wheel.y + radius * Math.sin(t),
  });

  const out: Point[] = [];
  let entry: Point | null = null;
  for (let k = 0; k < outline.length; k++) {
    const p = outline[(first + k) % outline.length]!;
    const next = outline[(first + k + 1) % outline.length]!;
    if (!inside(p)) out.push(p);
    if (inside(p) === inside(next)) continue;
    const c = crossing(p, next);
    if (!entry) {
      entry = c;
      continue;
    }
    // Follow the circle on the side that lies within the body.
    const t0 = angle(entry);
    let sweep = angle(c) - t0;
    if (sweep < 0) sweep += 2 * Math.PI;
    if (!pointInPolygon(onCircle(t0 + sweep / 2), outline)) sweep -= 2 * Math.PI;
    const n = Math.max(1, Math.ceil((Math.abs(sweep) * radius) / step));
    for (let j = 0; j <= n; j++) out.push(onCircle(t0 + (sweep * j) / n));
    entry = null;
  }
  return out;
}

/** Cumulative length at each point; one extra entry for the closed total. */
export function arcLengths(outline: readonly Point[]): number[] {
  const lengths = [0];
  outline.forEach((p, i) =>
    lengths.push(lengths[i]! + distance(p, outline[(i + 1) % outline.length]!)),
  );
  return lengths;
}

/** Outward unit normals of a clockwise (on the page) closed outline. */
export function outlineNormals(outline: readonly Point[]): Point[] {
  const n = outline.length;
  const edge = (i: number): Point => {
    const a = outline[(i + n) % n]!;
    const b = outline[(i + 1) % n]!;
    const l = distance(a, b) || 1;
    return { x: (b.y - a.y) / l, y: -(b.x - a.x) / l };
  };
  return outline.map((_, i) => {
    const a = edge(i - 1);
    const b = edge(i);
    const x = a.x + b.x;
    const y = a.y + b.y;
    const l = Math.hypot(x, y);
    return l < 1e-6 ? a : { x: x / l, y: y / l };
  });
}

/** Indices of the points worth keeping in a mesh: within `tolerance`, edges at most `maxEdge`. */
export function simplifyIndices(
  outline: readonly Point[],
  tolerance: number,
  maxEdge: number,
  /** Indices to keep in any case. */
  pinned: readonly number[] = [],
): number[] {
  const n = outline.length;
  const keep = new Set<number>([0, ...pinned]);
  const visit = (a: number, b: number) => {
    let worst = -1;
    let far = tolerance;
    const q = outline[b % n]!;
    for (let i = a + 1; i < b; i++) {
      const d = segmentDistance(outline[i]!, outline[a]!, q);
      if (d > far) {
        far = d;
        worst = i;
      }
    }
    if (worst < 0 && distance(outline[a]!, q) > maxEdge && b - a > 1) worst = (a + b) >> 1;
    if (worst < 0) return;
    keep.add(worst);
    visit(a, worst);
    visit(worst, b);
  };
  keep.add(n >> 1);
  const fixed = [...keep].sort((a, b) => a - b);
  fixed.forEach((from, i) => visit(from, fixed[i + 1] ?? n));
  return [...keep].sort((a, b) => a - b);
}

/** A step from an outline point into the body. `room` is the part of the wanted distance that fitted. */
export interface Inset {
  x: number;
  y: number;
  room: number;
}

/**
 * Steps that move outline points inwards until they are `amount` away from the whole outline.
 * Points on a corner tighter than that meet on its bisector, as in a true parallel curve. In thin
 * parts they stop halfway.
 */
export function insetSteps(
  outline: readonly Point[],
  normals: readonly Point[],
  amount: number,
  indices: readonly number[] = outline.map((_, i) => i),
): Inset[] {
  const stride = amount / 14;
  return indices.map((i) => {
    const p = outline[i]!;
    const inwards = (d: number): Point => ({
      x: p.x - normals[i]!.x * d,
      y: p.y - normals[i]!.y * d,
    });
    let q = inwards(stride);
    // Sharp tips are thinner than a stride.
    for (let d = stride; d > 0.01 && !pointInPolygon(q, outline); d /= 2) q = inwards(d / 2);
    let reached = outlineDistance(q, outline);
    for (let k = 0; k < 40 && reached < amount * 0.995; k++) {
      // Away from the nearest edge, and from the one across when halfway between two.
      const near = outline.map((a, j) => {
        const n = nearestOnSegment(q, a, outline[(j + 1) % outline.length]!);
        const d = distance(q, n) || 1e-9;
        return { d, x: (q.x - n.x) / d, y: (q.y - n.y) / d };
      });
      const first = near.reduce((a, b) => (b.d < a.d ? b : a));
      let other = first;
      for (const n of near) {
        if (n.d > first.d + stride * 0.6) continue;
        if (n.x * first.x + n.y * first.y < other.x * first.x + other.y * first.y) other = n;
      }
      const x = first.x + other.x;
      const y = first.y + other.y;
      const l = Math.hypot(x, y);
      if (l < 0.3) break;
      const move = Math.min(stride, ((amount - first.d) * 2) / l);
      const next = { x: q.x + (x / l) * move, y: q.y + (y / l) * move };
      const d = outlineDistance(next, outline);
      if (d <= reached + 1e-4) break;
      q = next;
      reached = d;
    }
    return { x: q.x - p.x, y: q.y - p.y, room: Math.min(1, reached / amount) };
  });
}

export interface OutlineSpan {
  from: number;
  to: number;
}

/**
 * Where a windshield (direction 1) or rear window (direction -1) belongs: the longest stretch
 * of outline that faces that way right next to a side window. Outline indices, inclusive.
 */
export function endWindow(
  outline: readonly Point[],
  normals: readonly Point[],
  windows: readonly (readonly Point[])[],
  direction: 1 | -1,
  /** Parts that can't have a window, such as wheel arches. */
  skip: (p: Point) => boolean = () => false,
): OutlineSpan | null {
  const boxes = windows.map(bounds);
  return longestSpan(outline, (p, i) => {
    if (normals[i]!.x * direction < 0.4 || skip(p)) return false;
    return windows.some((w, k) => {
      const box = boxes[k]!;
      return p.y > box.y - 2 && p.y < box.y + box.height - 2 && outlineDistance(p, w) < 20;
    });
  });
}

/** Longest run of points passing the test. The outline starts at the bottom, so runs don't wrap. */
export function longestSpan(
  outline: readonly Point[],
  test: (p: Point, i: number) => boolean,
): OutlineSpan | null {
  let best: OutlineSpan | null = null;
  let from = -1;
  for (let i = 0; i <= outline.length; i++) {
    if (i < outline.length && test(outline[i]!, i)) {
      if (from < 0) from = i;
    } else if (from >= 0) {
      if (!best || i - 1 - from > best.to - best.from) best = { from, to: i - 1 };
      from = -1;
    }
  }
  return best;
}

export function bounds(points: readonly Point[]): Rect {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

export function pointInPolygon(p: Point, polygon: readonly Point[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]!;
    const b = polygon[j]!;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x)
      inside = !inside;
  }
  return inside;
}

/** Positive when clockwise on the page (y down). */
export function signedArea(points: readonly Point[]): number {
  let sum = 0;
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length]!;
    sum += p.x * q.y - q.x * p.y;
  });
  return sum / 2;
}

export function outlineDistance(p: Point, outline: readonly Point[]): number {
  let best = Infinity;
  for (let i = 0; i < outline.length; i++) {
    best = Math.min(best, segmentDistance(p, outline[i]!, outline[(i + 1) % outline.length]!));
  }
  return best;
}

function segmentDistance(p: Point, a: Point, b: Point): number {
  return distance(p, nearestOnSegment(p, a, b));
}

function nearestOnSegment(p: Point, a: Point, b: Point): Point {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l = dx * dx + dy * dy;
  const t = l ? Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l)) : 0;
  return { x: a.x + dx * t, y: a.y + dy * t };
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const mix = (a: Point, b: Point, t: number): Point => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});
