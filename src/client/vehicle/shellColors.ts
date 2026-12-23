import { DRAWING, type Point } from '../../shared/page.ts';
import { pointInPolygon } from '../../shared/outline.ts';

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
