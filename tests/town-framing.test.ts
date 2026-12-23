import { describe, expect, it } from 'vitest';
import { BUTTON, frameTown, project, type Viewport } from '../src/client/town/framing.ts';
import { createNetwork } from '../src/client/town/network.ts';

const none = { top: 0, right: 0, bottom: 0, left: 0 };
const screens: [string, Viewport][] = [
  ['iPhone portrait', { width: 402, height: 874, inset: { ...none, top: 59, bottom: 34 } }],
  [
    'iPhone landscape',
    { width: 874, height: 402, inset: { top: 0, right: 59, bottom: 21, left: 59 } },
  ],
  ['iPad landscape', { width: 1180, height: 820, inset: { ...none, bottom: 20 } }],
  ['iPad portrait', { width: 820, height: 1180, inset: { ...none, bottom: 20 } }],
  ['square', { width: 600, height: 600, inset: none }],
];

describe('framing', () => {
  it.each(screens)('shows every road, clear of the scan button: %s', (_, view) => {
    const f = frameTown(view);
    const button = { x: view.width / 2, y: view.height - view.inset.bottom - BUTTON.fromBottom };
    for (const lane of createNetwork().lanes) {
      if (lane.kind === 'entrance') continue;
      for (const p of lane.path.points) {
        const q = project({ x: p.x, y: 0, z: p.z }, f.azimuth, f.elevation);
        const x = f.originX + q.x * f.scale;
        const y = f.originY + q.y * f.scale;
        expect(x).toBeGreaterThan(view.inset.left);
        expect(x).toBeLessThan(view.width - view.inset.right);
        expect(y).toBeGreaterThan(view.inset.top);
        expect(y).toBeLessThan(view.height);
        expect(Math.hypot(x - button.x, y - button.y)).toBeGreaterThan(BUTTON.radius);
      }
    }
    // A car of length 2 stays big enough to recognise.
    expect(f.scale * 2).toBeGreaterThan(30);
  });
});
