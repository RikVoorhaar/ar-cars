import { describe, expect, it } from 'vitest';
import { LAYOUT } from '../src/client/town/layout.ts';
import { WASHES } from '../src/client/town/life/wash.ts';
import { Track } from '../src/client/town/life/track.ts';
import { surfaceAt } from '../src/client/town/scenery/ground.ts';

const { railway, rails, crossings } = LAYOUT;
const points = {
  railway,
  sTrain: rails.sTrain.points,
  metro: rails.metro.points,
  lightRail: rails.lightRail.points,
};
const tracks = Object.entries(points).map(([id, p]) => ({ id, track: new Track(p, true, 0.8) }));

describe('train washes', () => {
  it('has one or more on every line', () => {
    expect(new Set(WASHES.map((w) => w.line)).size).toBe(4);
  });

  it.each(WASHES)('has room for the one at $x, $z on the $line', ({ line, x, z }) => {
    for (const { id, track } of tracks) {
      const d = track.distanceTo(x, z);
      if (id === line) expect(d).toBeLessThan(0.5);
      // Its walls stick out by 1, and trains are half as wide.
      else if (line !== 'metro' && id !== 'metro') expect(d).toBeGreaterThan(1.6);
    }
    for (const c of crossings) expect(Math.hypot(c.x - x, c.z - z)).toBeGreaterThan(3.5);
    if (line === 'metro') return;
    for (const [dx, dz] of [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ] as const)
      expect(surfaceAt(x + dx, z + dz)).toBe('grass');
  });
});
