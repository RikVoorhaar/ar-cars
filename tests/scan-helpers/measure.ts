import { DRAWING, TEXTURE } from '../../src/shared/page.ts';
import type { Point } from '../../src/shared/page.ts';
import { PAGE_CORNERS } from '../../src/client/scan/detect.ts';
import { fitHomography, project } from '../../src/client/scan/homography.ts';
import { enliven } from '../../src/client/scan/rectify.ts';
import { deltaE } from './image.ts';
import { PATCHES } from './page.ts';
import type { Scene } from './scene.ts';

const PX_PER_MM = TEXTURE.width / DRAWING.width;

/** Distances in texture pixels between where the drawing is and where flattening looks for it. */
export function reprojectionErrors(scene: Scene, corners: readonly Point[]): number[] {
  const h = fitHomography(PAGE_CORNERS, corners)!;
  const errors: number[] = [];
  for (let i = 0; i <= 8; i++) {
    for (let j = 0; j <= 4; j++) {
      const p = { x: DRAWING.x + (DRAWING.width * i) / 8, y: DRAWING.y + (DRAWING.height * j) / 4 };
      const truth = scene.toImage(p);
      const got = project(h, p.x, p.y);
      const right = project(h, p.x + 1, p.y);
      const down = project(h, p.x, p.y + 1);
      const [a, b, c, d] = [right.x - got.x, down.x - got.x, right.y - got.y, down.y - got.y];
      const det = a * d - b * c;
      const ex = truth.x - got.x;
      const ey = truth.y - got.y;
      errors.push(Math.hypot((d * ex - b * ey) / det, (a * ey - c * ex) / det) * PX_PER_MM);
    }
  }
  return errors;
}

/** Median color of a square around a page position in the flattened drawing. */
export function colorAt(flat: ImageData, p: Point, sizeMm = 5): [number, number, number] {
  const cx = (p.x - DRAWING.x) * PX_PER_MM;
  const cy = (p.y - DRAWING.y) * PX_PER_MM;
  const half = (sizeMm * PX_PER_MM) / 2;
  const channels: [number[], number[], number[]] = [[], [], []];
  for (let y = Math.round(cy - half); y < cy + half; y++) {
    for (let x = Math.round(cx - half); x < cx + half; x++) {
      channels.forEach((list, ch) => list.push(flat.data[(y * flat.width + x) * 4 + ch]!));
    }
  }
  const [r, g, b] = channels.map((list) => quantile(list, 0.5));
  return [r!, g!, b!];
}

/** Color differences of the printed patches after flattening. */
export function patchErrors(flat: ImageData): number[] {
  return PATCHES.map((p) => deltaE(colorAt(flat, p), enliven(p.rgb)));
}

/** Places inside the car's drawing that are blank on the printed page, in millimetres from the drawing's corner. */
const BLANK = [
  [8, 8],
  [30, 16],
  [215, 8],
  [205, 20],
  [75, 32],
  [125, 32],
  [120, 78],
  [95, 60],
  [152, 55],
] as const;

/** Differences from white at spots that nobody colored. */
export function paperErrors(flat: ImageData): number[] {
  return BLANK.map(([x, y]) =>
    deltaE(colorAt(flat, { x: DRAWING.x + x, y: DRAWING.y + y }, 4), [255, 255, 255]),
  );
}

export function quantile(values: readonly number[], q: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] ?? Number.NaN;
}
