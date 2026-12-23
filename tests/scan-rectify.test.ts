import { describe, expect, it } from 'vitest';
import { deltaE } from './scan-helpers/image.ts';
import { colorAt, paperErrors, patchErrors, quantile } from './scan-helpers/measure.ts';
import { PATCHES, renderPage } from './scan-helpers/page.ts';
import { photograph, realistic } from './scan-helpers/scene.ts';
import type { SceneOptions } from './scan-helpers/scene.ts';
import { detectPage } from '../src/client/scan/detect.ts';
import { enliven, rectify } from '../src/client/scan/rectify.ts';
import { DRAWING, TEXTURE } from '../src/shared/page.ts';
import { vehicleById } from '../src/shared/vehicles/index.ts';

const SIZE = { width: 1440, height: 1080 };
const car = vehicleById('car')!;

function flatten(seed: number, overrides: Partial<SceneOptions>, scribbles = 0): ImageData {
  const page = renderPage(car, { seed, patches: true, scribbles });
  const { image } = photograph(page, { ...realistic(seed, SIZE), ...overrides });
  const detection = detectPage(image);
  expect(detection, `seed ${seed}`).not.toBeNull();
  return rectify(image, detection!);
}

/** Color errors over several scenes. */
function measure(overrides: Partial<SceneOptions>) {
  const colors: number[] = [];
  const paper: number[] = [];
  for (const seed of [2, 4, 6, 8, 10]) {
    const flat = flatten(seed, { exposure: 0.7, ...overrides });
    colors.push(...patchErrors(flat));
    paper.push(...paperErrors(flat));
  }
  return { colors, paper };
}

describe('rectify', () => {
  it('has the size of the texture and opaque pixels', () => {
    const flat = flatten(2, {});
    expect([flat.width, flat.height]).toEqual([TEXTURE.width, TEXTURE.height]);
    expect(flat.data[3]).toBe(255);
  });

  it.each<[string, Partial<SceneOptions>]>([
    ['neutral, even light', { light: [1, 1, 1], gradient: 1, shadow: 1 }],
    ['warm lamp light', { light: [1, 0.72, 0.42], shadow: 1 }],
    ['a strong gradient', { gradient: 0.3, shadow: 1 }],
    ['a soft shadow', { shadow: 0.5, shadowSoftness: 0.3 }],
    ['a hard shadow edge', { shadow: 0.5, shadowSoftness: 0.01 }],
  ])(
    'restores colors and white paper under %s',
    (_, overrides) => {
      const { colors, paper } = measure(overrides);
      expect(quantile(colors, 0.5)).toBeLessThan(5);
      expect(quantile(colors, 0.9)).toBeLessThan(10);
      expect(quantile(paper, 0.9)).toBeLessThan(3);
    },
    60_000,
  );

  it('does not bleach a drawing that is colored in completely', () => {
    const rgb = PATCHES[8]!.rgb;
    const fill = `<rect x="${DRAWING.x}" y="${DRAWING.y}" width="${DRAWING.width}" height="${DRAWING.height}"
      fill="rgb(${rgb.join(' ')})"/>`;
    const page = renderPage(car, { seed: 1 });
    const colored = renderPage(car, { seed: 1, overlay: fill });
    expect(colored.data).not.toEqual(page.data);
    const { image } = photograph(colored, {
      ...realistic(4, SIZE),
      exposure: 0.7,
      shadow: 0.6,
      shadowSoftness: 0.1,
    });
    const flat = rectify(image, detectPage(image)!);
    const errors = PATCHES.map((p) => deltaE(colorAt(flat, p), enliven(rgb)));
    expect(quantile(errors, 0.5)).toBeLessThan(8);
    expect(Math.max(...errors)).toBeLessThan(20);
  });
});
