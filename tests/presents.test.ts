import { describe, expect, it, vi } from 'vitest';
import type { Season } from '../src/shared/climate.ts';
import { Effects } from '../src/client/town/effects.ts';
import { LAYOUT } from '../src/client/town/layout.ts';
import { createLife } from '../src/client/town/life/createLife.ts';
import * as sounds from '../src/client/town/life/seasonSounds.ts';
import { MOST_SNOWMEN, SNOWMAN_PIECES } from '../src/client/town/life/snowmen.ts';
import { Mood } from '../src/client/town/mood.ts';
import { createNetwork } from '../src/client/town/network.ts';
import { createScenery, isPaved } from '../src/client/town/scenery.ts';

vi.mock('../src/client/town/life/seasonSounds.ts', { spy: true });

const crossings = { setCrossingClosed() {}, isCrossingOccupied: () => false };
const { wild } = createScenery(createNetwork());
const start = (season: Season = 'winter') => {
  const mood = new Mood();
  mood.jump(season, 0);
  const effects = new Effects();
  const life = createLife(LAYOUT, effects, crossings, mood, wild);
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += 0.05) life.update(0.05);
  };
  run(0.05);
  /** What came up out of the ground: everything else was there from the start. */
  const deep = life.targets.filter(({ position }) => position.y < -50);
  const out = () => deep.filter(({ position, off }) => !off && position.y > -1);
  return { mood, effects, life, run, out };
};

describe('presents', () => {
  it.each([
    ['Santa', 'playSleigh', 'sleigh', 3],
    ['Sinterklaas', 'playTrot', 'amerigo', 2],
    ['Ded Moroz', 'playHoho', 'frost', 2],
    ['Snegurochka', 'playGiggle', 'snegurochka', 1],
  ] as const)('come from %s, and open with confetti', (_, name, key, count) => {
    const { life, run, out, effects } = start();
    const heard = vi.mocked(sounds[name] as (key: string) => void);
    expect(out()).toHaveLength(0);
    const giver = life.targets.find((target) => {
      if (target.off || target.position.y < -1) return false;
      heard.mockClear();
      // Everything else that reacts is not what this is about.
      if (Math.abs(target.position.x) > 60) return false;
      target.tap();
      return heard.mock.calls.some(([k]) => k === key);
    })!;
    expect(giver).toBeDefined();
    run(75);
    // Nobody opened those, so they are gone again.
    expect(out()).toHaveLength(0);

    giver.tap();
    run(2.5);
    const presents = out();
    expect(presents).toHaveLength(count);
    for (const { position: p } of presents) expect(p.y).toBeLessThan(1);
    const confetti = vi.spyOn(effects, 'confetti');
    const cheer = vi.mocked(sounds.playCheer);
    cheer.mockClear();
    for (const present of presents) {
      present.tap();
      present.tap();
    }
    expect(confetti).toHaveBeenCalledTimes(count);
    expect(cheer).toHaveBeenCalledTimes(count);
    run(1.5);
    expect(out()).toHaveLength(0);
    // However often he is tapped, they never run out.
    for (let i = 0; i < 20; i++) giver.tap();
    run(2.5);
    expect(out().length).toBeGreaterThan(3);
    life.dispose();
  });

  it('open to five sounds in turn', () => {
    const { life, run, out } = start();
    const cheer = vi.mocked(sounds.playCheer);
    cheer.mockClear();
    const sleigh = vi.mocked(sounds.playSleigh);
    const santa = life.targets.find((t) => {
      if (t.off || t.position.y < 7) return false;
      sleigh.mockClear();
      t.tap();
      return sleigh.mock.calls.length > 0;
    })!;
    santa.tap();
    run(2.5);
    for (const present of out()) present.tap();
    const heard = cheer.mock.calls.map(([i]) => i);
    expect(heard.length).toBeGreaterThan(4);
    expect(new Set(heard.slice(0, 5)).size).toBe(5);
    expect(sounds.CHEERS).toBe(5);
    life.dispose();
  });
});

describe('snowmen', () => {
  // Somewhere with room for a snowman.
  const free = wild
    .autumn!.map(({ x, z }) => wild.clearing!(x, z, 0.45, 0.5))
    .filter((at) => at !== null);

  it('grow by a piece for every tap, and dance when they are finished', () => {
    const { life, run, out } = start();
    const at = free.find(({ x, z }) => life.snow(x, z, true))!;
    const stack = vi.mocked(sounds.playStack);
    stack.mockClear();
    // Taps beside it count as well, also on the street.
    for (let i = 2; i < SNOWMAN_PIECES; i++)
      expect(life.snow(at.x + 1, at.z - 1, false)).toBe(true);
    run(0.1);
    const [low] = out();
    low!.tap();
    expect(stack.mock.calls.map(([i]) => i)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    // It is finished: the street is just a street again.
    expect(life.snow(at.x + 1, at.z - 1, false)).toBe(false);
    const soft = vi.mocked(sounds.playSoft);
    soft.mockClear();
    low!.tap();
    expect(soft).toHaveBeenCalledOnce();
    run(3);
    life.dispose();
  });

  it('stand on free ground, and are never too many', () => {
    const { life, run, out } = start();
    let built = 0;
    for (const { x, z } of free) {
      if (!life.snow(x, z, true)) continue;
      built++;
      for (let i = 1; i < SNOWMAN_PIECES; i++) life.snow(x, z, true);
    }
    run(0.1);
    expect(built).toBeGreaterThan(50);
    expect(out()).toHaveLength(MOST_SNOWMEN * 2);
    for (const { position: p } of out()) expect(isPaved(p.x, p.z)).toBe(false);
    life.dispose();
  });

  it('are only there in winter', () => {
    const { life, run, out, mood } = start();
    const at = free.find(({ x, z }) => life.snow(x, z, true))!;
    run(0.1);
    expect(out().length).toBeGreaterThan(0);
    mood.share.winter = 0.05;
    run(0.1);
    mood.jump('spring', 0);
    expect(life.snow(at.x, at.z, true)).toBe(false);
    mood.jump('winter', 0);
    run(0.1);
    expect(out()).toHaveLength(0);
    life.dispose();
  });
});
