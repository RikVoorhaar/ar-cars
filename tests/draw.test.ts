import { Resvg } from '@resvg/resvg-js';
import { describe, expect, test } from 'vitest';
import { readArt, Sheet, type Art, type Color } from '../src/client/draw/sheet.ts';
import { DRAWING, TEXTURE } from '../src/shared/page.ts';
import { lineArt } from '../src/shared/pageSvg.ts';
import { VEHICLES } from '../src/shared/vehicles/index.ts';

const RED: Color = [255, 0, 0];
const BLUE: Color = [0, 0, 255];
const WHITE: Color = [255, 255, 255];

/** Two square rooms with a wall in between, within a box that leaves a margin of 10. */
function rooms(): Art {
  const [w, h] = [100, 60];
  const rgba = new Uint8Array(w * h * 4);
  for (let y = 10; y < 50; y++)
    for (let x = 10; x < 90; x++) {
      const line = x < 14 || x >= 86 || y < 14 || y >= 46 || (x >= 48 && x < 52);
      rgba.set(line ? [0, 0, 0, 255] : [255, 255, 255, 255], (y * w + x) * 4);
    }
  return readArt(rgba, w, h);
}
const at = (layer: Uint8ClampedArray, x: number, y: number, width = 100) => [
  ...layer.slice((y * width + x) * 4, (y * width + x) * 4 + 4),
];
const dot = { width: 9, height: 9, data: new Uint8ClampedArray(81 * 4) };
for (let i = 0; i < 81; i++) dot.data.set([...BLUE, 255], i * 4);

describe('the paper', () => {
  test('finds the patches, which meet under the lines', () => {
    const { patches, count } = rooms();
    expect(count).toBe(2);
    const row = [...patches.slice(30 * 100, 31 * 100)];
    expect(row.slice(0, 10)).toEqual(Array(10).fill(0));
    expect(row.slice(10, 90).every((v) => v > 0)).toBe(true);
    expect(row.slice(10, 90).filter((v) => v === 1).length).toBe(40);
  });

  test('a pen crosses lines, but never leaves the vehicle', () => {
    const sheet = new Sheet(rooms());
    sheet.stroke({ x: 0, y: 30 }, { x: 99, y: 30 }, 5, RED);
    expect(at(sheet.paint, 30, 30)).toEqual([...RED, 255]);
    expect(at(sheet.paint, 50, 30)).toEqual([...RED, 255]);
    expect(at(sheet.paint, 70, 30)).toEqual([...RED, 255]);
    expect(at(sheet.paint, 5, 30)).toEqual([...WHITE, 255]);
    // The black lines stay on top.
    const flat = sheet.flatten();
    expect(at(flat, 50, 30)).toEqual([0, 0, 0, 255]);
    expect(at(flat, 30, 30)).toEqual([...RED, 255]);
  });

  test('a fill replaces the strokes in its patch only, and leaves stickers', () => {
    const sheet = new Sheet(rooms());
    sheet.stroke({ x: 20, y: 30 }, { x: 80, y: 30 }, 4, RED);
    sheet.stamp(dot, 30, 20);
    expect(sheet.fill(30, 40, WHITE)).toBe(true);
    expect(at(sheet.paint, 30, 30)).toEqual([...WHITE, 255]);
    expect(at(sheet.paint, 70, 30)).toEqual([...RED, 255]);
    expect(at(sheet.flatten(), 30, 20).slice(0, 3)).toEqual([...BLUE]);
    expect(sheet.fill(3, 3, BLUE)).toBe(false);
  });

  test('the eraser takes stickers and paint away', () => {
    const sheet = new Sheet(rooms());
    sheet.fill(30, 30, RED);
    sheet.stamp(dot, 30, 30);
    sheet.stroke({ x: 30, y: 30 }, { x: 30, y: 30 }, 10, null);
    expect(at(sheet.flatten(), 30, 30)).toEqual([...WHITE, 255]);
    expect(at(sheet.flatten(), 30, 44).slice(0, 3)).toEqual([...RED]);
  });

  test('undo goes back step by step', () => {
    const sheet = new Sheet(rooms());
    const states = [sheet.flatten()];
    const actions = [
      () => sheet.stroke({ x: 20, y: 20 }, { x: 40, y: 40 }, 3, RED),
      () => sheet.fill(70, 30, BLUE),
      () => sheet.stamp(dot, 70, 30),
      () => sheet.stroke({ x: 60, y: 30 }, { x: 80, y: 30 }, 6, null),
    ];
    for (const act of actions) {
      act();
      sheet.commit();
      states.push(sheet.flatten());
    }
    expect(sheet.blank).toBe(false);
    for (let i = actions.length - 1; i >= 0; i--) {
      expect(sheet.canUndo).toBe(true);
      sheet.undo();
      expect(sheet.flatten()).toEqual(states[i]);
    }
    expect(sheet.canUndo).toBe(false);
    expect(sheet.blank).toBe(true);
  });

  test('a pinch takes back the stroke it began with', () => {
    const sheet = new Sheet(rooms());
    sheet.stroke({ x: 20, y: 20 }, { x: 40, y: 40 }, 3, RED);
    sheet.cancel();
    sheet.commit();
    expect(sheet.canUndo).toBe(false);
    expect(sheet.blank).toBe(true);
  });

  test('a saved drawing opens again with its stickers loose', () => {
    const first = new Sheet(rooms());
    first.fill(30, 30, RED);
    first.stamp(dot, 48, 30); // over the wall
    first.commit();
    const second = new Sheet(rooms());
    second.load(first.flatten());
    expect(second.flatten()).toEqual(first.flatten());
    second.fill(30, 30, WHITE);
    expect(at(second.flatten(), 46, 30).slice(0, 3)).toEqual([...BLUE]);
    expect(at(second.flatten(), 30, 30)).toEqual([...WHITE, 255]);
    expect(second.canUndo).toBe(false);
  });

  test('keeps many steps, but not without end', () => {
    const sheet = new Sheet(rooms());
    for (let i = 0; i < 200; i++) {
      sheet.stroke({ x: 20, y: 20 }, { x: 30, y: 30 }, 3, i % 2 ? RED : BLUE);
      sheet.commit();
    }
    let steps = 0;
    for (; sheet.canUndo; steps++) sheet.undo();
    expect(steps).toBeGreaterThanOrEqual(40);
    expect(steps).toBeLessThan(100);
  });
});

describe('every vehicle', () => {
  test.each(VEHICLES.map((v) => [v.id, v] as const))('%s has patches to fill', (_, def) => {
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${TEXTURE.width}" height="${TEXTURE.height}" ` +
      `viewBox="0 0 ${DRAWING.width} ${DRAWING.height}" preserveAspectRatio="none" ` +
      'stroke-linejoin="round" stroke-linecap="round">' +
      lineArt(def)
        .map(
          ({ d, fill, stroke }) =>
            `<path d="${d}" fill="${fill ?? 'none'}"${stroke ? ` stroke="black" stroke-width="${stroke}"` : ''}/>`,
        )
        .join('') +
      '</svg>';
    const art = readArt(new Resvg(svg).render().pixels, TEXTURE.width, TEXTURE.height);
    expect(art.count).toBeGreaterThan(5);
    expect(art.count).toBeLessThan(160);
    const sizes = new Array<number>(art.count + 1).fill(0);
    for (const id of art.patches) sizes[id]!++;
    // One big part is the body; the paper around it belongs to no patch.
    expect(Math.max(...sizes.slice(1))).toBeGreaterThan(9000);
    expect(art.patches[0]).toBe(0);
  });
});
