import {
  climateAt,
  darkness,
  SEASONS,
  weatherAt,
  type ClimateState,
  type Season,
  type Weather,
} from '../../shared/climate.ts';
import { createTintUniforms, updateTint } from './tint.ts';

/** How long a change takes, also one that was picked by hand, in seconds. */
const FADE = 3;
const CALM: Weather = { rain: 0, snow: 0, wind: 0, rainbow: 0 };

/**
 * What the town looks like at this moment. Everything in it fades slowly from one state to the
 * next. Until the server has told what time it is, it is a sunny summer day that never ends.
 */
export class Mood {
  /** From 0 by day to 1 at night. */
  dark = 0;
  /** The season that is coming or that is here. */
  season: Season = 'summer';
  /** How much of each season there is; together 1. */
  readonly share: Record<Season, number> = { spring: 0, summer: 1, autumn: 0, winter: 0 };
  /** Part of the season that has passed, for what grows. */
  age = 0.3;
  readonly weather: Weather = { ...CALM };
  readonly uniforms = createTintUniforms();
  private state: ClimateState | null = null;
  private offset = 0;
  private fresh = true;

  constructor() {
    updateTint(this.uniforms, this);
  }

  /** `offset` is how far the server's clock is ahead of the one here, in milliseconds. */
  set(state: ClimateState, offset: number): void {
    this.state = state;
    this.offset = offset;
  }

  /** At once, for tests and pictures. */
  jump(season: Season, dark: number, weather: Partial<Weather> = {}, age = 0.4): void {
    this.state = null;
    this.season = season;
    this.dark = dark;
    this.age = age;
    for (const s of SEASONS) this.share[s] = s === season ? 1 : 0;
    Object.assign(this.weather, CALM, weather);
    updateTint(this.uniforms, this);
  }

  update(dt: number): void {
    if (!this.state) return;
    const now = Date.now() + this.offset;
    const { season, phase, age } = climateAt(this.state, now);
    const weather = weatherAt(season, now);
    // What was there when the app was opened needs no fading in.
    const step = this.fresh ? 1 : dt / FADE;
    this.fresh = false;
    this.season = season;
    this.age = age;
    const towards = (from: number, to: number) =>
      from < to ? Math.min(to, from + step) : Math.max(to, from - step);
    this.dark = towards(this.dark, darkness(phase));
    for (const s of SEASONS) this.share[s] = towards(this.share[s], s === season ? 1 : 0);
    for (const key of ['rain', 'snow', 'wind', 'rainbow'] as const)
      this.weather[key] = towards(this.weather[key], weather[key]);
    updateTint(this.uniforms, this);
  }

  get night(): boolean {
    return this.dark > 0.5;
  }
}
