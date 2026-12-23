/**
 * Time of day, season and weather. The server keeps one small state; everything else follows from
 * that and the time, so all devices agree without talking about it.
 */
export const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const;
export type Season = (typeof SEASONS)[number];

/** A day in the town, in real time. The season changes as often. */
export const DAY_MS = 25 * 60_000;
/** Parts of a day, which starts at dawn. */
const DAWN = 0.05;
const DUSK = 0.62;
const NIGHT = 0.68;
/** Where the clock goes for each choice: early, so that there is much of it left. */
const PICKS = { day: 0.1, night: 0.7 } as const;

export interface ClimateState {
  /** The moment that the rest is about, in milliseconds on the server's clock. */
  at: number;
  /** Part of the day that has passed, from 0 to 1. */
  phase: number;
  season: Season;
  /** Part of the season that has passed; only matters while the time of day stands still. */
  age: number;
  autoDay: boolean;
  autoSeason: boolean;
}
export interface ClimateChange {
  time?: 'day' | 'night';
  season?: Season;
  autoDay?: boolean;
  autoSeason?: boolean;
}

export const firstClimate = (now: number): ClimateState => ({
  at: now,
  phase: PICKS.day,
  season: 'summer',
  age: PICKS.day,
  autoDay: true,
  autoSeason: true,
});

/** The same situation, told from a later moment. */
export function climateAt(state: ClimateState, now: number): ClimateState {
  const days = Math.max(0, now - state.at) / DAY_MS;
  const { autoDay, autoSeason } = state;
  const phase = state.phase + (autoDay ? days : 0);
  // With both running, a season lasts from one dawn to the next.
  const age = autoDay && autoSeason ? phase : state.age + days;
  const passed = autoSeason ? Math.floor(age) : 0;
  const index = (SEASONS.indexOf(state.season) + passed) % SEASONS.length;
  return { ...state, at: now, phase: phase % 1, age: age % 1, season: SEASONS[index]! };
}

export function changeClimate(
  state: ClimateState,
  change: ClimateChange,
  now: number,
): ClimateState {
  const next = { ...climateAt(state, now) };
  if (change.autoDay !== undefined) next.autoDay = change.autoDay;
  if (change.autoSeason !== undefined) next.autoSeason = change.autoSeason;
  if (change.time && change.time !== timeOf(next.phase)) next.phase = PICKS[change.time];
  if (change.season && change.season !== next.season) {
    next.season = change.season;
    next.age = 0;
  }
  return next;
}

const smooth = (from: number, to: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** From 0 by day to 1 at night. */
export const darkness = (phase: number): number =>
  phase < DUSK ? 1 - smooth(0, DAWN, phase) : smooth(DUSK, NIGHT, phase);

export const timeOf = (phase: number): 'day' | 'night' => (darkness(phase) > 0.5 ? 'night' : 'day');

export interface Weather {
  /** All from 0 to 1. */
  rain: number;
  snow: number;
  wind: number;
  /** The sun comes out right after the rain. */
  rainbow: number;
}

/** How long a spell of weather lasts, and how long it takes to come and go. */
const SPELL_MS = 3 * 60_000;
const EASE = 0.12;
const CHANCE: Record<Season, { rain: number; snow: number; wind: number }> = {
  spring: { rain: 0.35, snow: 0, wind: 0.4 },
  summer: { rain: 0.06, snow: 0, wind: 0 },
  autumn: { rain: 0.35, snow: 0, wind: 0.65 },
  winter: { rain: 0, snow: 0.6, wind: 0 },
};

/** A number from 0 to 1 that looks random, the same on all devices. */
function chance(spell: number, salt: number): number {
  let h = Math.imul(spell ^ (salt * 0x9e3779b1), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
}

export function weatherAt(season: Season, now: number): Weather {
  const spell = Math.floor(now / SPELL_MS);
  const t = (now / SPELL_MS) % 1;
  const swell = smooth(0, EASE, t) * (1 - smooth(1 - EASE, 1, t));
  const odds = CHANCE[season];
  const rains = (n: number) => chance(n, 1) < odds.rain;
  return {
    rain: rains(spell) ? swell : 0,
    snow: chance(spell, 2) < odds.snow ? swell : 0,
    wind: chance(spell, 3) < odds.wind ? swell : 0,
    rainbow:
      !rains(spell) && rains(spell - 1) ? smooth(0, 0.05, t) * (1 - smooth(0.3, 0.45, t)) : 0,
  };
}
