import { describe, expect, it } from 'vitest';
import { Butterflies } from '../src/client/town/butterflies.ts';
import { createRandom } from '../src/client/town/random.ts';

const perches = Array.from({ length: 80 }, (_, i) => ({ x: (i % 10) * 7, y: 1, z: i - (i % 10) }));

describe('butterflies', () => {
  it('hides them apart, and somewhere else after each find', () => {
    const found: number[] = [];
    const all = new Butterflies(perches, (_, color) => found.push(color), createRandom(3));
    expect(all.targets.length).toBeGreaterThan(5);
    for (let round = 0; round < 200; round++) {
      const target = all.targets[round % all.targets.length]!;
      const before = target.position.clone();
      target.tap();
      target.tap(); // hammering counts only once
      expect(found.length).toBe(round + 1);
      for (let t = 0; t < 5; t += 0.1) all.update(0.1);
      expect(target.position.distanceTo(before)).toBeGreaterThan(5);
      expect(target.radius).toBeGreaterThan(0);
      const spots = new Set(all.targets.map((b) => b.position.toArray().join()));
      expect(spots.size).toBe(all.targets.length);
    }
  });

  it('hints at one that is still hiding', () => {
    const all = new Butterflies(perches, () => {}, createRandom(5));
    const first = all.nearest(0, 0)!.clone();
    all.targets.find((b) => b.position.equals(first))!.tap();
    all.update(0.1);
    expect(all.nearest(0, 0)!.equals(first)).toBe(false);
  });

  it('manages without perches', () => {
    const all = new Butterflies([], () => {});
    all.update(0.1);
    expect(all.nearest(0, 0)).toBeNull();
  });
});
