import { pitch, playNotes, type Note } from '../../audio.ts';

/** The sounds of the farm, all made of a few notes. */
const thud = (at: number, frequency: number, gain = 0.4, length = 0.1): Note => ({
  at,
  length,
  frequency,
  to: frequency * 0.5,
  type: 'triangle',
  gain,
  attack: 0.004,
  pluck: true,
});
const sound = (key: string, notes: readonly Note[]) => playNotes(`farm:${key}`, notes);

/** Putt, putt, putt-putt-putt, and a friendly horn. */
export const playTractor = (key: string, tune = 1): void =>
  sound(key, [
    ...[0, 0.17, 0.32, 0.45, 0.56, 0.66, 0.75, 0.84].map((at) => thud(at, 118 * tune, 0.45, 0.09)),
    ...[0.95, 1.2].flatMap((at) =>
      [7, 11].map((n): Note => ({
        at,
        length: 0.18,
        frequency: pitch(n - 5) * tune,
        type: 'triangle',
        gain: 0.22,
        attack: 0.01,
      })),
    ),
  ]);
/** The big machine whirrs up, and the straw rattles. */
export const playCombine = (key: string): void =>
  sound(key, [
    { at: 0, length: 1.3, frequency: 90, to: 210, type: 'sawtooth', gain: 0.13, attack: 0.1 },
    { at: 0, length: 1.3, frequency: 180, to: 425, type: 'triangle', gain: 0.16, attack: 0.1 },
    ...Array.from({ length: 12 }, (_, i) =>
      thud(0.2 + i * 0.085, 420 + ((i * 97) % 260), 0.2, 0.05),
    ),
  ]);
/** A bale rolls out: boing, bump. */
export const playBale = (key: string): void =>
  sound(key, [
    { at: 0, length: 0.25, frequency: 240, to: 480, gain: 0.25, attack: 0.02 },
    thud(0.28, 150, 0.5, 0.2),
    thud(0.5, 120, 0.35, 0.18),
  ]);
/** Leaves that rustle, and something that is pulled out of the ground: plop. */
export const playPlop = (key: string, tune = 1): void =>
  sound(key, [
    thud(0, 700 * tune, 0.12, 0.05),
    thud(0.07, 900 * tune, 0.12, 0.05),
    { at: 0.14, length: 0.12, frequency: 260 * tune, to: 620 * tune, gain: 0.34, attack: 0.01 },
  ]);
export const playBees = (key: string): void =>
  sound(
    key,
    [0, 0.4, 0.75].map((at, i) => ({
      at,
      length: 0.36,
      frequency: 215 + i * 18,
      to: 245 - i * 12,
      type: 'sawtooth' as const,
      gain: 0.09,
      attack: 0.05,
    })),
  );
/** Kraa, kraa. */
export const playCrow = (key: string): void =>
  sound(
    key,
    [0, 0.3].map((at) => ({
      at,
      length: 0.2,
      frequency: 520,
      to: 390,
      type: 'sawtooth' as const,
      gain: 0.13,
      attack: 0.02,
    })),
  );
/** Water that is pumped up. */
export const playPump = (key: string): void =>
  sound(
    key,
    [0, 0.3, 0.6].flatMap((at) => [
      {
        at,
        length: 0.16,
        frequency: 640,
        to: 880,
        type: 'triangle' as const,
        gain: 0.13,
        attack: 0.03,
      },
      thud(at + 0.16, 300, 0.3, 0.14),
    ]),
  );
