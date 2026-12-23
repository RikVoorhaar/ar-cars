import { describe, expect, it } from 'vitest';
import { random } from './scan-helpers/image.ts';
import { renderPage } from './scan-helpers/page.ts';
import { photograph, realistic } from './scan-helpers/scene.ts';
import { quantile, reprojectionErrors } from './scan-helpers/measure.ts';
import { detectPage, scanFrame } from '../src/client/scan/detect.ts';
import { markerId, MARKER_ORIGINS } from '../src/shared/page.ts';
import { pageSvg } from '../src/shared/pageSvg.ts';
import { VEHICLES } from '../src/shared/vehicles/index.ts';

const LANDSCAPE = { width: 1440, height: 1080 };
const PORTRAIT = { width: 1080, height: 1440 };
const car = VEHICLES[0]!;

const calm = {
  ...realistic(1, LANDSCAPE),
  tilt: 15,
  tiltDirection: 60,
  rotation: 0,
  fill: 0.85,
  offset: { x: 0, y: 0 },
  blur: 0.8,
  motion: 0,
  noise: 2,
  exposure: 0.8,
  gradient: 0.9,
  shadow: 1,
  curl: 0,
};

describe('detectPage', () => {
  it('finds pages in realistic photos and places the drawing accurately', () => {
    const count = 40;
    let found = 0;
    const flatErrors: number[] = [];
    const curledErrors: number[] = [];
    for (let seed = 1; seed <= count; seed++) {
      const vehicle = VEHICLES[seed % VEHICLES.length]!;
      const page = renderPage(vehicle, { seed, scribbles: 7, nearMarkers: seed % 3 === 0 ? 1 : 0 });
      const options = realistic(seed, seed % 2 ? PORTRAIT : LANDSCAPE);
      const scene = photograph(page, options);
      const detection = detectPage(scene.image);
      if (!detection) continue;
      found++;
      expect(detection.vehicle.id).toBe(vehicle.id);
      expect(detection.corners).toHaveLength(16);
      const worst = Math.max(...reprojectionErrors(scene, detection.corners));
      (options.curl ? curledErrors : flatErrors).push(worst);
    }
    expect(found / count).toBeGreaterThanOrEqual(0.95);
    // Texture pixels; one is 0.22 mm on paper.
    expect(quantile(flatErrors, 0.5)).toBeLessThan(0.3);
    expect(quantile(flatErrors, 0.9)).toBeLessThan(1.5);
    // A sheet that bulges up to 5 mm no longer fits a plane.
    expect(quantile(curledErrors, 0.9)).toBeLessThan(13);
  }, 60_000);

  it.each([0, 90, 180, 270])(
    'keeps the page upright when it is rotated by %i degrees',
    (rotation) => {
      const scene = photograph(renderPage(car, { seed: 1 }), { ...calm, rotation });
      const { corners } = detectPage(scene.image)!;
      const topLeft = scene.toImage(MARKER_ORIGINS[0]);
      expect(Math.hypot(corners[0]!.x - topLeft.x, corners[0]!.y - topLeft.y)).toBeLessThan(1);
      expect(Math.max(...reprojectionErrors(scene, corners))).toBeLessThan(0.5);
    },
  );

  it('never reports a page where there is none', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { image } = photograph(null, realistic(5000 + seed, LANDSCAPE));
      expect(detectPage(image), `seed ${seed}`).toBeNull();
    }
  }, 60_000);

  it.each([0.5, 1])(
    'needs all four markers (one covered by %f)',
    (amount) => {
      for (let seed = 1; seed <= 12; seed++) {
        const corner = seed % 4;
        const page = renderPage(car, { seed, cover: { corner, amount } });
        const scan = scanFrame(photograph(page, { ...calm, seed, rotation: seed * 30 }).image);
        expect(scan.detection, `seed ${seed}`).toBeNull();
        expect(scan.seen).toEqual([0, 1, 2, 3].map((c) => c !== corner));
        expect(scan.outlines).toHaveLength(3);
      }
    },
    60_000,
  );

  it('rejects markers in the wrong places and mirrored pages', () => {
    const swapped = swapMarkers(pageSvg(car), 0, 1);
    expect(
      detectPage(photograph(renderPage(car, { seed: 1, svg: swapped }), calm).image),
    ).toBeNull();
    const page = renderPage(car, { seed: 1 });
    const { image } = photograph(page, calm);
    expect(detectPage(image)).not.toBeNull();
    const mirrored = new ImageData(image.width, image.height);
    for (let y = 0; y < image.height; y++) {
      for (let x = 0; x < image.width; x++) {
        const from = (y * image.width + image.width - 1 - x) * 4;
        mirrored.data.set(image.data.subarray(from, from + 4), (y * image.width + x) * 4);
      }
    }
    expect(detectPage(mirrored)).toBeNull();
  });

  it('ignores markers of unknown vehicles and mixtures of two vehicles', () => {
    const unknown = { ...car, pageIndex: 60 };
    expect(detectPage(photograph(renderPage(unknown, { seed: 1 }), calm).image)).toBeNull();
    const other = { ...car, pageIndex: VEHICLES[1]?.pageIndex ?? 60 };
    expect(markerId(other.pageIndex, 0)).not.toBe(markerId(car.pageIndex, 0));
    const paths = markerPaths(pageSvg(other));
    let svg = pageSvg(car);
    markerPaths(svg).forEach((d, i) => {
      if (i >= 6) svg = svg.replace(d, paths[i]!);
    });
    expect(detectPage(photograph(renderPage(car, { seed: 1, svg }), calm).image)).toBeNull();
  });

  it('copes with images that are blank, tiny or pure noise', () => {
    expect(detectPage(new ImageData(640, 480))).toBeNull();
    expect(detectPage(new ImageData(8, 8))).toBeNull();
    const r = random(3);
    const noise = new ImageData(640, 480);
    noise.data.forEach((_, i) => (noise.data[i] = r() * 256));
    expect(detectPage(noise)).toBeNull();
  });
});

/** The black square and the white cells of each marker, in corner order. */
function markerPaths(svg: string): string[] {
  return [...svg.matchAll(/<path d="([^"]+)"/g)].slice(1, 9).map((m) => m[1]!);
}

/** Exchanges two markers by moving their white cells. */
function swapMarkers(svg: string, a: number, b: number): string {
  const paths = markerPaths(svg);
  const dx = MARKER_ORIGINS[b]!.x - MARKER_ORIGINS[a]!.x;
  const dy = MARKER_ORIGINS[b]!.y - MARKER_ORIGINS[a]!.y;
  const [cellsA, cellsB] = [paths[a * 2 + 1]!, paths[b * 2 + 1]!];
  const moved = (d: string, sign: number) =>
    `<path transform="translate(${dx * sign} ${dy * sign})" d="${d}"`;
  return svg
    .replace(`<path d="${cellsA}"`, '<path data-a=""')
    .replace(`<path d="${cellsB}"`, moved(cellsA, 1))
    .replace('<path data-a=""', moved(cellsB, -1));
}
