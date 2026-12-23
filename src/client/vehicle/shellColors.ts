import { DRAWING, type Point } from '../../shared/page.ts';
import { bounds, pointInPolygon } from '../../shared/outline.ts';

export type Rgb = [number, number, number];

export interface Pixels {
  width: number;
  height: number;
  data: ArrayLike<number>;
}

/** How far inside the silhouette colors are taken, in mm. Starts past the printed outline. */
const DEPTHS = [2.5, 4, 5.5, 7, 8.5, 10, 12, 14];
/** Gaussian radius of the smoothing along the outline, in mm. */
const SMOOTHING = 9;
const HUES = 12;
/** How strongly bare paper on the shell takes the tint. */
const TINT = 0.55;

/**
 * The color of the roof, hood, front and back: one color per outline point, taken from the
 * drawing just inside it. Printed lines and windows are skipped, and crayon counts for more
 * than bare paper, so a light scribble still gives a clear tint.
 */
export function shellColors(
  drawing: Pixels,
  outline: readonly Point[],
  normals: readonly Point[],
  arcs: readonly number[],
  windows: readonly (readonly Point[])[],
): Rgb[] {
  const scaleX = drawing.width / DRAWING.width;
  const scaleY = drawing.height / DRAWING.height;
  // Per outline point: weighted color sums for normal and for dark pixels.
  const light = outline.map(() => [0, 0, 0, 0]);
  const dark = outline.map(() => [0, 0, 0, 0]);

  outline.forEach((p, i) => {
    for (const depth of DEPTHS) {
      const at = { x: p.x - normals[i]!.x * depth, y: p.y - normals[i]!.y * depth };
      if (!pointInPolygon(at, outline) || windows.some((w) => pointInPolygon(at, w))) continue;
      const x = Math.min(drawing.width - 1, Math.max(0, Math.floor(at.x * scaleX)));
      const y = Math.min(drawing.height - 1, Math.max(0, Math.floor(at.y * scaleY)));
      const o = (y * drawing.width + x) * 4;
      const c = [drawing.data[o]!, drawing.data[o + 1]!, drawing.data[o + 2]!];
      const max = Math.max(...c);
      const chroma = (max - Math.min(...c)) / 255;
      const [sums, weight] = max < 95 ? [dark[i]!, 1] : [light[i]!, 0.3 + 2.5 * chroma];
      c.forEach((v, k) => {
        sums[k]! += v * weight;
      });
      sums[3]! += weight;
    }
  });

  const total = arcs[outline.length]!;
  return outline.map((_, i) => {
    const near = [0, 0, 0, 0];
    const nearDark = [0, 0, 0, 0];
    for (let j = 0; j < outline.length; j++) {
      let d = Math.abs(arcs[i]! - arcs[j]!);
      d = Math.min(d, total - d);
      if (d > SMOOTHING * 2.5) continue;
      const g = Math.exp(-(d * d) / (2 * SMOOTHING * SMOOTHING));
      for (let k = 0; k < 4; k++) {
        near[k]! += light[j]![k]! * g;
        nearDark[k]! += dark[j]![k]! * g;
      }
    }
    // Only when nearly everything is dark did the child really use black.
    const sums = nearDark[3]! > near[3]! * 3 ? nearDark : near;
    if (!sums[3]) return [255, 255, 255];
    return [sums[0]! / sums[3], sums[1]! / sums[3], sums[2]! / sums[3]];
  });
}

/**
 * The main crayon color within a shape, or in the whole drawing. Null when less than `coverage`
 * of it is colored.
 */
export function crayonColor(
  drawing: Pixels,
  shape: readonly Point[] | null,
  coverage: number,
  /** Parts of the shape that belong to something else. */
  except: readonly (readonly Point[])[] = [],
): Rgb | null {
  const area = shape ? bounds(shape) : { x: 0, y: 0, width: DRAWING.width, height: DRAWING.height };
  const step = Math.min(1.5, Math.max(0.5, Math.min(area.width, area.height) / 12));
  // Per hue: weighted red, green and blue, and the weight.
  const hues = Array.from({ length: HUES }, () => [0, 0, 0, 0]);
  const black = [0, 0, 0, 0];
  let samples = 0;
  let colored = 0;
  for (let y = area.y + step / 2; y < area.y + area.height; y += step) {
    for (let x = area.x + step / 2; x < area.x + area.width; x += step) {
      const at = { x, y };
      if (shape && (!pointInPolygon(at, shape) || except.some((e) => pointInPolygon(at, e))))
        continue;
      const column = Math.floor((x * drawing.width) / DRAWING.width);
      const row = Math.floor((y * drawing.height) / DRAWING.height);
      const o = (row * drawing.width + column) * 4;
      const c: Rgb = [drawing.data[o]!, drawing.data[o + 1]!, drawing.data[o + 2]!];
      const max = Math.max(...c);
      const chroma = (max - Math.min(...c)) / 255;
      samples++;
      if (max < 95) add(black, c, 1);
      else if (chroma > 0.16) {
        colored++;
        add(hues[Math.floor(hue(c) * HUES) % HUES]!, c, chroma);
      }
    }
  }
  if (shape && black[3]! > samples * 0.6) return average(black);
  if (!colored || colored < samples * coverage) return null;
  const around = hues.map((_, i) => {
    const sum = [0, 0, 0, 0];
    for (const k of [i - 1, i, i + 1])
      hues[(k + HUES) % HUES]!.forEach((v, j) => {
        sum[j]! += v;
      });
    return sum;
  });
  return average(around.reduce((best, s) => (s[3]! > best[3]! ? s : best)));
}

/** Gives bare paper on the shell a hint of the tint, so a sparsely colored toy isn't plain white. */
export function tintPaper(colors: readonly Rgb[], tint: Rgb): Rgb[] {
  return colors.map((c) => {
    const max = Math.max(...c);
    const chroma = (max - Math.min(...c)) / 255;
    const paper = clamp(1 - chroma / 0.25) * clamp((max - 150) / 70);
    return c.map((v, k) => v + (255 + (tint[k]! - 255) * TINT - v) * paper) as Rgb;
  });
}

function hue([r, g, b]: Rgb): number {
  const max = Math.max(r, g, b);
  const range = max - Math.min(r, g, b) || 1;
  const sixth = max === r ? (g - b) / range : max === g ? 2 + (b - r) / range : 4 + (r - g) / range;
  return (((sixth / 6) % 1) + 1) % 1;
}

function add(sum: number[], c: Rgb, weight: number): void {
  c.forEach((v, k) => {
    sum[k]! += v * weight;
  });
  sum[3]! += weight;
}
const average = (sum: number[]): Rgb => [sum[0]! / sum[3]!, sum[1]! / sum[3]!, sum[2]! / sum[3]!];
const clamp = (v: number) => Math.min(1, Math.max(0, v));
