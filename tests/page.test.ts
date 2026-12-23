import { Resvg } from '@resvg/resvg-js';
import aruco from 'js-aruco2';
import { describe, expect, it } from 'vitest';
import {
  DRAWING,
  MARKER_DICTIONARY,
  PAGE,
  markerCorners,
  markerId,
  type Point,
} from '../src/shared/page.ts';
import { pageSvg, translatePath } from '../src/shared/pageSvg.ts';
import { VEHICLES } from '../src/shared/vehicles/index.ts';

const WIDTH = 1485; // 5 pixels per mm

describe.each(VEHICLES.map((def) => [def.id, def] as const))('page for %s', (_, def) => {
  const svg = pageSvg(def);
  const image = new Resvg(svg, { fitTo: { mode: 'width', value: WIDTH } }).render();
  const { width, height, pixels } = image;
  const scale = width / PAGE.width;

  it('has all four markers where page.ts says', () => {
    // Strict matching: with the default tolerance the wheel art can pass for a marker.
    const detector = new aruco.AR.Detector({
      dictionaryName: MARKER_DICTIONARY,
      maxHammingDistance: 4,
    }) as unknown as {
      detect(image: {
        width: number;
        height: number;
        data: Uint8Array;
      }): { id: number; corners: Point[] }[];
    };
    const markers = detector.detect({ width, height, data: pixels });
    expect(markers.map((m) => m.id).sort((a, b) => a - b)).toEqual(
      [0, 1, 2, 3].map((corner) => markerId(def.pageIndex, corner)),
    );
    for (const marker of markers) {
      const expected = markerCorners(marker.id - markerId(def.pageIndex, 0));
      marker.corners.forEach((c, i) => {
        expect(Math.abs(c.x / scale - expected[i]!.x)).toBeLessThan(0.6);
        expect(Math.abs(c.y / scale - expected[i]!.y)).toBeLessThan(0.6);
      });
    }
  });

  it('keeps the art inside the drawing area and leaves a white border around it', () => {
    let outside = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const mm = { x: x / scale, y: y / scale };
        const near = mm.x > 40 && mm.x < PAGE.width - 40 && mm.y < PAGE.height - 20;
        const inside =
          mm.x >= DRAWING.x &&
          mm.x <= DRAWING.x + DRAWING.width &&
          mm.y >= DRAWING.y &&
          mm.y <= DRAWING.y + DRAWING.height;
        if (near && !inside && pixels[(y * width + x) * 4]! < 250) outside++;
      }
    }
    expect(outside).toBe(0);
  });

  it('is black and white', () => {
    const colors = new Set([...svg.matchAll(/(?:fill|stroke)="([^"]+)"/g)].map((m) => m[1]));
    expect([...colors].sort()).toEqual(['black', 'none', 'white']);
  });
});

it('gives every marker on every page its own ID', () => {
  const ids = VEHICLES.flatMap((def) => [0, 1, 2, 3].map((c) => markerId(def.pageIndex, c)));
  expect(new Set(ids).size).toBe(VEHICLES.length * 4);
});

it('translates every kind of path command', () => {
  expect(translatePath('M1 2 L3 4 H5 V6 A7 7 0 1 0 8 9 Z', 10, 20)).toBe(
    'M11 22L13 24H15V26A7 7 0 1 0 18 29Z',
  );
  expect(translatePath('m1 2 l3 4 h5', 10, 20)).toBe('m11 22l3 4h5');
});
