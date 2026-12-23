import { pitch, playNotes, type Note } from '../../audio.ts';

/** A short made-up call for every animal in the zoo, all of them friendly. */
export type ZooSound =
  | 'trumpet'
  | 'hum'
  | 'whinny'
  | 'plop'
  | 'roar'
  | 'purr'
  | 'growl'
  | 'yawn'
  | 'snort'
  | 'chatter'
  | 'drum'
  | 'boing'
  | 'honk'
  | 'brr'
  | 'dance'
  | 'arf'
  | 'snap'
  | 'flap'
  | 'raspberry'
  | 'munch'
  | 'peep'
  | 'pop'
  | 'squawk'
  | 'rattle'
  | 'shimmer'
  | 'bubble'
  | 'bell'
  | 'click'
  | 'gate'
  | 'moo'
  | 'bellow'
  | 'jingle'
  | 'slow'
  | 'slurp'
  | 'giggle'
  | 'oink'
  | 'squeak'
  | 'slap'
  | 'yip'
  | 'clang'
  | 'tumble'
  | 'blub';

/** From [start, length, from semitone, to semitone, gain] with one kind of wave. */
type Slide = readonly [number, number, number, number, number];
const slides = (type: OscillatorType, list: readonly Slide[], more: Partial<Note> = {}): Note[] =>
  list.map(([at, length, from, to, gain]) => ({
    at,
    length,
    frequency: pitch(from),
    to: pitch(to),
    gain,
    type,
    ...more,
  }));

/** The same short note over and over: rattles, purrs and teeth. */
const repeat = (count: number, every: number, note: (i: number) => Omit<Note, 'at'>): Note[] =>
  Array.from({ length: count }, (_, i) => ({ at: i * every, ...note(i) }));

const pluck = { pluck: true, attack: 0.004 } as const;

const SOUNDS: Record<ZooSound, () => Note[]> = {
  trumpet: () => [
    ...slides('sawtooth', [
      [0, 0.16, 4, 9, 0.2],
      [0.16, 0.5, 9, 16, 0.22],
    ]),
    ...slides('square', [
      [0, 0.16, -8, -3, 0.12],
      [0.16, 0.5, -3, 4, 0.14],
    ]),
  ],
  hum: () =>
    slides('triangle', [
      [0, 0.28, 0, 3, 0.42],
      [0.26, 0.5, 3, -4, 0.42],
    ]),
  whinny: () => [
    ...repeat(8, 0.075, (i) => ({
      length: 0.085,
      frequency: pitch(19 - i * 1.6),
      to: pitch(15 - i * 1.6),
      gain: 0.24,
      type: 'sawtooth',
    })),
    ...repeat(8, 0.075, (i) => ({
      length: 0.08,
      frequency: pitch(7 - i * 1.6),
      gain: 0.18,
      type: 'triangle',
    })),
  ],
  plop: () =>
    slides('sine', [
      [0, 0.16, 12, -12, 0.55],
      [0.3, 0.1, 2, 9, 0.4],
      [0.44, 0.1, 4, 11, 0.4],
    ]),
  // Low and round, going up at the end like a question.
  roar: () => [
    ...slides('sawtooth', [
      [0, 0.32, -14, -7, 0.22],
      [0.3, 0.55, -7, -17, 0.22],
    ]),
    ...slides('triangle', [
      [0, 0.32, -2, 5, 0.3],
      [0.3, 0.55, 5, -5, 0.3],
    ]),
  ],
  purr: () => [
    ...repeat(14, 0.055, (i) => ({
      length: 0.05,
      frequency: pitch(-9 + Math.sin(i * 0.45) * 2),
      gain: 0.42,
      type: 'triangle',
      ...pluck,
    })),
    ...slides('sine', [[0.45, 0.35, 12, 17, 0.2]]),
  ],
  growl: () => [
    ...repeat(7, 0.07, (i) => ({
      length: 0.08,
      frequency: pitch(-5 + i),
      to: pitch(-8 + i),
      gain: 0.3,
      type: 'sawtooth',
    })),
    ...slides('triangle', [[0.48, 0.3, 7, 0, 0.45]]),
  ],
  yawn: () => [
    ...slides('triangle', [
      [0, 0.4, -14, -4, 0.45],
      [0.38, 0.5, -4, -16, 0.45],
    ]),
    ...slides('sine', [
      [0.72, 0.1, 0, 10, 0.25],
      [0.85, 0.1, 3, 13, 0.25],
    ]),
  ],
  snort: () => [
    ...repeat(5, 0.045, () => ({
      length: 0.05,
      frequency: pitch(-10),
      to: pitch(-15),
      gain: 0.35,
      type: 'sawtooth',
    })),
    ...slides('triangle', [[0.26, 0.35, -4, -14, 0.5]]),
  ],
  chatter: () =>
    [0, 0.11, 0.22, 0.42, 0.53, 0.64].flatMap((at, i) =>
      slides('triangle', [[at, 0.1, 9 + (i % 3) * 2, 17 + (i % 3) * 2, 0.45]]),
    ),
  drum: () => [
    ...repeat(8, 0.095, (i) => ({
      length: 0.16,
      frequency: pitch(i % 2 ? -9 : -12),
      to: pitch(i % 2 ? -17 : -20),
      gain: 0.5,
      type: 'triangle',
      ...pluck,
    })),
    ...slides('triangle', [[0.76, 0.25, 0, 5, 0.35]]),
  ],
  boing: () => [
    ...slides('triangle', [
      [0, 0.26, -5, 14, 0.45],
      [0.36, 0.2, 0, 16, 0.38],
      [0.62, 0.15, 5, 18, 0.32],
    ]),
  ],
  honk: () =>
    [0, 0.17, 0.42].flatMap((at) =>
      slides('sawtooth', [
        [at, 0.13, 4, 2, 0.2],
        [at, 0.13, 11, 8, 0.12],
      ]),
    ),
  brr: () => [
    ...repeat(9, 0.05, (i) => ({
      length: 0.045,
      frequency: pitch(-3 + (i % 2) * 3),
      gain: 0.36,
      type: 'triangle',
      ...pluck,
    })),
    ...slides('sine', [[0.48, 0.3, 5, 12, 0.4]]),
  ],
  dance: () =>
    [0, 4, 7, 4, 9, 7].map((n, i) => ({
      at: i * 0.13,
      length: 0.16,
      frequency: pitch(n - 12),
      gain: 0.5,
      type: 'triangle' as const,
      ...pluck,
    })),
  arf: () =>
    [0, 0.19, 0.38].flatMap((at) =>
      slides('sawtooth', [
        [at, 0.07, 0, 7, 0.22],
        [at + 0.06, 0.08, 7, 1, 0.22],
      ]),
    ),
  snap: () =>
    [0, 0.18, 0.36].flatMap((at) => [
      { at, length: 0.05, frequency: 900, to: 300, gain: 0.4, type: 'square' as const, ...pluck },
      { at, length: 0.12, frequency: 170, to: 110, gain: 0.5, type: 'triangle' as const, ...pluck },
    ]),
  flap: () =>
    [12, 9, 14, 12, 17].map((n, i) => ({
      at: i * 0.12,
      length: 0.14,
      frequency: pitch(n),
      to: pitch(n + 2),
      gain: 0.42,
      type: 'triangle' as const,
    })),
  raspberry: () => [
    ...repeat(17, 0.034, (i) => ({
      length: 0.034,
      frequency: 135 + Math.sin(i * 0.9) * 22 - i * 2,
      gain: 0.3,
      type: 'square',
      ...pluck,
    })),
    ...slides('triangle', [[0.62, 0.16, 4, 9, 0.35]]),
  ],
  munch: () =>
    [0, 0.17, 0.34, 0.51].map((at, i) => ({
      at,
      length: 0.08,
      frequency: 420 - i * 30,
      to: 190,
      gain: 0.55,
      type: 'triangle' as const,
      ...pluck,
    })),
  peep: () =>
    slides('sine', [
      [0, 0.09, 19, 24, 0.45],
      [0.13, 0.13, 21, 26, 0.45],
    ]),
  pop: () =>
    slides('sine', [
      [0, 0.12, 5, -10, 0.55],
      [0.5, 0.13, -8, 9, 0.5],
    ]),
  squawk: () => [
    ...slides('sawtooth', [
      [0, 0.12, 14, 19, 0.17],
      [0.15, 0.26, 19, 11, 0.17],
    ]),
    ...slides('triangle', [
      [0, 0.12, 14, 19, 0.3],
      [0.15, 0.26, 19, 11, 0.3],
    ]),
  ],
  rattle: () => [
    ...repeat(13, 0.04, (i) => ({
      length: 0.035,
      frequency: 1500 + (i % 2) * 280,
      gain: 0.26,
      type: 'triangle',
      ...pluck,
    })),
    ...slides('triangle', [[0.52, 0.22, -2, 14, 0.4]]),
  ],
  shimmer: () =>
    [0, 4, 7, 11, 12, 16, 19, 24].map((n, i) => ({
      at: i * 0.055,
      length: 0.5,
      frequency: pitch(n + 5),
      gain: 0.18,
      type: 'triangle' as const,
      ...pluck,
    })),
  bubble: () => [2, 9, 5, 14].flatMap((n, i) => slides('sine', [[i * 0.11, 0.1, n, n + 9, 0.48]])),
  bell: () =>
    [0, 0.22, 0.44].flatMap((at) => [
      { at, length: 0.5, frequency: pitch(16), gain: 0.28, type: 'sine' as const, ...pluck },
      { at, length: 0.25, frequency: pitch(28), gain: 0.12, type: 'sine' as const, ...pluck },
    ]),
  click: () => [
    { at: 0, length: 0.04, frequency: 1400, to: 700, gain: 0.45, type: 'square', ...pluck },
    { at: 0.09, length: 0.05, frequency: 900, to: 500, gain: 0.45, type: 'square', ...pluck },
  ],
  gate: () =>
    [0, 4, 7, 12].map((n, i) => ({
      at: i * 0.14,
      length: i === 3 ? 0.5 : 0.2,
      frequency: pitch(n),
      gain: 0.45,
      type: 'triangle' as const,
      ...pluck,
    })),
  moo: () => [
    ...slides('sawtooth', [
      [0, 0.25, -12, -8, 0.2],
      [0.24, 0.75, -8, -13, 0.22],
    ]),
    ...slides('triangle', [
      [0, 0.25, 0, 4, 0.3],
      [0.24, 0.75, 4, -1, 0.32],
    ]),
  ],
  bellow: () => [
    ...slides('triangle', [
      [0, 0.45, -10, 2, 0.45],
      [0.44, 0.35, 2, -12, 0.45],
      [0.9, 0.3, -9, -14, 0.4],
    ]),
    ...slides('sawtooth', [[0, 0.45, -10, 2, 0.12]]),
  ],
  // Sleigh bells.
  jingle: () =>
    repeat(12, 0.09, (i) => ({
      length: 0.22,
      frequency: pitch(24 + [0, 4, 7, 4][i % 4]!),
      gain: i % 2 ? 0.13 : 0.22,
      type: 'triangle',
      ...pluck,
    })),
  slow: () =>
    slides('triangle', [
      [0, 0.6, 0, 7, 0.4],
      [0.6, 0.85, 7, -3, 0.42],
    ]),
  slurp: () => [
    ...slides('sine', [
      [0, 0.38, -2, 19, 0.45],
      [0.46, 0.38, 0, 21, 0.45],
    ]),
    ...slides('sine', [[0.92, 0.09, 12, -4, 0.5]]),
  ],
  giggle: () =>
    [0, 0.13, 0.26, 0.5, 0.63, 0.76].flatMap((at, i) =>
      slides('triangle', [[at, 0.11, 14 + (i % 3) * 2, 10 + (i % 3) * 2, 0.42]]),
    ),
  oink: () =>
    [0, 0.24, 0.42].flatMap((at, i) => [
      ...slides('sawtooth', [[at, 0.13, i ? -6 : -9, i ? -11 : -3, 0.22]]),
      ...slides('triangle', [[at, 0.13, i ? 4 : 0, i ? -1 : 7, 0.35]]),
    ]),
  squeak: () =>
    slides('sine', [
      [0, 0.12, 14, 20, 0.35],
      [0.17, 0.12, 15, 21, 0.35],
      [0.38, 0.28, 17, 12, 0.38],
    ]),
  slap: () =>
    repeat(3, 0.25, () => ({
      length: 0.16,
      frequency: pitch(-3),
      to: pitch(-18),
      gain: 0.55,
      type: 'triangle',
      ...pluck,
    })),
  yip: () =>
    slides('triangle', [
      [0, 0.09, 12, 19, 0.4],
      [0.16, 0.09, 12, 19, 0.4],
      [0.36, 0.3, 14, 21, 0.38],
    ]),
  clang: () =>
    [0, 0.32, 0.5, 0.6].flatMap((at, i) => [
      { at, length: 0.3, frequency: pitch(9 - i), gain: 0.3, type: 'square' as const, ...pluck },
      { at, length: 0.35, frequency: pitch(20 - i), gain: 0.2, type: 'sine' as const, ...pluck },
    ]),
  tumble: () =>
    repeat(10, 0.085, (i) => ({
      length: 0.1,
      frequency: pitch(-2 + (i < 5 ? i : 10 - i) * 2),
      to: pitch(-6 + (i < 5 ? i : 10 - i) * 2),
      gain: 0.42,
      type: 'triangle',
      ...pluck,
    })),
  blub: () => [
    ...repeat(6, 0.12, (i) => ({
      length: 0.13,
      frequency: pitch(i % 2 ? -10 : -5),
      to: pitch(i % 2 ? -14 : -9),
      gain: 0.45,
      type: 'triangle',
    })),
    ...slides('sine', [[0.75, 0.3, -4, 6, 0.4]]),
  ],
};
export const ZOO_SOUNDS = Object.keys(SOUNDS) as ZooSound[];

export function zooNotes(kind: ZooSound, higher = 0): Note[] {
  const notes = SOUNDS[kind]();
  if (higher === 0) return notes;
  const k = 2 ** (higher / 12);
  return notes.map((n) => ({ ...n, frequency: n.frequency * k, to: n.to && n.to * k }));
}

/** `higher` in semitones, for the little ones; `who` restarts its own sound only. */
export function playZoo(kind: ZooSound, who = '', higher = 0): void {
  playNotes(`zoo:${kind}:${who}`, zooNotes(kind, higher));
}
