import { Mesh } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { SEASONS } from '../src/shared/climate.ts';
import { Effects } from '../src/client/town/effects.ts';
import { LAYOUT } from '../src/client/town/layout.ts';
import { createLife } from '../src/client/town/life/createLife.ts';
import { MUSHROOMS, SPRING_FLOWERS, SUMMER_FLOWERS } from '../src/client/town/life/meadow.ts';
import * as sounds from '../src/client/town/life/seasonSounds.ts';
import { lengthOf, moveAt, MOVES } from '../src/client/town/life/skaters.ts';
import { Mood } from '../src/client/town/mood.ts';
import { createNetwork } from '../src/client/town/network.ts';
import { createScenery, isPaved } from '../src/client/town/scenery.ts';

vi.mock('../src/client/town/life/seasonSounds.ts', { spy: true });

const crossings = { setCrossingClosed() {}, isCrossingOccupied: () => false };
const { wild } = createScenery(createNetwork());
const count = (plants: readonly { count: number }[]) => plants.reduce((n, p) => n + p.count, 0);

describe('flowers and mushrooms', () => {
  it('have much more room than they need, in the grass', () => {
    for (const [spots, plants] of [
      [wild.spring!, SPRING_FLOWERS],
      [wild.summer!, SUMMER_FLOWERS],
      [wild.autumn!, MUSHROOMS],
    ] as const) {
      expect(spots.length).toBeGreaterThan(count(plants) * 1.5);
      for (const { x, z } of spots) expect(isPaved(x, z), `${x}, ${z}`).toBe(false);
      expect(plants.length).toBeGreaterThan(7);
    }
  });

  it.each([
    ['spring', SPRING_FLOWERS, 'playBloom'],
    ['summer', SUMMER_FLOWERS, 'playBuzz'],
    ['autumn', MUSHROOMS, 'playBoing'],
  ] as const)('sound in %s, and pop up in other places', (season, plants, sound) => {
    const mood = new Mood();
    mood.jump(season, 0);
    const effects = new Effects();
    const spots = wild[season]!;
    const life = createLife(LAYOUT, effects, crossings, mood, wild);
    life.update(0.05);
    const at = () =>
      life.targets.filter(
        ({ position: p, off }) =>
          !off && spots.some((s) => Math.hypot(s.x - p.x, s.z - p.z) < 0.001),
      );
    const targets = at();
    expect(targets.length).toBeGreaterThanOrEqual(count(plants));
    const play = vi.mocked(sounds[sound]);
    play.mockClear();
    const before = targets.map(({ position }) => position.clone());
    for (const target of targets) target.tap();
    expect(play).toHaveBeenCalledTimes(count(plants));
    for (let t = 0; t < 20; t += 0.05) life.update(0.05);
    const moved = targets.filter((t, i) => t.position.distanceTo(before[i]!) > 0.5);
    expect(moved.length).toBeGreaterThan(count(plants) * 0.9);
    expect(at().length).toBeGreaterThanOrEqual(count(plants));
    const places = new Set(at().map(({ position: p }) => `${p.x} ${p.z}`));
    expect(places.size).toBeGreaterThanOrEqual(count(plants));
    life.dispose();
    effects.dispose();
  });

  it('stay within the budget of a phone', () => {
    const effects = new Effects();
    for (const season of SEASONS) {
      const mood = new Mood();
      mood.jump(season, 0);
      const life = createLife(LAYOUT, effects, crossings, mood, wild);
      life.update(0.05);
      let triangles = 0;
      life.object.traverse((o) => {
        if (!(o instanceof Mesh) || !o.parent!.visible || o.frustumCulled) return;
        const { index, drawRange } = o.geometry;
        triangles += Math.min(index!.count, drawRange.count) / 3;
      });
      expect(triangles, season).toBeLessThan(250_000);
      life.dispose();
    }
    effects.dispose();
  });
});

describe('figure skating', () => {
  it('has a triple axel of three and a half turns that starts forwards', () => {
    const axel = MOVES.find((m) => m.name === 'triple axel')!;
    expect(axel).toMatchObject({ turns: 3.5, forwards: true, kind: 'jump' });
    expect(new Set(MOVES.map((m) => m.name)).size).toBeGreaterThan(6);
  });

  it.each(MOVES)('$name goes up and comes down without jerks', (move) => {
    const step = 1 / 120;
    let last = moveAt(move, 0);
    let top = 0;
    for (let t = step; t <= lengthOf(move); t += step) {
      const now = moveAt(move, t);
      expect(Math.abs(now.turn - last.turn)).toBeLessThan(0.3);
      expect(Math.abs(now.height - last.height)).toBeLessThan(0.05);
      top = Math.max(top, now.height);
      // Skaters land backwards, except after half a turn that started so.
      if (now.phase === 2 && last.phase === 1 && move.kind === 'jump' && move.pose !== 'split')
        expect(Math.cos(now.turn)).toBeCloseTo(-1, 1);
      last = now;
    }
    expect(top).toBeCloseTo(move.height, 1);
    expect(Math.cos(last.turn)).toBeCloseTo(1, 1);
    expect(last.height).toBe(0);
  });
});
