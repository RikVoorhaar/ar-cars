import { describe, expect, it } from 'vitest';
import {
  append,
  COOLDOWN,
  dayAfter,
  duration,
  hoursOf,
  PlayClock,
  weekOf,
} from '../src/client/play.ts';
import { between, type Span } from '../src/shared/play.ts';

const T = Date.UTC(2026, 11, 25, 9);
const length = (spans: readonly Span[]) => spans.reduce((sum, [from, to]) => sum + to - from, 0);

describe('playtime', () => {
  it('goes on for a while after the last touch, and not longer', () => {
    const clock = new PlayClock();
    expect(clock.take(T)).toEqual([]);
    clock.touch(T);
    clock.touch(T + 40_000);
    expect(clock.take(T + 3_600_000)).toEqual([[T, T + 40_000 + COOLDOWN]]);
    expect(clock.take(T + 7_200_000)).toEqual([]);
  });

  it('leaves out breaks', () => {
    const clock = new PlayClock();
    clock.touch(T);
    clock.touch(T + 600_000);
    expect(clock.take(T + 900_000)).toEqual([
      [T, T + COOLDOWN],
      [T + 600_000, T + 600_000 + COOLDOWN],
    ]);
  });

  it('stops when the app is closed, and is the same however often it is reported', () => {
    const clock = new PlayClock();
    let spans: Span[] = [];
    for (let t = 0; t < 300_000; t += 7000) {
      clock.touch(T + t);
      for (const span of clock.take(T + t + 3000)) spans = append(spans, span);
    }
    clock.stop(T + 301_000);
    for (const span of clock.take(T + 900_000)) spans = append(spans, span);
    expect(spans).toEqual([[T, T + 301_000]]);
  });

  it('never runs backwards', () => {
    const clock = new PlayClock();
    clock.touch(T);
    clock.stop(T - 5000);
    clock.touch(T - 100_000);
    const spans = clock.take(T + 500_000);
    for (const [from, to] of spans) expect(to).toBeGreaterThan(from);
    expect(length(spans)).toBeLessThanOrEqual(COOLDOWN);
  });

  it('is divided over days and hours', () => {
    const day = new Date(2026, 11, 25);
    const at = (h: number, m: number) => new Date(2026, 11, 25, h, m).getTime();
    const spans: Span[] = [
      [at(9, 50), at(10, 20)],
      [at(23, 30), at(24, 15)],
    ];
    const hours = between(spans, hoursOf(day)).map((ms) => ms / 60_000);
    expect(hours).toHaveLength(24);
    expect([hours[9], hours[10], hours[23]]).toEqual([10, 20, 30]);
    const days = [0, 1, 2].map((i) => dayAfter(day, i).getTime());
    expect(between(spans, days).map((ms) => ms / 60_000)).toEqual([60, 15]);
    expect(weekOf(day)).toEqual(new Date(2026, 11, 21));
    expect(weekOf(new Date(2026, 11, 27))).toEqual(new Date(2026, 11, 21));
  });

  it('is written in hours and minutes', () => {
    expect([0, 20_000, 45 * 60_000, 65 * 60_000].map(duration)).toEqual([
      '0 min',
      '< 1 min',
      '45 min',
      '1 h 05',
    ]);
  });
});
