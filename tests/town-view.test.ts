import { describe, expect, it } from 'vitest';
import { View, project, unproject } from '../src/client/town/view.ts';

const bounds = { minX: -28, maxX: 28, minZ: -19, maxZ: 19 };
const screens: [string, number, number][] = [
  ['iPhone portrait', 402, 874],
  ['iPhone landscape', 874, 402],
  ['iPad landscape', 1180, 820],
];
function open(width: number, height: number): View {
  const view = new View(bounds);
  view.resize(width, height);
  return view;
}

describe('view', () => {
  it('projects and back', () => {
    const p = unproject(project(3, 0, -7));
    expect(p.x).toBeCloseTo(3);
    expect(p.z).toBeCloseTo(-7);
  });

  it.each(screens)('starts with cars of a good size: %s', (_, width, height) => {
    expect(open(width, height).scale * 2).toBeGreaterThan(50);
  });

  it('zooms out until the whole city fits on an iPad', () => {
    const [width, height] = [1180, 820];
    const view = open(width, height);
    view.zoom(0.001, 10, 10);
    for (const x of [bounds.minX, bounds.maxX])
      for (const z of [bounds.minZ, bounds.maxZ]) {
        const p = view.toScreen(x, 0, z);
        expect(p.x).toBeGreaterThan(-1);
        expect(p.x).toBeLessThan(width + 1);
        expect(p.y).toBeGreaterThan(-1);
        expect(p.y).toBeLessThan(height + 1);
      }
  });

  it('keeps what is under the fingers in place while zooming', () => {
    const view = open(402, 874);
    const before = view.groundAt(150, 400);
    view.zoom(1.5, 150, 400);
    const after = view.toScreen(before.x, 0, before.z);
    expect(after.x).toBeCloseTo(150);
    expect(after.y).toBeCloseTo(400);
  });

  it('moves along with the finger', () => {
    const view = open(402, 874);
    const before = view.groundAt(200, 400);
    view.pan(30, -20);
    const after = view.toScreen(before.x, 0, before.z);
    expect(after.x).toBeCloseTo(230);
    expect(after.y).toBeCloseTo(380);
  });

  it.each(screens)('never loses the city: %s', (_, width, height) => {
    const view = open(width, height);
    for (const [dx, dy] of [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
      [1, 1],
      [-1, -1],
    ] as const) {
      view.pan(dx * 1e5, dy * 1e5);
      const { x, z } = view.target;
      expect(x).toBeGreaterThan(bounds.minX - 20);
      expect(x).toBeLessThan(bounds.maxX + 20);
      expect(z).toBeGreaterThan(bounds.minZ - 20);
      expect(z).toBeLessThan(bounds.maxZ + 20);
    }
  });

  it('keeps its place when the screen turns', () => {
    const view = open(402, 874);
    view.lookAt({ x: 5, z: 2 });
    view.resize(874, 402);
    expect(view.target.x).toBeCloseTo(5, 0);
    expect(view.target.z).toBeCloseTo(2, 0);
  });
});
