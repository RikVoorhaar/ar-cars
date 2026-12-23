import { pitch, playNotes, type Note } from '../../audio.ts';

/** The sounds of the racing area, all made of a few notes. `tune` gives every car its own voice. */

const engine = (at: number, length: number, from: number, to: number, gain = 0.2): Note[] => [
  { at, length, frequency: from, to, type: 'sawtooth', gain, attack: 0.03 },
  {
    at,
    length,
    frequency: from * 1.51,
    to: to * 1.5,
    type: 'square',
    gain: gain * 0.35,
    attack: 0.03,
  },
  { at, length, frequency: from / 2, to: to / 2, type: 'triangle', gain: gain * 1.3, attack: 0.03 },
];

/** Vroom, vroom, vroooom! */
export const playRev = (key: string, tune: number): void =>
  playNotes(`race:${key}`, [
    ...engine(0, 0.26, 80 * tune, 230 * tune),
    ...engine(0.28, 0.26, 95 * tune, 270 * tune),
    ...engine(0.56, 0.85, 105 * tune, 520 * tune),
  ]);

/** Tyres that slide around a corner. */
export const playScreech = (key: string, tune: number): void =>
  playNotes(`race:${key}`, [
    ...[0, 0.16, 0.32, 0.48, 0.64].flatMap((at, i): Note[] =>
      [1, 1.06].map((k) => ({
        at,
        length: 0.18,
        frequency: (i % 2 ? 1180 : 1320) * k * tune,
        to: (i % 2 ? 1300 : 1120) * k * tune,
        type: 'triangle',
        gain: 0.16,
        attack: 0.02,
      })),
    ),
    ...engine(0.1, 0.9, 120 * tune, 330 * tune, 0.12),
  ]);

/** A turbo: a whistle that climbs, and a bang from the flames. */
export const playTurbo = (key: string, tune: number): void =>
  playNotes(`race:${key}`, [
    { at: 0, length: 0.5, frequency: 420 * tune, to: 2300 * tune, gain: 0.2, attack: 0.1 },
    {
      at: 0,
      length: 0.5,
      frequency: 423 * tune,
      to: 2330 * tune,
      type: 'triangle',
      gain: 0.12,
      attack: 0.1,
    },
    {
      at: 0.5,
      length: 0.16,
      frequency: 190,
      to: 50,
      type: 'square',
      gain: 0.3,
      attack: 0.004,
      pluck: true,
    },
    {
      at: 0.62,
      length: 0.14,
      frequency: 160,
      to: 45,
      type: 'square',
      gain: 0.24,
      attack: 0.004,
      pluck: true,
    },
    ...engine(0.5, 1, 170 * tune, 620 * tune, 0.17),
  ]);

/** Hop, up in the air, and down again. */
export const playJump = (key: string, tune: number): void =>
  playNotes(`race:${key}`, [
    ...engine(0, 0.25, 110 * tune, 380 * tune),
    { at: 0.22, length: 0.45, frequency: 380 * tune, to: 1250 * tune, gain: 0.26 },
    { at: 0.67, length: 0.4, frequency: 1250 * tune, to: 300 * tune, gain: 0.26 },
    {
      at: 1.07,
      length: 0.2,
      frequency: 130,
      to: 55,
      type: 'triangle',
      gain: 0.5,
      attack: 0.004,
      pluck: true,
    },
  ]);

/** Fast by, with its horn on. */
export const playBullet = (turn: number): void =>
  playNotes('race:bullet', [
    ...(turn % 2 ? [7, 11, 14] : [4, 9, 13]).flatMap((n): Note[] => [
      { at: 0, length: 0.22, frequency: pitch(n), type: 'sawtooth', gain: 0.12, attack: 0.03 },
      {
        at: 0.3,
        length: 0.95,
        frequency: pitch(n),
        to: pitch(n - 1.2),
        type: 'sawtooth',
        gain: 0.12,
        attack: 0.03,
      },
    ]),
    { at: 0.25, length: 0.7, frequency: 180, to: 950, gain: 0.2, attack: 0.2 },
    { at: 0.95, length: 0.7, frequency: 950, to: 140, gain: 0.2 },
  ]);

/** Three times low, and off they go. */
export const playStart = (): void =>
  playNotes('race:start', [
    ...[0, 0.6, 1.2].map((at): Note => ({
      at,
      length: 0.25,
      frequency: pitch(9),
      type: 'square',
      gain: 0.16,
    })),
    { at: 1.8, length: 0.8, frequency: pitch(21), type: 'square', gain: 0.16 },
    ...engine(1.85, 1.1, 90, 480, 0.15),
  ]);

/** Everybody shouts at once. */
export const playCheer = (key: string): void =>
  playNotes(
    `race:cheer${key}`,
    Array.from({ length: 12 }, (_, i): Note => {
      const f = pitch(5 + ((i * 7) % 13));
      return {
        at: i * 0.05 + (i % 3) * 0.08,
        length: 0.5 + (i % 4) * 0.12,
        frequency: f,
        to: f * (i % 2 ? 1.5 : 1.25),
        type: i % 3 ? 'triangle' : 'sine',
        gain: 0.11,
        attack: 0.07,
      };
    }),
  );

/** Wheels off, wheels on. */
export const playWrench = (key: string): void =>
  playNotes(
    `race:pit${key}`,
    [0, 0.34, 0.68].flatMap((from) =>
      Array.from({ length: 6 }, (_, i): Note => ({
        at: from + i * 0.04,
        length: 0.05,
        frequency: 240 + i * 45,
        type: 'square',
        gain: 0.16,
        attack: 0.004,
      })),
    ),
  );

/** For the winners. */
export const playVictory = (): void =>
  playNotes(
    'race:victory',
    (
      [
        [0, 7, 0.14],
        [0.16, 7, 0.14],
        [0.32, 7, 0.14],
        [0.48, 12, 0.4],
        [0.92, 11, 0.18],
        [1.12, 12, 0.18],
        [1.32, 16, 0.75],
      ] as const
    ).flatMap(([at, n, length]) =>
      [0, -5].map((k): Note => ({
        at,
        length,
        frequency: pitch(n + k),
        type: 'sawtooth',
        gain: k ? 0.1 : 0.17,
        attack: 0.02,
      })),
    ),
  );

export const playBoing = (key: string): void =>
  playNotes(`race:tyres${key}`, [
    { at: 0, length: 0.16, frequency: 170, to: 420, type: 'triangle', gain: 0.45 },
    { at: 0.17, length: 0.2, frequency: 210, to: 520, type: 'triangle', gain: 0.4 },
  ]);
