import { pitch, playNotes, type Note } from '../../audio.ts';

/** The sounds of the night, the seasons and the holidays, all made of a few notes. */
const sound = (key: string, notes: readonly Note[], volume?: number) =>
  playNotes(`season:${key}`, notes, volume);

const bell = (at: number, n: number, gain = 0.22, length = 0.5): Note[] =>
  [1, 2.76].map((times, i) => ({
    at,
    length: i ? length * 0.5 : length,
    frequency: pitch(n) * times,
    gain: i ? gain * 0.35 : gain,
    attack: 0.003,
    pluck: true,
  }));
const thud = (at: number, frequency: number, gain = 0.4, length = 0.18): Note => ({
  at,
  length,
  frequency,
  to: frequency * 0.4,
  type: 'triangle',
  gain,
  attack: 0.004,
  pluck: true,
});

/** Hoo, hoo-hoo. */
export const playHoot = (key: string, voice = 0): void =>
  sound(
    key,
    [
      [0, 0.32],
      [0.5, 0.16],
      [0.72, 0.42],
    ].map(([at, length]) => ({
      at: at!,
      length: length!,
      frequency: pitch(5 + (voice % 4)),
      to: pitch(3.4 + (voice % 4)),
      gain: 0.45,
      attack: 0.05,
    })),
  );
export const playSqueak = (key: string): void =>
  sound(
    key,
    [0, 0.11, 0.24].map((at, i) => ({
      at,
      length: 0.09,
      frequency: pitch(33 + i * 2),
      to: pitch(37 + i * 2),
      type: 'triangle',
      gain: 0.16,
    })),
  );
/** Far away and soft: a thump and some crackling. */
export const playBoom = (key: string): void =>
  sound(`boom${key}`, [
    thud(0, 105, 0.4, 0.45),
    ...Array.from({ length: 9 }, (_, i) => ({
      at: 0.16 + i * 0.07 + (i % 3) * 0.02,
      length: 0.06,
      frequency: 1500 + ((i * 733) % 1500),
      type: 'triangle' as const,
      gain: 0.07 * (1 - i / 12),
      pluck: true,
    })),
  ]);
/** Sleigh bells to a trot. */
export const playSleigh = (key: string): void =>
  sound(
    key,
    [0, 0.17, 0.34, 0.51, 0.68, 0.85, 1.02].flatMap((at, i) => [
      ...bell(at, 28 + (i % 2) * 3, 0.17, 0.2),
      ...bell(at + 0.02, 33, 0.09, 0.16),
    ]),
  );
/** Clip-clop. */
export const playTrot = (key: string): void =>
  sound(
    key,
    [0, 0.14, 0.4, 0.54, 0.8, 0.94].map((at, i) => thud(at, i % 2 ? 640 : 820, 0.34, 0.08)),
  );
/** Ho, ho, ho. */
export const playHoho = (key: string, tune = 1): void =>
  sound(
    key,
    [0, 0.3, 0.6].flatMap((at, i): Note[] =>
      [1, 2, 3].map((times) => ({
        at,
        length: 0.22,
        frequency: 150 * tune * times * (1 - i * 0.05),
        to: 118 * tune * times * (1 - i * 0.05),
        type: times === 1 ? 'triangle' : 'sine',
        gain: 0.42 / times,
        attack: 0.03,
      })),
    ),
  );
/** Up and down in one long curve. */
export const playGlide = (key: string, tune = 1): void =>
  sound(key, [
    { at: 0, length: 0.35, frequency: 420 * tune, to: 760 * tune, gain: 0.22, attack: 0.06 },
    { at: 0.36, length: 0.5, frequency: 760 * tune, to: 380 * tune, gain: 0.22, attack: 0.04 },
    ...bell(0.9, 24, 0.14),
  ]);
/** A girl who giggles: hihihi. */
export const playGiggle = (key: string): void =>
  sound(
    key,
    [0, 0.13, 0.26, 0.42, 0.55].map((at, i) => ({
      at,
      length: 0.1,
      frequency: 690 - i * 22,
      to: 860 - i * 30,
      type: 'triangle' as const,
      gain: 0.24,
      attack: 0.02,
    })),
  );
/** A few notes that ripple upwards, for lights and stars. */
export const playGlitter = (key: string): void =>
  sound(
    key,
    [0, 4, 7, 12, 16, 19, 24].flatMap((n, i) => bell(i * 0.075, 12 + n, 0.16, 0.45)),
  );
/** Soft and low: something made of snow, or a heap of leaves. */
export const playSoft = (key: string): void =>
  sound(key, [
    thud(0, 210, 0.35),
    thud(0.1, 170, 0.3),
    { at: 0.2, length: 0.25, frequency: 330, to: 520, gain: 0.2, attack: 0.03 },
  ]);
/** Somebody wakes up: a yawn. */
export const playYawn = (key: string, tune = 1): void =>
  sound(key, [
    {
      at: 0,
      length: 0.35,
      frequency: 300 * tune,
      to: 470 * tune,
      type: 'triangle',
      gain: 0.22,
      attack: 0.1,
    },
    {
      at: 0.34,
      length: 0.55,
      frequency: 470 * tune,
      to: 210 * tune,
      type: 'triangle',
      gain: 0.22,
      attack: 0.03,
    },
  ]);
/** Up a glittering ladder, for a star that falls. */
export const playWish = (): void =>
  sound(
    'wish',
    [12, 16, 19, 24, 28, 31, 36].map((n, i) => ({
      at: i * 0.075,
      length: 0.7,
      frequency: pitch(n),
      gain: 0.2,
      attack: 0.004,
      pluck: true,
    })),
  );
/** Boing, boing: a spring that is let go twice, and swings a little slower each time. */
export const playBoing = (key: string, tune = 0): void =>
  sound(
    key,
    [0, 0.42].flatMap((start, k): Note[] => {
      const f = pitch(-1 + tune * 0.6 + k * 3);
      return [1, 1.9, 1.15, 1.7, 1.25, 1.55, 1.35].flatMap((from, i, all): Note[] => {
        const to = all[i + 1];
        if (!to) return [];
        return [1, 2].map((times) => ({
          at: start + i * 0.058,
          length: 0.075,
          frequency: f * from * times,
          to: f * to * times,
          type: 'triangle' as const,
          gain: (times === 1 ? 0.5 : 0.13) * (1 - i * 0.13) * (k ? 0.8 : 1),
          attack: 0.006,
        }));
      });
    }),
  );
/** Little bells that open one after another, for spring flowers. */
export const playBloom = (key: string, tune = 0): void =>
  sound(
    key,
    [0, 4, 7, 12].flatMap((n, i) => bell(i * 0.11, 12 + (tune % 12) + n, 0.2, 0.6)),
  );
/** Plip, plop on wooden bars, and a bee that hums, for summer flowers. */
export const playBuzz = (key: string, tune = 0): void =>
  sound(key, [
    ...[0, 7, 4].map((n, i) => thudAt(i * 0.12, pitch(5 + tune + n))),
    ...[0, 1, 2, 3, 4, 5].map((i): Note => ({
      at: 0.42 + i * 0.13,
      length: 0.15,
      frequency: 235 + (i % 2) * 45,
      to: 235 + ((i + 1) % 2) * 45,
      type: 'sawtooth',
      gain: 0.1 * (1 - i * 0.1),
      attack: 0.02,
    })),
  ]);
const thudAt = (at: number, frequency: number): Note => ({
  at,
  length: 0.28,
  frequency,
  gain: 0.42,
  attack: 0.003,
  pluck: true,
});
/** Up in the air, a tick for every turn, and down on the ice. */
export const playJump = (key: string, turns: number, air: number): void => {
  const n = Math.max(1, Math.ceil(turns));
  sound(key, [
    { at: 0.35, length: air * 0.55, frequency: 380, to: 900, gain: 0.2, attack: 0.04 },
    ...Array.from({ length: n }, (_, i) =>
      bell(0.45 + (i * air) / n, 19 + i * 3, 0.15, 0.25),
    ).flat(),
    {
      at: 0.42 + air,
      length: 0.3,
      frequency: 1500,
      to: 700,
      type: 'triangle',
      gain: 0.1,
      pluck: true,
    },
    ...(turns > 3 ? [0, 4, 7, 12] : [0, 7]).flatMap((k, i) =>
      bell(0.6 + air + i * 0.09, 12 + k, 0.2),
    ),
  ]);
};
/** Snow on snow, and the next note of a scale: a whole snowman is a whole octave. */
export const playStack = (i: number, count: number): void => {
  const n = [0, 2, 4, 5, 7, 9, 11, 12][i % 8]!;
  sound('stack', [
    thud(0, 230, 0.35),
    ...bell(0.12, 12 + n, 0.3, 0.6),
    ...(i === count - 1
      ? [7, 12, 16, 19, 24].flatMap((k, j) => bell(0.5 + j * 0.1, 12 + k, 0.22, 0.6))
      : []),
  ]);
};

const brass = (at: number, n: number, length: number, gain = 0.3): Note[] =>
  [1, 2, 3].map((times) => ({
    at,
    length,
    frequency: pitch(n) * times,
    type: 'triangle',
    gain: gain / times ** 1.4,
    attack: 0.02,
  }));
const wood = (at: number, n: number): Note => ({ ...thudAt(at, pitch(n)), length: 0.22 });
/** What a present sounds like when it opens. */
const SURPRISES: readonly (readonly Note[])[] = [
  // Ta-ta-ta-taa, ta-taaa!
  [
    ...[0, 0.13, 0.26].flatMap((at) => brass(at, 7, 0.11)),
    ...brass(0.4, 12, 0.3),
    ...brass(0.74, 7, 0.13),
    ...[12, 16, 19].flatMap((n) => brass(0.9, n, 0.7, 0.17)),
  ],
  // A music box that runs up and down.
  [0, 4, 7, 12, 16, 19, 24, 19, 16, 19, 24, 28].flatMap((n, i) => bell(i * 0.09, 12 + n, 0.2, 0.5)),
  // A little dance on wooden bars.
  [
    ...[0, 4, 7, 4, 9, 7, 4, 7, 12].map((n, i) => wood(i * 0.13, 7 + n)),
    ...[0, 0.26, 0.52, 0.78, 1.04].map((at, i) => thud(at, i % 2 ? 150 : 110, 0.25)),
  ],
  // Jingle bells, jingle bells.
  [
    [0, 16],
    [0.19, 16],
    [0.38, 16],
    [0.76, 16],
    [0.95, 16],
    [1.14, 16],
    [1.52, 16],
    [1.71, 19],
    [1.9, 12],
    [2.09, 14],
    [2.28, 16],
  ].flatMap(([at, n]) => [...bell(at!, n!, 0.28, 0.4), ...bell(at!, 36, 0.06, 0.1)]),
  // Whee, up a slide whistle, pop, and a giggle.
  [
    { at: 0, length: 0.5, frequency: 380, to: 1500, gain: 0.26, attack: 0.03 },
    thud(0.52, 520, 0.45, 0.12),
    ...[0.7, 0.82, 0.94, 1.08, 1.2].map((at, i): Note => ({
      at,
      length: 0.1,
      frequency: 660 + (i % 2) * 90,
      to: 880 + (i % 2) * 90,
      type: 'triangle',
      gain: 0.26,
      attack: 0.02,
    })),
    ...[12, 19, 24].flatMap((n, i) => bell(1.36 + i * 0.09, 12 + n, 0.18)),
  ],
];
export const CHEERS = SURPRISES.length;
export const playCheer = (i: number): void => sound('present', SURPRISES[i % CHEERS]!);
