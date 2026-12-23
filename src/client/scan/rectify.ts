import { DRAWING, MARKER_ORIGINS, MARKER_SIZE, PAGE, TEXTURE } from '../../shared/page.ts';
import { PAGE_CORNERS } from './detect.ts';
import { fitHomography, multiply, project, solve } from './homography.ts';
import type { Homography } from './homography.ts';
import type { PageDetection } from './types.ts';

/** Paper is mapped slightly above white, so that paper grain and noise disappear. */
const WHITE_GAIN = 1.03;
const SATURATION = 1.15;

/** Flattens the drawing out of the photo and corrects the light with the paper as reference. */
export function rectify(image: ImageData, detection: PageDetection): ImageData {
  const h = fitHomography(PAGE_CORNERS, detection.corners);
  if (!h) throw new Error('Degenerate page corners');
  const toPage = [
    DRAWING.width / TEXTURE.width,
    0,
    DRAWING.x,
    0,
    DRAWING.height / TEXTURE.height,
    DRAWING.y,
    0,
    0,
    1,
  ];
  const flat = resample(image, multiply(h, toPage));
  whiten(flat, estimatePaper(image, h));
  return new ImageData(flat, TEXTURE.width, TEXTURE.height);
}

/** Bilinear lookup of RGB, added to out[at..at+2]. */
function addSample(
  image: ImageData,
  x: number,
  y: number,
  out: Float32Array | Float64Array,
  at: number,
): void {
  const cx = Math.min(image.width - 1.001, Math.max(0, x));
  const cy = Math.min(image.height - 1.001, Math.max(0, y));
  const x0 = cx | 0;
  const y0 = cy | 0;
  const fx = cx - x0;
  const fy = cy - y0;
  const d = image.data;
  const i = (y0 * image.width + x0) * 4;
  const j = i + image.width * 4;
  const a = (1 - fx) * (1 - fy);
  const b = fx * (1 - fy);
  const c = (1 - fx) * fy;
  const e = fx * fy;
  out[at]! += d[i]! * a + d[i + 4]! * b + d[j]! * c + d[j + 4]! * e;
  out[at + 1]! += d[i + 1]! * a + d[i + 5]! * b + d[j + 1]! * c + d[j + 5]! * e;
  out[at + 2]! += d[i + 2]! * a + d[i + 6]! * b + d[j + 2]! * c + d[j + 6]! * e;
}

function resample(image: ImageData, h: Homography): Uint8ClampedArray<ArrayBuffer> {
  const { width, height } = TEXTURE;
  const out = new Uint8ClampedArray(width * height * 4);
  // Enough samples per texture pixel that none of the photo's pixels are skipped.
  let scale = 0;
  for (const [x, y] of [
    [0, 0],
    [width, 0],
    [width, height],
    [0, height],
  ] as const) {
    const p = project(h, x, y);
    const q = project(h, x + 1, y);
    const r = project(h, x, y + 1);
    scale = Math.max(scale, Math.hypot(p.x - q.x, p.y - q.y), Math.hypot(p.x - r.x, p.y - r.y));
  }
  const n = Math.min(4, Math.max(1, Math.ceil(scale - 0.2)));
  const sum = new Float32Array(3);
  let at = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      sum.fill(0);
      for (let sy = 0; sy < n; sy++) {
        const v = y + (sy + 0.5) / n;
        for (let sx = 0; sx < n; sx++) {
          const u = x + (sx + 0.5) / n;
          const w = h[6]! * u + h[7]! * v + h[8]!;
          addSample(
            image,
            (h[0]! * u + h[1]! * v + h[2]!) / w,
            (h[3]! * u + h[4]! * v + h[5]!) / w,
            sum,
            0,
          );
        }
      }
      out[at++] = sum[0]! / (n * n);
      out[at++] = sum[1]! / (n * n);
      out[at++] = sum[2]! / (n * n);
      out[at++] = 255;
    }
  }
  return out;
}

/** Spacing of the spots where the page's brightness is measured, in millimetres. */
const SPOT = 2;
const COLS = Math.floor(PAGE.width / SPOT);
const ROWS = Math.floor(PAGE.height / SPOT);

interface Spots {
  /** Log RGB per spot, NaN where there is no usable measurement (markers, outside the photo). */
  log: Float32Array;
  /** Outside the drawing, where the page is printed blank. */
  margin: Uint8Array;
}

function measureSpots(image: ImageData, h: Homography): Spots {
  const log = new Float32Array(COLS * ROWS * 3).fill(Number.NaN);
  const margin = new Uint8Array(COLS * ROWS);
  const sum = new Float64Array(3);
  const inset = 4;
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const x = (col + 0.5) * SPOT;
      const y = (row + 0.5) * SPOT;
      if (x < inset || y < inset || x > PAGE.width - inset || y > PAGE.height - inset) continue;
      const onMarker = MARKER_ORIGINS.some(
        (o) => x > o.x - 2 && x < o.x + MARKER_SIZE + 2 && y > o.y - 2 && y < o.y + MARKER_SIZE + 2,
      );
      if (onMarker) continue;
      const p = project(h, x, y);
      if (p.x < 2 || p.y < 2 || p.x > image.width - 3 || p.y > image.height - 3) continue;
      sum.fill(0);
      for (const dx of [-0.6, 0, 0.6]) {
        for (const dy of [-0.6, 0, 0.6]) {
          const q = project(h, x + dx, y + dy);
          addSample(image, q.x, q.y, sum, 0);
        }
      }
      const i = row * COLS + col;
      for (let ch = 0; ch < 3; ch++) log[i * 3 + ch] = Math.log(Math.max(1, sum[ch]! / 9));
      if (
        x < DRAWING.x - 1 ||
        x > DRAWING.x + DRAWING.width + 1 ||
        y < DRAWING.y - 1 ||
        y > DRAWING.y + DRAWING.height + 1
      ) {
        margin[i] = 1;
      }
    }
  }
  return { log, margin };
}

const TERMS = 6;

/** Terms of a quadratic over the page, per spot. */
const BASIS = (() => {
  const out = new Float32Array(COLS * ROWS * TERMS);
  for (let row = 0, i = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++, i += TERMS) {
      const u = ((col + 0.5) / COLS) * 2 - 1;
      const v = ((row + 0.5) / ROWS) * 2 - 1;
      out.set([1, u, v, u * u, u * v, v * v], i);
    }
  }
  return out;
})();

/** Fits a quadratic to each channel over the chosen spots and returns its value at every spot. */
function fitLight(log: Float32Array, chosen: readonly number[]): Float32Array | null {
  const out = new Float32Array(log.length);
  for (let ch = 0; ch < 3; ch++) {
    const a = new Float64Array(TERMS * TERMS);
    const b = new Float64Array(TERMS);
    for (const s of chosen) {
      for (let i = 0; i < TERMS; i++) {
        const bi = BASIS[s * TERMS + i]!;
        for (let j = 0; j < TERMS; j++) a[i * TERMS + j]! += bi * BASIS[s * TERMS + j]!;
        b[i]! += bi * log[s * 3 + ch]!;
      }
    }
    // Damps the curvature where few spots are left to determine it.
    for (let i = 0; i < TERMS; i++)
      a[i * TERMS + i]! += chosen.length * (i === 0 ? 1e-9 : i < 3 ? 1e-4 : 2e-3);
    const c = solve(a, b);
    if (!c) return null;
    for (let s = 0; s < COLS * ROWS; s++) {
      let v = 0;
      for (let i = 0; i < TERMS; i++) v += BASIS[s * TERMS + i]! * c[i]!;
      out[s * 3 + ch] = v;
    }
  }
  return out;
}

/** Log RGB that blank paper has, or would have, at every spot of the page. */
function estimatePaper(image: ImageData, h: Homography): Float32Array {
  const { log, margin } = measureSpots(image, h);
  const measured: number[] = [];
  for (let i = 0; i < margin.length; i++) if (!Number.isNaN(log[i * 3]!)) measured.push(i);
  const margins = measured.filter((i) => margin[i]);

  // Scribbles, print and shadows only make paper darker, so start from the brighter margin.
  let paper: Float32Array = new Float32Array(log.length);
  for (let ch = 0; ch < 3; ch++) {
    const values = margins.map((i) => log[i * 3 + ch]!).sort((a, b) => a - b);
    const level = values[Math.floor(values.length * 0.7)] ?? Math.log(255);
    for (let i = 0; i < margin.length; i++) paper[i * 3 + ch] = level;
  }
  if (margins.length < 80) return paper;

  /** Brightness relative to the current estimate, or NaN when the tint is not that of paper. */
  const shade = (i: number, tint: number) => {
    const r = log[i * 3]! - paper[i * 3]!;
    const g = log[i * 3 + 1]! - paper[i * 3 + 1]!;
    const b = log[i * 3 + 2]! - paper[i * 3 + 2]!;
    const mean = (r + g + b) / 3;
    return Math.abs(r - mean) < tint && Math.abs(g - mean) < tint && Math.abs(b - mean) < tint
      ? mean
      : Number.NaN;
  };
  const rounds: [tolerance: number, tint: number, from: number[]][] = [
    [0.7, 0.25, margins],
    [0.45, 0.18, margins],
    [0.3, 0.12, margins],
    [0.2, 0.08, margins],
    [0.12, 0.05, margins],
    [0.1, 0.04, measured],
    [0.08, 0.035, measured],
  ];
  for (const [tolerance, tint, from] of rounds) {
    const kept = from.filter((i) => {
      const v = shade(i, tint);
      return v > -tolerance && v < tolerance * 1.5;
    });
    if (kept.length < 80) break;
    paper = fitLight(log, kept) ?? paper;
  }

  const shades = Float32Array.from(margin, (_, i) => shade(i, 0.08));
  addShadows(paper, log, findBlank(shades, margin));
  return paper;
}

/**
 * Spots that are blank paper, including paper in a cast shadow. A shadow keeps the paper's tint and
 * is even, and it is recognized in the margins, which are known to be blank. From there it is
 * followed into the drawing, across printed lines but not into colored areas.
 */
function findBlank(shades: Float32Array, margin: Uint8Array): Uint8Array {
  const blank = new Uint8Array(shades.length);
  const queue: number[] = [];
  const add = (i: number) => {
    if (blank[i]) return;
    blank[i] = 1;
    queue.push(i);
  };
  const shadow: number[] = [];
  shades.forEach((v, i) => {
    if (Math.abs(v) < 0.08) add(i);
    else if (margin[i] && v > -1.1 && v < 0.3) {
      let similar = 0;
      forNeighbours(i, 2, (j) => {
        if (Math.abs(shades[j]! - v) < 0.05) similar++;
      });
      if (similar >= 9) shadow.push(i);
    }
  });
  // No darker than the shadow is in the margins: grey crayon usually is.
  const levels = shadow.map((i) => shades[i]!).sort((a, b) => a - b);
  const darkest = (levels.length > 25 ? levels[Math.floor(levels.length * 0.1)]! : 0) - 0.07;
  for (const i of shadow) if (shades[i]! > darkest) add(i);
  for (let i = queue.pop(); i !== undefined; i = queue.pop()) {
    const v = shades[i]!;
    forNeighbours(i, 2, (j) => {
      if (shades[j]! > darkest && Math.abs(shades[j]! - v) < 0.05) add(j);
    });
  }

  // Spots that partly cover a printed line or a crayon stroke are darker than those around them.
  const around: number[] = [];
  return blank.map((b, i) => {
    if (!b) return 0;
    around.length = 0;
    forNeighbours(i, 3, (j) => blank[j] && around.push(shades[j]!));
    around.sort((p, q) => p - q);
    return shades[i]! > (around[Math.floor(around.length * 0.8)] ?? 0) - 0.035 ? 1 : 0;
  });
}

function forNeighbours(i: number, reach: number, visit: (j: number) => void): void {
  const col = i % COLS;
  const row = (i - col) / COLS;
  for (let y = Math.max(0, row - reach); y <= Math.min(ROWS - 1, row + reach); y++) {
    for (let x = Math.max(0, col - reach); x <= Math.min(COLS - 1, col + reach); x++) {
      if (y !== row || x !== col) visit(y * COLS + x);
    }
  }
}

/** Replaces the smooth estimate by the measurement where the paper is blank, and blends in between. */
function addShadows(paper: Float32Array, log: Float32Array, blank: Uint8Array): void {
  for (let ch = 0; ch < 3; ch++) {
    const offset = Float32Array.from(blank, (b, i) =>
      b ? log[i * 3 + ch]! - paper[i * 3 + ch]! : 0,
    );
    // Relaxation: every other spot becomes the mean of its neighbours.
    for (let round = 0; round < 150; round++) {
      const speed = round < 140 ? 1.8 : 1;
      for (let row = 1; row < ROWS - 1; row++) {
        for (let i = row * COLS + 1; i < row * COLS + COLS - 1; i++) {
          if (blank[i]) continue;
          const mean =
            (offset[i - 1]! + offset[i + 1]! + offset[i - COLS]! + offset[i + COLS]!) / 4;
          offset[i]! += speed * (mean - offset[i]!);
        }
      }
    }
    for (let i = 0; i < offset.length; i++) paper[i * 3 + ch]! += offset[i]!;
  }
}

/** Makes a color slightly more vivid, in place. Exported for the tests. */
export function enliven(rgb: [number, number, number]): [number, number, number] {
  const luma = rgb[0] * 0.299 + rgb[1] * 0.587 + rgb[2] * 0.114;
  return [
    luma + (rgb[0] - luma) * SATURATION,
    luma + (rgb[1] - luma) * SATURATION,
    luma + (rgb[2] - luma) * SATURATION,
  ];
}

function whiten(data: Uint8ClampedArray, paper: Float32Array): void {
  const { width, height } = TEXTURE;
  const gains = paper.map((v) => (255 * WHITE_GAIN) / Math.exp(v));
  const rgb: [number, number, number] = [0, 0, 0];
  for (let y = 0; y < height; y++) {
    const v = (DRAWING.y + ((y + 0.5) * DRAWING.height) / height) / SPOT - 0.5;
    const row = Math.floor(v);
    const fy = v - row;
    for (let x = 0; x < width; x++) {
      const u = (DRAWING.x + ((x + 0.5) * DRAWING.width) / width) / SPOT - 0.5;
      const col = Math.floor(u);
      const fx = u - col;
      const g = (row * COLS + col) * 3;
      const at = (y * width + x) * 4;
      for (let ch = 0; ch < 3; ch++) {
        const top = gains[g + ch]! * (1 - fx) + gains[g + 3 + ch]! * fx;
        const bottom = gains[g + COLS * 3 + ch]! * (1 - fx) + gains[g + COLS * 3 + 3 + ch]! * fx;
        rgb[ch] = Math.min(255, data[at + ch]! * (top * (1 - fy) + bottom * fy));
      }
      const [r, gr, b] = enliven(rgb);
      data[at] = r;
      data[at + 1] = gr;
      data[at + 2] = b;
    }
  }
}
