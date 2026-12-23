import { describe, expect, it } from 'vitest';
import { Critters } from '../src/client/town/critters.ts';
import { CRITTERS } from '../src/client/town/critterLooks.ts';
import { Mood } from '../src/client/town/mood.ts';
import { createRandom } from '../src/client/town/random.ts';

const perches = Array.from({ length: 80 }, (_, i) => ({ x: (i % 10) * 7, y: 1, z: i - (i % 10) }));

describe('animals to look for', () => {
  it('hides them apart, and somewhere else after each find', () => {
    const found: number[] = [];
    const all = new Critters(perches, (_, kind) => found.push(kind), new Mood(), createRandom(3));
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
    const all = new Critters(perches, () => {}, new Mood(), createRandom(5));
    const first = all.nearest(0, 0)!.clone();
    all.targets.find((b) => b.position.equals(first))!.tap();
    all.update(0.1);
    expect(all.nearest(0, 0)!.equals(first)).toBe(false);
  });

  it('manages without perches', () => {
    const all = new Critters([], () => {});
    all.update(0.1);
    expect(all.nearest(0, 0)).toBeNull();
  });

  it('come in another family each season, with many looks', () => {
    const mood = new Mood();
    const found: number[] = [];
    const all = new Critters(perches, (_, kind) => found.push(kind), mood, createRandom(9));
    const seen = new Set<number>();
    for (const [season, family] of [
      ['summer', 'butterfly'],
      ['autumn', 'beetle'],
      ['winter', 'bird'],
      ['spring', 'frog'],
    ] as const) {
      mood.jump(season, 0);
      for (let t = 0; t < 20; t += 0.1) all.update(0.1);
      found.length = 0;
      for (let round = 0; round < 90; round++) {
        all.targets[round % all.targets.length]!.tap();
        for (let t = 0; t < 5; t += 0.1) all.update(0.1);
      }
      expect(found.length).toBe(90);
      expect(new Set(found.map((kind) => CRITTERS[kind]!.family))).toEqual(new Set([family]));
      for (const kind of found) seen.add(kind);
    }
    expect(seen.size).toBe(CRITTERS.length);
  });
});
