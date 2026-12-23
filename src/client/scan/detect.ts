import jsAruco from 'js-aruco2';
import cvModule from 'js-aruco2/src/cv.js';
import {
  decodeMarkerId,
  MARKER_DICTIONARY,
  MARKER_SIZE,
  markerCorners,
  PAGE,
} from '../../shared/page.ts';
import type { Point } from '../../shared/page.ts';
import { vehicleByPageIndex } from '../../shared/vehicles/index.ts';
import type { VehicleDef } from '../../shared/vehicles/index.ts';
import { depth, fitHomography, project } from './homography.ts';
import type { Homography } from './homography.ts';
import type { PageDetection } from './types.ts';

const { AR } = jsAruco;
const { CV } = cvModule;

/** Long side of the image that markers are searched in. Corners are refined at full resolution. */
const SEARCH_SIZE = 960;
/** The dictionary's codes differ in at least 12 bits, so up to 5 wrong bits would be unambiguous. */
const MAX_WRONG_BITS = 4;
/** For a marker whose place, vehicle and corner already follow from the others. Allows for some scribbles on it. */
const MAX_WRONG_BITS_EXPECTED = 9;
/** Of the 28 black cells around the code. */
const MAX_WRONG_BORDER = 4;
/** Shortest marker side in the search image, in pixels. */
const MIN_MARKER_SIDE = 14;
const MODULE = MARKER_SIZE / 8;
/** Largest accepted misfit of the 16 corners to a flat page, in page millimetres (leaves room for curl). */
const MAX_MISFIT_MM = 2.2;

/** The 16 marker corners on the page, in the order of PageDetection.corners. */
export const PAGE_CORNERS: readonly Point[] = [0, 1, 2, 3].flatMap((c) => markerCorners(c));

export interface FrameScan {
  detection: PageDetection | null;
  /** Corner markers seen of the vehicle with the most markers in view: TL, TR, BR, BL. */
  seen: [boolean, boolean, boolean, boolean];
  /** Outlines of those markers, in image pixels. */
  outlines: Point[][];
  /** Width of the marker edges on the page in millimetres (25% to 75%); lower is sharper. Infinity without a detection. */
  blur: number;
}

interface Marker {
  corner: number;
  points: Point[];
}
interface Grey {
  width: number;
  height: number;
  data: Uint8Array;
}

const detector = new AR.Detector({ dictionaryName: MARKER_DICTIONARY });
/** The markers of known vehicles; anything else in view is ignored. */
const known = detector.dictionary.codeList.flatMap((code, id) => {
  const { pageIndex, corner } = decodeMarkerId(id);
  const vehicle = vehicleByPageIndex(pageIndex);
  return vehicle ? [{ vehicle, corner, bits: Uint8Array.from(code, Number) }] : [];
});

export function detectPage(image: ImageData): PageDetection | null {
  return scanFrame(image).detection;
}

/** Like detectPage, and also reports partially seen pages and sharpness. */
export function scanFrame(image: ImageData): FrameScan {
  const factor = Math.max(1, Math.round(Math.max(image.width, image.height) / SEARCH_SIZE));
  const grey = shrinkToGrey(image, factor);

  // A window of a few marker modules keeps blurred markers solid; the small one separates
  // markers from nearby dark scribbles and shadow edges.
  const groups = new Map<VehicleDef, Marker[]>();
  let best: FrameScan = {
    detection: null,
    seen: [false, false, false, false],
    outlines: [],
    blur: Infinity,
  };
  for (const radius of [12, 4]) {
    addMarkers(groups, image, findQuads(grey, radius), factor);
    let bestArea = 0;
    for (const [vehicle, markers] of groups) {
      const page = assemblePage(image, vehicle, markers);
      if (!page) continue;
      const area = polygonArea([0, 5, 10, 15].map((i) => page.corners[i]!));
      if (area <= bestArea) continue;
      bestArea = area;
      const outlines = [0, 1, 2, 3].map((c) => page.corners.slice(c * 4, c * 4 + 4));
      best = {
        detection: { vehicle, corners: page.corners },
        seen: [true, true, true, true],
        outlines,
        blur: page.blur,
      };
    }
    if (best.detection) return best;
  }

  for (const markers of groups.values()) {
    const seen: FrameScan['seen'] = [false, false, false, false];
    for (const m of markers) seen[m.corner] = true;
    if (count(seen) > count(best.seen))
      best = { ...best, seen, outlines: markers.map((m) => m.points) };
  }
  return best;
}

function count(flags: readonly boolean[]): number {
  return flags.filter(Boolean).length;
}

function shrinkToGrey(image: ImageData, factor: number): Grey {
  const width = Math.floor(image.width / factor);
  const height = Math.floor(image.height / factor);
  const data = new Uint8Array(width * height);
  const src = image.data;
  const scale = 1 / (256 * factor * factor);
  let out = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sum = 0;
      for (let dy = 0; dy < factor; dy++) {
        let i = ((y * factor + dy) * image.width + x * factor) * 4;
        for (let dx = 0; dx < factor; dx++, i += 4)
          sum += src[i]! * 77 + src[i + 1]! * 150 + src[i + 2]! * 29;
      }
      data[out++] = sum * scale;
    }
  }
  return { width, height, data };
}

/** 1 where a pixel is clearly darker than the mean of the box around it. */
function adaptiveThreshold(grey: Grey, radius: number): Grey {
  const { width, height, data } = grey;
  const out = new Uint8Array(width * height);
  const columns = new Int32Array(width);
  const at = (y: number) => Math.min(height - 1, Math.max(0, y)) * width;
  for (let y = -radius - 1; y < radius; y++) {
    const row = at(y);
    for (let x = 0; x < width; x++) columns[x]! += data[row + x]!;
  }
  const area = (2 * radius + 1) ** 2;
  for (let y = 0; y < height; y++) {
    const add = at(y + radius);
    const drop = at(y - radius - 1);
    for (let x = 0; x < width; x++) columns[x]! += data[add + x]! - data[drop + x]!;
    let sum = columns[0]! * (radius + 1);
    for (let x = 1; x <= radius; x++) sum += columns[Math.min(width - 1, x)]!;
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const mean = sum / area;
      // Proportional for bright areas, with a floor against noise in dark ones.
      out[row + x] = data[row + x]! < mean - Math.max(6, mean * 0.08) ? 1 : 0;
      sum += columns[Math.min(width - 1, x + radius + 1)]! - columns[Math.max(0, x - radius)]!;
    }
  }
  return { width, height, data: out };
}

let scratch = new Int32Array(0);

/** Outlines of dark four-sided shapes, clockwise. */
function findQuads(grey: Grey, radius: number): Point[][] {
  const size = (grey.width + 2) * (grey.height + 2);
  if (scratch.length !== size) scratch = new Int32Array(size);
  const contours = CV.findContours(adaptiveThreshold(grey, radius), scratch);
  const quads = detector.findCandidates(contours, MIN_MARKER_SIDE * 3.5, 0.04, MIN_MARKER_SIDE);
  return detector.notTooNear(detector.clockwiseCorners(quads), 4);
}

function addMarkers(
  groups: Map<VehicleDef, Marker[]>,
  image: ImageData,
  quads: Point[][],
  factor: number,
): void {
  for (const quad of quads) {
    const rough = quad.map((p) => ({
      x: (p.x + 0.5) * factor - 0.5,
      y: (p.y + 0.5) * factor - 0.5,
    }));
    const marker = identify(image, refineMarker(image, rough).points);
    if (!marker) continue;
    const { vehicle, corner, points } = marker;
    const list = groups.get(vehicle) ?? [];
    if (
      list.some(
        (m) => m.corner === corner && distance(m.points[0]!, points[0]!) < MIN_MARKER_SIDE * factor,
      )
    )
      continue;
    list.push({ corner, points });
    groups.set(vehicle, list);
  }
}

/** Reads a quad in all four rotations and returns its corners starting at the marker's own top-left. */
function identify(image: ImageData, quad: readonly Point[]) {
  const bits = readBits(image, quad);
  if (!bits) return null;
  let best: { vehicle: VehicleDef; corner: number; turn: number } | null = null;
  let fewest = MAX_WRONG_BITS + 1;
  for (const { vehicle, corner, bits: code } of known) {
    for (let turn = 0; turn < 4; turn++) {
      const wrong = wrongBits(bits, code, turn, fewest);
      if (wrong >= fewest) continue;
      fewest = wrong;
      best = { vehicle, corner, turn };
    }
  }
  if (!best) return null;
  const { vehicle, corner, turn } = best;
  return { vehicle, corner, points: [0, 1, 2, 3].map((i) => quad[(i + turn) % 4]!) };
}

/** Counts differing bits when the marker's top-left is quad corner `turn`; stops at `limit`. */
function wrongBits(bits: Uint8Array, code: Uint8Array, turn: number, limit: number): number {
  let wrong = 0;
  for (let i = 0; i < 36 && wrong < limit; i++) {
    let x = i % 6;
    let y = Math.floor(i / 6);
    for (let t = 0; t < turn; t++) [x, y] = [5 - y, x];
    if (bits[y * 6 + x] !== code[i]) wrong++;
  }
  return wrong;
}

const CELLS: readonly Point[] = [
  { x: 0, y: 0 },
  { x: 8, y: 0 },
  { x: 8, y: 8 },
  { x: 0, y: 8 },
];

/** The 6x6 bits inside a marker outline (1 is white), or null if it has no black border. */
function readBits(image: ImageData, points: readonly Point[]): Uint8Array | null {
  if (!points.every((p) => p.x >= 0 && p.y >= 0 && p.x < image.width && p.y < image.height))
    return null;
  const h = fitHomography(CELLS, points);
  if (!h) return null;
  const border: number[] = [];
  const inner: number[] = [];
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      let v = 0;
      for (const dy of [0.3, 0.5, 0.7]) {
        for (const dx of [0.3, 0.5, 0.7]) {
          const p = project(h, x + dx, y + dy);
          v += Math.sqrt(sample(image, p.x, p.y)) / 9;
        }
      }
      (x > 0 && y > 0 && x < 7 && y < 7 ? inner : border).push(v);
    }
  }
  const sorted = (list: number[]) => [...list].sort((a, b) => a - b);
  const black = sorted(border)[7]!;
  const white = sorted(inner)[31]!;
  if (white - black < 20) return null;
  const threshold = (black + white) / 2;
  if (border.filter((v) => v > threshold).length > MAX_WRONG_BORDER) return null;
  return Uint8Array.from(inner, (v) => (v > threshold ? 1 : 0));
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Twice-signed-area formula; positive is clockwise on screen. */
function polygonArea(points: readonly Point[]): number {
  let sum = 0;
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length]!;
    sum += p.x * q.y - q.x * p.y;
  });
  return sum / 2;
}

function assemblePage(
  image: ImageData,
  vehicle: VehicleDef,
  markers: Marker[],
): { corners: Point[]; blur: number } | null {
  const byCorner = [0, 1, 2, 3].map((c) => markers.filter((m) => m.corner === c).slice(0, 3));
  const missing = byCorner.flatMap((list, c) => (list.length ? [] : [c]));
  if (missing.length > 2) return null;

  // More than one combination only when two pages of the same vehicle are in view.
  let best: { corners: Point[]; blur: number; misfit: number } | null = null;
  const options = byCorner.map((list) => (list.length ? list : [null]));
  for (const a of options[0]!)
    for (const b of options[1]!)
      for (const c of options[2]!)
        for (const d of options[3]!) {
          const picked = [a, b, c, d];
          const page = checkPage(image, vehicle, picked);
          if (page && (!best || page.misfit < best.misfit)) best = page;
        }
  return best;
}

function checkPage(image: ImageData, vehicle: VehicleDef, picked: (Marker | null)[]) {
  const from: Point[] = [];
  const to: Point[] = [];
  const found: (ReturnType<typeof refineMarker> | null)[] = picked.map(() => null);
  const add = (c: number, start: readonly Point[]) => {
    const marker = refineMarker(image, start);
    found[c] = marker;
    from.push(...markerCorners(c));
    to.push(...marker.points);
  };
  picked.forEach((m, c) => m && add(c, m.points));

  // The other markers place a missing one. Scribbles that touch its border hide it from the
  // contour search, but its code can still be read.
  for (let c = 0; c < 4; c++) {
    if (found[c]) continue;
    const rough = fitHomography(from, to);
    if (!rough || !isPlausible(rough, from, to, MAX_MISFIT_MM)) return null;
    const expected = markerCorners(c).map((p) => project(rough, p.x, p.y));
    const guess = refineMarker(image, expected).points;
    const bits = readBits(image, guess);
    const code = known.find((k) => k.vehicle === vehicle && k.corner === c)!.bits;
    if (!bits || wrongBits(bits, code, 0, 36) > MAX_WRONG_BITS_EXPECTED) return null;
    add(c, guess);
    const h = fitHomography(from, to);
    if (h && isPlausible(h, from, to, MAX_MISFIT_MM)) continue;
    // A scribble along the edge pulled the corners away; the other markers know better.
    found[c] = { points: expected, blurs: [] };
    to.splice(-4, 4, ...expected);
  }

  const corners = found.flatMap((f) => f!.points);
  const blurs = found.flatMap((f) => f!.blurs).sort((a, b) => a - b);
  const h = fitHomography(PAGE_CORNERS, corners);
  if (!h || !isPlausible(h, PAGE_CORNERS, corners, MAX_MISFIT_MM)) return null;
  const blur = blurs[Math.floor(blurs.length * 0.75)] ?? Infinity;
  return { corners, blur, misfit: misfitMm(h, PAGE_CORNERS, corners) };
}

/** Largest corner error, converted to page millimetres with each point's local scale. */
function misfitMm(h: Homography, from: readonly Point[], to: readonly Point[]): number {
  let worst = 0;
  from.forEach((p, i) => {
    const q = project(h, p.x, p.y);
    worst = Math.max(worst, distance(q, to[i]!) / pixelsPerMm(h, p));
  });
  return worst;
}

function pixelsPerMm(h: Homography, p: Point): number {
  const q = project(h, p.x, p.y);
  return Math.min(distance(q, project(h, p.x + 1, p.y)), distance(q, project(h, p.x, p.y + 1)));
}

function isPlausible(
  h: Homography,
  from: readonly Point[],
  to: readonly Point[],
  maxMisfit: number,
): boolean {
  const outline = [
    [0, 0],
    [PAGE.width, 0],
    [PAGE.width, PAGE.height],
    [0, PAGE.height],
  ] as const;
  // The whole page must lie in front of the camera, face up (not mirrored).
  const depths = outline.map(([x, y]) => depth(h, x, y));
  if (depths.some((d) => !(d > 0)) || Math.max(...depths) > 3 * Math.min(...depths)) return false;
  const quad = outline.map(([x, y]) => project(h, x, y));
  for (let i = 0; i < 4; i++) {
    if (polygonArea([quad[i]!, quad[(i + 1) % 4]!, quad[(i + 2) % 4]!]) <= 0) return false;
  }
  return misfitMm(h, from, to) <= maxMisfit;
}

/** Brightness at a subpixel position, squared to be roughly linear in light. */
function sample(image: ImageData, x: number, y: number): number {
  const cx = Math.min(image.width - 1.001, Math.max(0, x));
  const cy = Math.min(image.height - 1.001, Math.max(0, y));
  const x0 = Math.floor(cx);
  const y0 = Math.floor(cy);
  const fx = cx - x0;
  const fy = cy - y0;
  const d = image.data;
  const i = (y0 * image.width + x0) * 4;
  const j = i + image.width * 4;
  const g = (k: number) => {
    const v = d[k]! * 0.299 + d[k + 1]! * 0.587 + d[k + 2]! * 0.114;
    return v * v;
  };
  return (g(i) * (1 - fx) + g(i + 4) * fx) * (1 - fy) + (g(j) * (1 - fx) + g(j + 4) * fx) * fy;
}

/**
 * Finds where each side of the marker turns from black to paper along many short normals,
 * fits a line through those points and intersects the lines.
 */
function refineMarker(
  image: ImageData,
  points: readonly Point[],
): { points: Point[]; blurs: number[] } {
  const lines: (Line | null)[] = [];
  const blurs: number[] = [];
  for (let side = 0; side < 4; side++) {
    const a = points[side]!;
    const b = points[(side + 1) % 4]!;
    const opposite = distance(points[(side + 2) % 4]!, points[(side + 3) % 4]!);
    const length = distance(a, b);
    // Outward normal of a clockwise outline.
    const nx = (b.y - a.y) / length;
    const ny = -(b.x - a.x) / length;
    const heightHere =
      (distance(b, points[(side + 2) % 4]!) + distance(a, points[(side + 3) % 4]!)) / 2;
    const modulePx = heightHere / 8;
    const reach = Math.min(modulePx * 0.85, 24);
    const step = Math.max(0.5, reach / 12);
    const steps = Math.round(reach / step);
    const edge: Point[] = [];
    const widths: number[] = [];
    const count = Math.min(32, Math.max(10, Math.round(Math.max(length, opposite) / 3)));
    const profile = new Float64Array(steps * 2 + 1);
    for (let k = 0; k < count; k++) {
      const t = 0.06 + (0.88 * (k + 0.5)) / count;
      const px = a.x + (b.x - a.x) * t;
      const py = a.y + (b.y - a.y) * t;
      for (let s = -steps; s <= steps; s++)
        profile[s + steps] = sample(image, px + nx * s * step, py + ny * s * step);
      const found = findEdge(profile);
      if (!found) continue;
      const offset = (found.at - steps) * step;
      edge.push({ x: px + nx * offset, y: py + ny * offset });
      widths.push(found.width * step);
    }
    lines.push(edge.length >= count * 0.4 ? fitLine(edge) : null);
    if (widths.length) {
      widths.sort((p, q) => p - q);
      blurs.push((widths[widths.length >> 1]! / modulePx) * MODULE);
    }
  }
  const limit = distance(points[0]!, points[2]!) * 0.15;
  return {
    points: points.map((p, i) => {
      const before = lines[(i + 3) % 4];
      const after = lines[i];
      const q = before && after ? intersect(before, after) : null;
      return q && distance(p, q) < limit ? q : p;
    }),
    blurs,
  };
}

/** Position and 25%-75% width of the steepest dark-to-light transition, in profile steps. */
function findEdge(profile: Float64Array): { at: number; width: number } | null {
  const n = profile.length;
  let steepest = 0;
  let rise = 0;
  for (let i = 1; i < n - 1; i++) {
    const g = profile[i + 1]! - profile[i - 1]!;
    if (g > rise) {
      rise = g;
      steepest = i;
    }
  }
  if (!steepest) return null;
  // Levels on both sides of the edge, out to where the profile stops being monotonic.
  let lo = steepest;
  let hi = steepest;
  while (lo > 0 && profile[lo - 1]! < profile[lo]!) lo--;
  while (hi < n - 1 && profile[hi + 1]! > profile[hi]!) hi++;
  const dark = profile[lo]!;
  const light = profile[hi]!;
  if (light < 400 || dark > light * 0.55) return null;
  const crossing = (level: number) => {
    const v = dark + (light - dark) * level;
    let i = lo;
    while (i < hi - 1 && profile[i + 1]! < v) i++;
    return i + (v - profile[i]!) / Math.max(1e-6, profile[i + 1]! - profile[i]!);
  };
  return { at: crossing(0.5), width: crossing(0.75) - crossing(0.25) };
}

/** Unit normal (a, b) and offset c with a·x + b·y = c. */
interface Line {
  a: number;
  b: number;
  c: number;
}

/** Total least squares, repeatedly ignoring points far from the line. */
function fitLine(points: readonly Point[]): Line | null {
  let kept = points;
  let line: Line | null = null;
  for (let round = 0; round < 4; round++) {
    let mx = 0;
    let my = 0;
    for (const p of kept) {
      mx += p.x / kept.length;
      my += p.y / kept.length;
    }
    let xx = 0;
    let xy = 0;
    let yy = 0;
    for (const p of kept) {
      xx += (p.x - mx) ** 2;
      xy += (p.x - mx) * (p.y - my);
      yy += (p.y - my) ** 2;
    }
    const angle = 0.5 * Math.atan2(2 * xy, xx - yy);
    const a = -Math.sin(angle);
    const b = Math.cos(angle);
    line = { a, b, c: a * mx + b * my };
    const off = (p: Point) => Math.abs(a * p.x + b * p.y - line!.c);
    const sorted = points.map(off).sort((p, q) => p - q);
    const limit = Math.max(0.35, sorted[sorted.length >> 1]! * 2.5);
    kept = points.filter((p) => off(p) <= limit);
    if (kept.length < 5) return null;
  }
  return line;
}

function intersect(p: Line, q: Line): Point | null {
  const det = p.a * q.b - q.a * p.b;
  if (Math.abs(det) < 0.2) return null;
  return { x: (p.c * q.b - q.c * p.b) / det, y: (p.a * q.c - q.a * p.c) / det };
}
