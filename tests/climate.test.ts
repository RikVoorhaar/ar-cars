import { describe, expect, test } from 'vitest';
import {
  changeClimate,
  climateAt,
  darkness,
  DAY_MS,
  firstClimate,
  timeOf,
  weatherAt,
  type Season,
} from '../src/shared/climate.ts';

const NOW = 1_700_000_000_000;
const first = firstClimate(NOW);
/** Which seasons and times of day come by, looking every half minute. */
function follow(state = first, days = 4) {
  const seen: string[] = [];
  for (let t = 0; t < days * DAY_MS; t += 30_000) {
    const { season, phase } = climateAt(state, NOW + t);
    const now = `${season} ${timeOf(phase)}`;
    if (seen.at(-1) !== now) seen.push(now);
  }
  return seen;
}

describe('the clock', () => {
  test('starts on a summer day, and a year has four days', () => {
    expect(follow().slice(0, 9)).toEqual([
      'summer day',
      'summer night',
      // Dawn: the season changes while it is still dark.
      'autumn night',
      'autumn day',
      'autumn night',
      'winter night',
      'winter day',
      'winter night',
      'spring night',
    ]);
  });

  test('two thirds of a day are light', () => {
    let light = 0;
    for (let i = 0; i < 1000; i++) if (timeOf(i / 1000) === 'day') light++;
    expect(light / 1000).toBeGreaterThan(0.6);
    expect(light / 1000).toBeLessThan(0.7);
    expect(darkness(0)).toBeCloseTo(1);
    expect(darkness(0.9999)).toBeCloseTo(1);
    expect(darkness(0.3)).toBe(0);
  });

  test('each switch works without the other', () => {
    const still = changeClimate(first, { autoDay: false }, NOW);
    expect(new Set(follow(still))).toEqual(
      new Set(['summer day', 'autumn day', 'winter day', 'spring day']),
    );
    const summer = changeClimate(first, { autoSeason: false }, NOW);
    expect(new Set(follow(summer))).toEqual(new Set(['summer day', 'summer night']));
    const frozen = changeClimate(still, { autoSeason: false }, NOW);
    expect(follow(frozen, 40)).toEqual(['summer day']);
  });

  test('looking at it in between makes no difference', () => {
    let state = first;
    for (let t = 0; t < 9 * DAY_MS; t += 7 * 60_000) state = climateAt(state, NOW + t);
    const direct = climateAt(first, state.at);
    expect(state.season).toBe(direct.season);
    expect(state.phase).toBeCloseTo(direct.phase, 6);
  });

  test('a choice jumps there and the clock goes on', () => {
    const night = changeClimate(first, { time: 'night' }, NOW);
    expect(follow(night).slice(0, 3)).toEqual(['summer night', 'autumn night', 'autumn day']);
    const winter = changeClimate(first, { season: 'winter' }, NOW);
    expect(follow(winter)[0]).toBe('winter day');
    expect(follow(winter)).toContain('spring day');
    // Choosing what is there already changes nothing.
    const later = climateAt(first, NOW + 60_000);
    expect(changeClimate(first, { time: 'day', season: 'summer' }, NOW + 60_000)).toEqual(later);
  });

  test('a season chosen while the day stands still lasts a whole while', () => {
    const still = changeClimate(first, { autoDay: false, season: 'autumn' }, NOW + DAY_MS / 2);
    expect(climateAt(still, NOW + DAY_MS * 1.45).season).toBe('autumn');
    expect(climateAt(still, NOW + DAY_MS * 1.55).season).toBe('winter');
  });
});

describe('weather', () => {
  const over = (season: Season) =>
    Array.from({ length: 4000 }, (_, i) => weatherAt(season, NOW + i * 20_000));
  test('fits the season', () => {
    for (const w of over('winter')) expect([w.rain, w.wind]).toEqual([0, 0]);
    for (const s of ['spring', 'summer', 'autumn'] as const)
      for (const w of over(s)) expect(w.snow).toBe(0);
    expect(over('winter').filter((w) => w.snow > 0.5).length).toBeGreaterThan(1500);
    expect(over('autumn').filter((w) => w.wind > 0.5).length).toBeGreaterThan(1500);
    expect(over('spring').filter((w) => w.rain > 0.5).length).toBeGreaterThan(800);
    expect(over('spring').some((w) => w.rainbow > 0.9 && w.rain === 0)).toBe(true);
  });
  test('comes and goes slowly', () => {
    for (let t = 0; t < 60 * 60_000; t += 1000) {
      const [a, b] = [weatherAt('spring', NOW + t), weatherAt('spring', NOW + t + 1000)];
      expect(Math.abs(a.rain - b.rain)).toBeLessThan(0.1);
    }
  });
});
