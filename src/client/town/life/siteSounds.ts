import { pitch, playNotes, type Note } from '../../audio.ts';

/** The sounds of the construction site, all made of a few notes. */

/** A heavy diesel that speeds up. */
const diesel = (at: number, length: number, tune = 1, gain = 0.2): Note[] =>
  [55, 83].map((f, i) => ({
    at,
    length,
    frequency: f * tune,
    to: f * 1.7 * tune,
    type: i ? 'square' : 'sawtooth',
    gain: i ? gain * 0.4 : gain,
    attack: 0.05,
  }));

const thud = (at: number, frequency = 120, gain = 0.45): Note => ({
  at,
  length: 0.16,
  frequency,
  to: frequency * 0.4,
  type: 'triangle',
  gain,
  attack: 0.004,
  pluck: true,
});

/** Beep, beep, beep: a truck backs up. */
export const playBackUp = (key: string, tune = 1): void =>
  playNotes(`site:${key}`, [
    ...[0, 0.42, 0.84].map((at): Note => ({
      at,
      length: 0.22,
      frequency: 1050 * tune,
      type: 'square',
      gain: 0.1,
    })),
    ...diesel(0, 1.3, tune, 0.13),
  ]);

/** Stones that slide out of a bed. */
export const playTip = (key: string, tune = 1): void =>
  playNotes(`site:${key}`, [
    ...diesel(0, 0.6, tune),
    ...Array.from({ length: 11 }, (_, i) => thud(0.5 + i * 0.07, 210 - ((i * 53) % 110), 0.3)),
  ]);

/** Hydraulics up, scoop, and down. */
export const playScoop = (key: string, tune = 1): void =>
  playNotes(`site:${key}`, [
    ...diesel(0, 1.1, tune, 0.15),
    { at: 0.05, length: 0.4, frequency: 240 * tune, to: 520 * tune, type: 'triangle', gain: 0.2 },
    { at: 0.55, length: 0.4, frequency: 520 * tune, to: 260 * tune, type: 'triangle', gain: 0.2 },
    thud(0.98),
    thud(1.08, 90),
  ]);

/** The bulldozer pushes: brrrrrm. */
export const playPush = (key: string): void =>
  playNotes(`site:${key}`, [
    ...diesel(0, 0.4, 0.8),
    ...diesel(0.42, 0.9, 1),
    ...Array.from({ length: 9 }, (_, i) => thud(0.3 + i * 0.1, 95, 0.22)),
  ]);

/** Choo, and a hiss that sounds like a whistle. */
export const playRoller = (key: string, tune = 1): void =>
  playNotes(`site:${key}`, [
    ...[9, 13, 16].flatMap((n): Note[] => [
      { at: 0, length: 0.18, frequency: pitch(n) * tune, type: 'triangle', gain: 0.15 },
      { at: 0.26, length: 0.55, frequency: pitch(n) * tune, type: 'triangle', gain: 0.15 },
    ]),
    ...[0.9, 1.1, 1.3, 1.5].map((at) => thud(at, 80, 0.4)),
  ]);

/** Each pipe has its own tone. */
export const playPipe = (n: number): void => {
  const f = pitch([0, 2, 4, 7, 9, 12, 14, 16][n % 8]!);
  playNotes(`site:pipe${n}`, [
    { at: 0, length: 0.9, frequency: f, gain: 0.4, attack: 0.004, pluck: true },
    { at: 0, length: 0.5, frequency: f * 2.76, gain: 0.13, attack: 0.004, pluck: true },
    { at: 0, length: 0.25, frequency: f * 5.4, gain: 0.06, attack: 0.002, pluck: true },
  ]);
};

/** Trrrrrr. */
export const playDrill = (): void =>
  playNotes(
    'site:drill',
    Array.from({ length: 20 }, (_, i): Note => ({
      at: i * 0.055,
      length: 0.045,
      frequency: 130 + (i % 2) * 40,
      to: 70,
      type: 'square',
      gain: 0.18,
      attack: 0.003,
    })),
  );

/** A motor that winds up and down. */
export const playHoist = (key: string): void =>
  playNotes(`site:${key}`, [
    { at: 0, length: 0.8, frequency: 210, to: 470, type: 'triangle', gain: 0.3, attack: 0.08 },
    { at: 0.8, length: 0.7, frequency: 470, to: 230, type: 'triangle', gain: 0.3 },
    { at: 0, length: 1.5, frequency: 105, type: 'square', gain: 0.05, attack: 0.08 },
    { at: 1.5, length: 0.4, frequency: pitch(16), gain: 0.25, attack: 0.004, pluck: true },
  ]);

/** Tick, tock, tick, tock, tick. */
export const playHammer = (key: string): void =>
  playNotes(
    `site:${key}`,
    [0, 0.2, 0.4, 0.7, 0.9].flatMap((at, i): Note[] => [
      {
        at,
        length: 0.09,
        frequency: i % 2 ? 760 : 920,
        to: 500,
        type: 'triangle',
        gain: 0.4,
        attack: 0.002,
        pluck: true,
      },
      thud(at, 170, 0.22),
    ]),
  );

/** It takes a bin, eats it and burps. */
export const playMunch = (key: string): void =>
  playNotes(`site:${key}`, [
    { at: 0, length: 0.4, frequency: 230, to: 480, type: 'triangle', gain: 0.25 },
    ...[0.45, 0.62, 0.79].map((at) => thud(at, 190, 0.4)),
    { at: 1.05, length: 0.45, frequency: 120, to: 68, type: 'sawtooth', gain: 0.24, attack: 0.03 },
  ]);

/** Round and round goes the concrete. */
export const playSlosh = (key: string): void =>
  playNotes(
    `site:${key}`,
    Array.from({ length: 7 }, (_, i): Note => ({
      at: i * 0.19,
      length: 0.2,
      frequency: 150 + (i % 2) * 60,
      to: 300 + (i % 3) * 70,
      gain: 0.36,
      attack: 0.04,
    })),
  );

/** Somebody pulls the chain. */
export const playFlush = (): void =>
  playNotes(
    'site:flush',
    Array.from({ length: 16 }, (_, i): Note => ({
      at: i * 0.075,
      length: 0.14,
      frequency: 720 - i * 32 + (i % 3) * 90,
      to: 420 - i * 18,
      gain: 0.2,
      attack: 0.02,
    })),
  );

/** Hey ho! */
export const playHeyHo = (n: number): void => {
  const tune = 1 + (n % 4) * 0.12;
  playNotes(`site:worker${n}`, [
    { at: 0, length: 0.2, frequency: 330 * tune, to: 440 * tune, type: 'triangle', gain: 0.4 },
    { at: 0.26, length: 0.34, frequency: 440 * tune, to: 300 * tune, type: 'triangle', gain: 0.4 },
  ]);
};
