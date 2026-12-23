import { MARKER_MARGIN, PAGE } from '../../src/shared/page.ts';
import type { Point } from '../../src/shared/page.ts';
import { fitHomography, project } from '../../src/client/scan/homography.ts';
import { between, encode, pick, random, toLinear } from './image.ts';
import type { Random } from './image.ts';
import type { Raster } from './page.ts';

export interface SceneOptions {
  width: number;
  height: number;
  /** Angle between the camera axis and the page normal, and its direction, in degrees. */
  tilt: number;
  tiltDirection: number;
  /** Rotation of the page in the picture, in degrees. */
  rotation: number;
  /** Fraction of the picture that the page spans, in whichever direction it touches first. */
  fill: number;
  /** Position of the page within the room that `fill` leaves, -1..1. */
  offset: Point;
  /** Gaussian sigma in pixels. */
  blur: number;
  /** Length of a straight motion smear, in pixels. */
  motion: number;
  noise: number;
  /** Brightness of white paper in linear light. */
  exposure: number;
  /** Relative light color. */
  light: readonly [number, number, number];
  /** Relative brightness of the darkest side of the picture. */
  gradient: number;
  /** Relative brightness inside a cast shadow (1 = none) and the softness of its edge as a fraction of the picture. */
  shadow: number;
  shadowSoftness: number;
  /** How far the paper bulges up, in millimetres. */
  curl: number;
  seed: number;
}

export interface Scene {
  image: ImageData;
  /** Where a point on the page (in millimetres) really is in the picture. */
  toImage(p: Point): Point;
}

/** Conditions a parent at a kitchen table will produce. */
export function realistic(seed: number, size: { width: number; height: number }): SceneOptions {
  const r = random(seed * 7919 + 13);
  return {
    ...size,
    tilt: between(r, 0, 40),
    tiltDirection: between(r, 0, 360),
    rotation: between(r, 0, 360),
    fill: between(r, 0.6, 0.97),
    offset: { x: between(r, -1, 1), y: between(r, -1, 1) },
    blur: between(r, 0.6, 1.8) * (size.width / 1440),
    motion: r() < 0.3 ? between(r, 0, 4) : 0,
    noise: between(r, 1.5, 6),
    exposure: between(r, 0.3, 0.95),
    light: pick(r, [
      [1, 1, 1],
      [1, 0.88, 0.7],
      [1, 0.78, 0.5],
      [0.88, 0.95, 1],
      [1, 0.95, 0.86],
    ] as const),
    gradient: between(r, 0.45, 1),
    shadow: r() < 0.4 ? between(r, 0.4, 0.8) : 1,
    shadowSoftness: between(r, 0.004, 0.2),
    curl: r() < 0.5 ? between(r, 0, 5) : 0,
    seed,
  };
}

type V3 = [number, number, number];

function camera(o: SceneOptions) {
  const rad = Math.PI / 180;
  const f = 0.75 * Math.max(o.width, o.height);
  const [cr, sr] = [Math.cos(o.rotation * rad), Math.sin(o.rotation * rad)];
  const [cd, sd] = [Math.cos(o.tiltDirection * rad), Math.sin(o.tiltDirection * rad)];
  const [ct, st] = [Math.cos(o.tilt * rad), Math.sin(o.tilt * rad)];
  const turn = (x: number, y: number, z: number): V3 => {
    const a = cr * x - sr * y;
    const b = sr * x + cr * y;
    // Rotate by the tilt around the axis (cd, sd, 0).
    const along = a * cd + b * sd;
    const across = -a * sd + b * cd;
    const across2 = across * ct - z * st;
    const z2 = across * st + z * ct;
    return [along * cd - across2 * sd, along * sd + across2 * cd, z2];
  };
  let distance = 400;
  let cx = 0;
  let cy = 0;
  const to = (p: Point, z = 0): Point => {
    const [x, y, depth] = turn(p.x - PAGE.width / 2, p.y - PAGE.height / 2, -z);
    const w = depth + distance;
    return { x: (f * x) / w + cx, y: (f * y) / w + cy };
  };
  const inset = MARKER_MARGIN - 4;
  const corners = [
    [inset, inset],
    [PAGE.width - inset, inset],
    [PAGE.width - inset, PAGE.height - inset],
    [inset, PAGE.height - inset],
  ].map(([x, y]) => ({ x: x!, y: y! }));
  const bounds = () => {
    const q = corners.map((c) => to(c));
    const xs = q.map((p) => p.x);
    const ys = q.map((p) => p.y);
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  };
  for (let i = 0; i < 12; i++) {
    const b = bounds();
    distance *= Math.max((b.x1 - b.x0) / o.width, (b.y1 - b.y0) / o.height) / o.fill;
  }
  const b = bounds();
  const freeX = o.width - (b.x1 - b.x0);
  const freeY = o.height - (b.y1 - b.y0);
  cx = -b.x0 + freeX * (0.5 + 0.45 * o.offset.x);
  cy = -b.y0 + freeY * (0.5 + 0.45 * o.offset.y);
  return to;
}

/** Tables, tiles, toys, books: lots of straight dark edges. Linear light, 3 floats per pixel. */
export function clutter(r: Random, width: number, height: number): Float32Array {
  const out = new Float32Array(width * height * 3);
  const base = [between(r, 0.05, 0.7), between(r, 0.05, 0.6), between(r, 0.05, 0.5)];
  const grain = between(r, 0.02, 0.4);
  const freq = between(r, 0.01, 0.2);
  const wood = r() < 0.6;
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i += 3) {
      const g = wood
        ? 1 -
          grain * (0.5 + 0.5 * Math.sin(y * freq + 3 * Math.sin(x * 0.004) + Math.sin(y * 0.03)))
        : (Math.floor(x * freq * 0.1) + Math.floor(y * freq * 0.1)) % 2
          ? 1 - grain * 2
          : 1;
      for (let c = 0; c < 3; c++) out[i + c] = base[c]! * g;
    }
  }
  const things = Math.round(between(r, 8, 30));
  for (let k = 0; k < things; k++) {
    const kind = r();
    const w = between(r, 20, width * 0.35);
    const h = kind < 0.4 ? w : between(r, 10, height * 0.3);
    const cx = r() * width;
    const cy = r() * height;
    const a = between(r, 0, Math.PI);
    const [ca, sa] = [Math.cos(a), Math.sin(a)];
    const color = kind < 0.4 ? [0.02, 0.02, 0.02] : [r() ** 2, r() ** 2, r() ** 2];
    const bits = Array.from({ length: 64 }, () => r() < 0.5);
    const reach = Math.hypot(w, h) / 2;
    for (let y = Math.max(0, Math.floor(cy - reach)); y < Math.min(height, cy + reach); y++) {
      for (let x = Math.max(0, Math.floor(cx - reach)); x < Math.min(width, cx + reach); x++) {
        const u = ((x - cx) * ca + (y - cy) * sa) / w + 0.5;
        const v = (-(x - cx) * sa + (y - cy) * ca) / h + 0.5;
        if (u < -0.12 || v < -0.12 || u >= 1.12 || v >= 1.12) continue;
        const i = (y * width + x) * 3;
        const outside = u < 0 || v < 0 || u >= 1 || v >= 1;
        if (kind < 0.4) {
          // Black frame with a random pattern on white: as marker-like as it gets.
          const cu = Math.floor(u * 8);
          const cv = Math.floor(v * 8);
          const inner = cu > 0 && cv > 0 && cu < 7 && cv < 7;
          const white = outside || (inner && bits[cv * 8 + cu]);
          for (let c = 0; c < 3; c++) out[i + c] = white ? 0.8 : color[c]!;
        } else if (!outside) {
          for (let c = 0; c < 3; c++) out[i + c] = color[c]!;
        }
      }
    }
  }
  return out;
}

function gaussian(sigma: number): Float32Array {
  const reach = Math.max(1, Math.ceil(sigma * 2.5));
  const k = Float32Array.from({ length: reach * 2 + 1 }, (_, i) =>
    Math.exp(-0.5 * ((i - reach) / sigma) ** 2),
  );
  const sum = k.reduce((a, b) => a + b);
  return k.map((v) => v / sum);
}

/** Convolves 3-channel data along the pixel direction (dx, dy). */
function smear(
  src: Float32Array,
  width: number,
  height: number,
  kernel: Float32Array,
  dx: number,
  dy: number,
): Float32Array {
  const out = new Float32Array(src.length);
  const reach = kernel.length >> 1;
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i += 3) {
      for (let k = -reach; k <= reach; k++) {
        const sx = Math.min(width - 1, Math.max(0, Math.round(x + k * dx)));
        const sy = Math.min(height - 1, Math.max(0, Math.round(y + k * dy)));
        const j = (sy * width + sx) * 3;
        const w = kernel[k + reach]!;
        out[i]! += src[j]! * w;
        out[i + 1]! += src[j + 1]! * w;
        out[i + 2]! += src[j + 2]! * w;
      }
    }
  }
  return out;
}

/** Photographs the page (or just the clutter, without one). */
export function photograph(page: Raster | null, o: SceneOptions): Scene {
  const { width, height } = o;
  const r = random(o.seed * 104729 + 1);
  let light = clutter(r, width, height);
  const to = camera(o);
  const bulge = between(r, 0.3, 0.7) * PAGE.width;
  const lift = (x: number) => o.curl * Math.cos(((x - bulge) / PAGE.width) * Math.PI);
  const toImage = (p: Point) => to(p, o.curl ? lift(p.x) : 0);

  if (page) {
    const corners = [
      [0, 0],
      [PAGE.width, 0],
      [PAGE.width, PAGE.height],
      [0, PAGE.height],
    ].map(([x, y]) => ({ x: x!, y: y! }));
    const inverse = fitHomography(
      corners.map((c) => to(c)),
      corners,
    )!;
    for (let y = 0, i = 0; y < height; y++) {
      for (let x = 0; x < width; x++, i += 3) {
        let p = project(inverse, x, y);
        if (p.x < -12 || p.y < -12 || p.x > PAGE.width + 12 || p.y > PAGE.height + 12) continue;
        if (o.curl) {
          for (let k = 0; k < 2; k++) {
            const bent = to(p, lift(p.x));
            const flat = to(p);
            p = project(inverse, x - bent.x + flat.x, y - bent.y + flat.y);
          }
        }
        const u = p.x * page.pxPerMm - 0.5;
        const v = p.y * page.pxPerMm - 0.5;
        if (u < 0 || v < 0 || u >= page.width - 1 || v >= page.height - 1) continue;
        const u0 = u | 0;
        const v0 = v | 0;
        const fu = u - u0;
        const fv = v - v0;
        const j = (v0 * page.width + u0) * 4;
        const down = j + page.width * 4;
        for (let c = 0; c < 3; c++) {
          light[i + c] =
            (toLinear[page.data[j + c]!]! * (1 - fu) + toLinear[page.data[j + 4 + c]!]! * fu) *
              (1 - fv) +
            (toLinear[page.data[down + c]!]! * (1 - fu) +
              toLinear[page.data[down + 4 + c]!]! * fu) *
              fv;
        }
      }
    }
  }

  const [ga, sa] = [between(r, 0, 2 * Math.PI), between(r, 0, 2 * Math.PI)];
  const shadowAt = between(r, -0.3, 0.3);
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i += 3) {
      const u = x / width - 0.5;
      const v = y / height - 0.5;
      const side = 0.5 + (u * Math.cos(ga) + v * Math.sin(ga)) / 1.42;
      let l = o.exposure * (o.gradient + (1 - o.gradient) * side);
      if (o.shadow < 1) {
        const s =
          (u * Math.cos(sa) + v * Math.sin(sa) + 0.02 * Math.sin(12 * (u - v)) - shadowAt) /
          o.shadowSoftness;
        const t = Math.min(1, Math.max(0, s + 0.5));
        l *= o.shadow + (1 - o.shadow) * t * t * (3 - 2 * t);
      }
      light[i]! *= l * o.light[0];
      light[i + 1]! *= l * o.light[1];
      light[i + 2]! *= l * o.light[2];
    }
  }

  if (o.blur > 0) {
    const k = gaussian(o.blur);
    light = smear(smear(light, width, height, k, 1, 0), width, height, k, 0, 1);
  }
  if (o.motion > 1) {
    const n = Math.round(o.motion) | 1;
    const a = between(r, 0, Math.PI);
    light = smear(light, width, height, new Float32Array(n).fill(1 / n), Math.cos(a), Math.sin(a));
  }

  // Precomputed noise: drawing a fresh pair per pixel would dominate the run time.
  const noise = Float32Array.from(
    { length: 65537 },
    () => (r() + r() + r() + r() - 2) * 1.73 * o.noise,
  );
  const data = new Uint8ClampedArray(width * height * 4);
  let n = 0;
  for (let i = 0, j = 0; j < data.length; i += 3, j += 4) {
    n = (n + 7919) % 65537;
    const shared = noise[n]!;
    data[j] = encode(light[i]!) + shared * 0.7 + noise[(n + 31) % 65537]! * 0.7;
    data[j + 1] = encode(light[i + 1]!) + shared * 0.7 + noise[(n + 63) % 65537]! * 0.7;
    data[j + 2] = encode(light[i + 2]!) + shared * 0.7 + noise[(n + 95) % 65537]! * 0.7;
    data[j + 3] = 255;
  }
  return { image: new ImageData(data, width, height), toImage };
}
