import type { Season } from '../../../shared/climate.ts';
import { Hop, isHidden, newVector, PALETTE, type Actor, type World } from './common.ts';
import { sculpt, type Sculpt } from './sculpt.ts';
import { playBloom, playBoing, playBuzz, playGlitter } from './seasonSounds.ts';
import type { Part } from './stage.ts';

export interface WildSpot {
  x: number;
  y: number;
  z: number;
}
/** Where nothing else stands in a season, and nothing hides what grows there. */
export type WildSpots = Readonly<Partial<Record<Season, readonly WildSpot[]>>> & {
  readonly clearing?: Clearing;
};
/** The nearest place in winter with this much room around it, at most `reach` away. */
export type Clearing = (x: number, z: number, room: number, reach: number) => WildSpot | null;

/** Something to look for in the grass. It is about 1 high, and gets smaller in the town. */
export interface Plant {
  name: string;
  /** Another look for every `i`. */
  shape(i: number): Sculpt;
  size: number;
  /** How many there are at once. */
  count: number;
  /** Color of the bits that fly off. */
  bits: number;
  /** Semitones above the usual sound. */
  tune: number;
  rare?: boolean;
}

const nth = <T>(items: readonly T[], i: number): T => items[i % items.length]!;
const TAU = Math.PI * 2;
const CREAM = 0xfff6e5;
const STEM = 0x5aa845;
const LEAF = 0x5fb54a;
const RAINBOW = [
  PALETTE.red,
  PALETTE.orange,
  PALETTE.yellow,
  PALETTE.green,
  PALETTE.blue,
  PALETTE.purple,
] as const;

// Mushrooms

const stem = (top: number, bottom: number, h: number, color = CREAM) =>
  sculpt().tube(top, bottom, h, color, 0, h / 2, 0, undefined, 7);
/** Lies on a round cap; `up` is how far from its edge to its top. */
function dots(s: Sculpt, y: number, rx: number, ry: number, colors: readonly number[]): Sculpt {
  for (let i = 0; i < 9; i++) {
    const up = i === 0 ? 1.45 : i < 4 ? 0.85 : 0.35;
    const a = i * (TAU / (i < 4 ? 3 : 5)) + 0.6;
    const r = Math.cos(up);
    s.dot(
      0.075,
      nth(colors, i),
      Math.cos(a) * r * rx,
      y + Math.sin(up) * ry,
      Math.sin(a) * r * rx,
      [1, 0.7, 1],
    );
  }
  return s;
}
const cap = (s: Sculpt, y: number, r: number, h: number, color: number, under = CREAM) =>
  s
    .add(
      sculpt().dome(1, color, 0, 0, 0, 0.5, undefined, 10).parts[0]!,
      color,
      0,
      y,
      0,
      undefined,
      [r, h, r],
    )
    .tube(r * 0.96, r * 0.4, 0.07, under, 0, y - 0.03, 0, undefined, 10);
const face = (s: Sculpt, y: number, z: number) =>
  // They look at the camera, whichever way the cap goes.
  s
    .dot(0.035, 0x2b2430, -0.07, y, z, [1, 1.4, 0.6])
    .dot(0.035, 0x2b2430, 0.07, y, z, [1, 1.4, 0.6])
    .dot(0.035, 0xff9d9d, -0.13, y - 0.07, z - 0.02, [1.2, 0.7, 0.6])
    .dot(0.035, 0xff9d9d, 0.13, y - 0.07, z - 0.02, [1.2, 0.7, 0.6]);

export const MUSHROOMS: readonly Plant[] = [
  {
    name: 'fly agaric',
    shape: () =>
      dots(
        face(cap(stem(0.15, 0.2, 0.58), 0.55, 0.5, 0.42, 0xf0483e), 0.3, 0.19),
        0.55,
        0.5,
        0.42,
        [0xfffdf5],
      ),
    size: 0.6,
    count: 11,
    bits: 0xf0483e,
    tune: 0,
  },
  {
    name: 'porcini',
    shape: () => face(cap(stem(0.2, 0.3, 0.5), 0.46, 0.5, 0.36, 0xa8683a, 0xf3e2a9), 0.24, 0.27),
    size: 0.55,
    count: 9,
    bits: 0xa8683a,
    tune: -5,
  },
  {
    name: 'chanterelle',
    shape() {
      const s = sculpt();
      for (const [x, z, h] of [
        [-0.2, 0.05, 0.75],
        [0.22, 0.12, 0.55],
        [0.05, -0.2, 0.62],
      ] as const) {
        s.tube(0.27, 0.07, h, 0xffb52e, x, h / 2, z, undefined, 8);
        s.tube(0.19, 0.27, 0.05, 0xffcf5c, x, h, z, undefined, 8);
      }
      return s;
    },
    size: 0.5,
    count: 9,
    bits: 0xffb52e,
    tune: 4,
  },
  {
    name: 'purple mushrooms',
    shape() {
      const s = sculpt();
      for (const [x, z, h] of [
        [-0.17, 0, 0.72],
        [0.2, 0.1, 0.48],
      ] as const)
        s.attach(cap(stem(0.06, 0.08, h, 0xcdb0f2), h, 0.27, 0.22, 0x9b5de5, 0xcdb0f2), x, 0, z);
      return s;
    },
    size: 0.55,
    count: 9,
    bits: 0x9b5de5,
    tune: 7,
  },
  {
    name: 'ink cap',
    shape() {
      const s = stem(0.07, 0.1, 0.5)
        .tube(0.13, 0.27, 0.6, 0xfffaf0, 0, 0.68, 0, undefined, 9)
        .dome(0.135, 0xd9b48a, 0, 0.97, 0, 0.5, undefined, 9)
        .tube(0.275, 0.25, 0.06, 0x5b5266, 0, 0.36, 0, undefined, 9);
      for (let i = 0; i < 7; i++)
        s.box(
          0.09,
          0.1,
          0.04,
          0xd9b48a,
          Math.sin(i * 2.4) * 0.21,
          0.5 + i * 0.05,
          Math.cos(i * 2.4) * 0.21,
          [0.4, i * 2.4, 0],
        );
      return s;
    },
    size: 0.62,
    count: 8,
    bits: 0xfffaf0,
    tune: 9,
  },
  {
    name: 'morel',
    shape() {
      const s = stem(0.14, 0.17, 0.4).ball(0.27, 0x9a6b3f, 0, 0.66, 0, [0.95, 1.4, 0.95], 9);
      for (let i = 0; i < 22; i++) {
        const y = 1 - (i + 0.5) / 11;
        const r = Math.sqrt(1 - y * y);
        s.dot(
          0.06,
          0x5b3a22,
          Math.cos(i * 2.4) * r * 0.24,
          0.66 + y * 0.36,
          Math.sin(i * 2.4) * r * 0.24,
        );
      }
      return s;
    },
    size: 0.55,
    count: 7,
    bits: 0x9a6b3f,
    tune: -3,
  },
  {
    name: 'puffball',
    shape: () =>
      face(
        sculpt()
          .ball(0.42, 0xfffdf8, 0, 0.36, 0, [1, 0.9, 1], 10)
          .ball(0.2, 0xfffdf8, 0.44, 0.17, 0.12, undefined, 8),
        0.42,
        0.41,
      ),
    size: 0.55,
    count: 8,
    bits: 0xfffdf8,
    tune: -8,
  },
  {
    name: 'honey mushrooms',
    shape() {
      const s = sculpt();
      for (let i = 0; i < 7; i++) {
        const [x, z] = [
          Math.cos(i * 2.4) * 0.12 * Math.sqrt(i),
          Math.sin(i * 2.4) * 0.12 * Math.sqrt(i),
        ];
        const h = 0.62 - i * 0.055;
        s.tube(0.035, 0.045, h, CREAM, x, h / 2, z, undefined, 5);
        s.ball(0.13, nth([0xe89a3c, 0xd9822b], i), x, h, z, [1, 0.65, 1], 7);
      }
      return s;
    },
    size: 0.6,
    count: 8,
    bits: 0xe89a3c,
    tune: 12,
  },
  {
    name: 'blue mushroom',
    shape: () =>
      dots(
        cap(stem(0.09, 0.12, 0.7, 0xdff4ff), 0.62, 0.36, 0.5, 0x3d9bfd, 0xbfe8ff),
        0.62,
        0.36,
        0.5,
        [0xeafaff],
      ),
    size: 0.6,
    count: 7,
    bits: 0x3d9bfd,
    tune: 2,
  },
  {
    name: 'pink parasol',
    shape: () =>
      dots(
        cap(stem(0.05, 0.08, 0.85), 0.8, 0.52, 0.2, 0xff7fb0, 0xffd6e6).tube(
          0.12,
          0.1,
          0.05,
          0xffd6e6,
          0,
          0.55,
          0,
        ),
        0.8,
        0.52,
        0.2,
        [0xffffff],
      ),
    size: 0.62,
    count: 7,
    bits: 0xff7fb0,
    tune: 5,
  },
  {
    name: 'golden mushroom',
    shape: () =>
      dots(
        face(cap(stem(0.16, 0.22, 0.58, 0xfff0b8), 0.55, 0.52, 0.45, 0xffc71f, 0xffe58a), 0.3, 0.2),
        0.55,
        0.52,
        0.45,
        [0xfffbe0],
      ),
    size: 0.75,
    count: 1,
    bits: 0xffd23f,
    tune: 3,
    rare: true,
  },
  {
    name: 'rainbow mushroom',
    shape() {
      const s = face(stem(0.17, 0.22, 0.58), 0.3, 0.2).tube(
        0.5,
        0.2,
        0.07,
        CREAM,
        0,
        0.52,
        0,
        undefined,
        10,
      );
      for (let i = 0; i < 6; i++) {
        const [r, next] = [Math.cos((i / 6) * 1.5) * 0.52, Math.cos(((i + 1) / 6) * 1.5) * 0.52];
        const [y, top] = [Math.sin((i / 6) * 1.5) * 0.44, Math.sin(((i + 1) / 6) * 1.5) * 0.44];
        s.tube(next, r, top - y, RAINBOW[i]!, 0, 0.55 + (y + top) / 2, 0, undefined, 10);
      }
      return s;
    },
    size: 0.75,
    count: 1,
    bits: 0xff6f91,
    tune: 10,
    rare: true,
  },
];

// Flowers

/** Stems with leaves, and something on top of each. */
function bunch(
  places: readonly (readonly [x: number, z: number, h: number])[],
  top: (s: Sculpt, x: number, y: number, z: number, i: number) => void,
  leaves = true,
): Sculpt {
  const s = sculpt();
  places.forEach(([x, z, h], i) => {
    s.bar([x * 0.4, 0, z * 0.4], [x, h, z], 0.022, STEM, 4);
    if (leaves)
      s.ball(0.17, LEAF, x * 0.7 + 0.09, h * 0.28, z * 0.7, [0.28, 1.25, 0.18], 5).ball(
        0.15,
        LEAF,
        x * 0.7 - 0.08,
        h * 0.25,
        z * 0.7 + 0.05,
        [0.25, 1.2, 0.18],
        5,
      );
    top(s, x, h, z, i);
  });
  return s;
}
const THREE_UP = [
  [-0.24, 0.02, 0.78],
  [0.22, -0.1, 0.92],
  [0.06, 0.24, 0.6],
] as const;
/** Petals around a heart, turned towards the camera and up. */
function blossom(
  s: Sculpt,
  x: number,
  y: number,
  z: number,
  {
    n = 6,
    r = 0.13,
    long = 0.1,
    wide = 0.6,
    colors,
    heart = PALETTE.yellow,
    tilt = 0.75,
  }: {
    n?: number;
    r?: number;
    long?: number;
    wide?: number;
    colors: readonly number[];
    heart?: number;
    tilt?: number;
  },
): void {
  const flower = sculpt();
  for (let i = 0; i < n; i++)
    flower.attach(sculpt().ball(long, nth(colors, i), r, 0, 0, [1, 0.35, wide], 5), 0, 0, 0, [
      0,
      (i / n) * TAU,
      0,
    ]);
  flower.ball(r * 0.55, heart, 0, 0.03, 0, [1, 0.7, 1], 6);
  s.attach(flower, x, y, z, [tilt, 0, 0]);
}
const TULIPS = [0xf0483e, 0xffc929, 0xff7fb0, 0x9b5de5, 0xff8a2b, 0xffffff] as const;

export const SPRING_FLOWERS: readonly Plant[] = [
  {
    name: 'tulips',
    shape: (i) =>
      bunch(THREE_UP, (s, x, y, z, k) => {
        const color = nth(TULIPS, i + k);
        s.ball(0.13, color, x, y, z, [1, 1.15, 1], 7);
        for (let p = 0; p < 3; p++)
          s.cone(
            0.075,
            0.2,
            color,
            x + Math.cos(p * 2.1) * 0.065,
            y + 0.14,
            z + Math.sin(p * 2.1) * 0.065,
            undefined,
            5,
          );
      }),
    size: 0.62,
    count: 11,
    bits: 0xff7fb0,
    tune: 0,
  },
  {
    name: 'daffodils',
    shape: () =>
      bunch(THREE_UP, (s, x, y, z) => {
        blossom(s, x, y, z, { colors: [0xffe14d], tilt: 1.1, heart: 0xff9a2e });
        s.tube(0.085, 0.05, 0.14, 0xff9a2e, x, y + 0.03, z + 0.09, [1.1, 0, 0], 8);
      }),
    size: 0.62,
    count: 10,
    bits: 0xffe14d,
    tune: 4,
  },
  {
    name: 'crocuses',
    shape: (i) => {
      const s = sculpt();
      for (let k = 0; k < 5; k++) {
        const [x, z] = [
          Math.cos(k * 2.4) * 0.15 * Math.sqrt(k),
          Math.sin(k * 2.4) * 0.15 * Math.sqrt(k),
        ];
        const color = nth([0xa06be8, 0xffffff, 0xffc93a], i + (k % 2));
        s.tube(0.03, 0.03, 0.2, 0xf3ecd8, x, 0.1, z, undefined, 4);
        s.tube(0.13, 0.04, 0.26, color, x, 0.32, z, undefined, 6, true);
        s.cone(0.035, 0.2, 0xff9a2e, x, 0.38, z, undefined, 4);
      }
      return s;
    },
    size: 0.62,
    count: 10,
    bits: 0xa06be8,
    tune: 7,
  },
  {
    name: 'hyacinth',
    shape: (i) => {
      const color = nth([0x5b8cff, 0xff8ac0, 0xb79bff], i);
      const s = sculpt().tube(0.04, 0.05, 0.9, STEM, 0, 0.45, 0, undefined, 5);
      for (let k = 0; k < 26; k++)
        s.dot(
          0.085,
          color,
          Math.cos(k * 2.4) * (0.17 - k * 0.003),
          0.4 + k * 0.022,
          Math.sin(k * 2.4) * (0.17 - k * 0.003),
        );
      for (const a of [0.4, 2.2, 3.9, 5.4])
        s.attach(sculpt().ball(0.2, LEAF, 0.13, 0.22, 0, [0.2, 1.4, 0.35], 5), 0, 0, 0, [0, a, 0]);
      return s;
    },
    size: 0.6,
    count: 9,
    bits: 0x5b8cff,
    tune: 9,
  },
  {
    name: 'snowdrops',
    shape: () =>
      bunch(THREE_UP, (s, x, y, z) => {
        s.bar([x, y, z], [x + 0.07, y + 0.03, z + 0.07], 0.018, STEM, 4);
        s.ball(0.045, 0x7cc95c, x + 0.08, y, z + 0.08, undefined, 5);
        for (let p = 0; p < 3; p++)
          s.ball(
            0.075,
            0xffffff,
            x + 0.08 + Math.cos(p * 2.1) * 0.05,
            y - 0.1,
            z + 0.08 + Math.sin(p * 2.1) * 0.05,
            [0.7, 1.5, 0.7],
            5,
          );
      }),
    size: 0.55,
    count: 9,
    bits: 0xffffff,
    tune: 16,
  },
  {
    name: 'lily of the valley',
    shape: () => {
      const s = sculpt()
        .ball(0.3, LEAF, -0.15, 0.32, 0, [0.5, 1.2, 0.25], 6)
        .ball(0.3, 0x4fa040, 0.17, 0.3, -0.06, [0.5, 1.15, 0.25], 6)
        .bar([0, 0, 0.05], [0.05, 0.8, 0.08], 0.02, STEM, 4)
        .bar([0.05, 0.8, 0.08], [0.32, 0.86, 0.14], 0.018, STEM, 4);
      for (let k = 0; k < 5; k++)
        s.tube(0.03, 0.075, 0.1, 0xffffff, 0.06 + k * 0.065, 0.62 + k * 0.045, 0.14, undefined, 7);
      return s;
    },
    size: 0.58,
    count: 8,
    bits: 0xffffff,
    tune: 12,
  },
  {
    name: 'primroses',
    shape: (i) => {
      const s = sculpt();
      for (let k = 0; k < 6; k++)
        s.attach(sculpt().ball(0.2, LEAF, 0.24, 0.05, 0, [1.2, 0.25, 0.7], 5), 0, 0, 0, [
          0,
          k * 1.05,
          0,
        ]);
      for (let k = 0; k < 5; k++)
        blossom(s, Math.cos(k * 1.26) * 0.19, 0.25 + (k % 2) * 0.09, Math.sin(k * 1.26) * 0.19, {
          n: 5,
          r: 0.08,
          long: 0.075,
          wide: 0.85,
          colors: [nth([0xff5d8f, 0xffe98a, 0x7d7bff], i + (k % 2))],
          tilt: 0.45,
        });
      return s;
    },
    size: 0.62,
    count: 9,
    bits: 0xff5d8f,
    tune: 2,
  },
  {
    name: 'rainbow tulip',
    shape: () => {
      const s = bunch([[0, 0, 0.85]], () => {});
      for (let p = 0; p < 6; p++)
        s.attach(
          sculpt().ball(0.16, RAINBOW[p]!, 0.12, 0.14, 0, [0.55, 1.35, 0.85], 6),
          0,
          0.85,
          0,
          [0, (p / 6) * TAU, 0],
        );
      return s.ball(0.09, 0xfff0a0, 0, 0.98, 0, undefined, 6);
    },
    size: 0.85,
    count: 2,
    bits: 0xff6f91,
    tune: 5,
    rare: true,
  },
];

export const SUMMER_FLOWERS: readonly Plant[] = [
  {
    name: 'sunflower',
    shape: (i) => {
      const s = sculpt();
      for (const [x, z, h] of i % 2
        ? [[0, 0, 1]]
        : [
            [-0.2, 0, 1],
            [0.2, 0.1, 0.74],
          ]) {
        s.tube(0.03, 0.035, h!, STEM, x!, h! / 2, z!, undefined, 5);
        s.ball(0.12, LEAF, x! + 0.1, h! * 0.4, z!, [1.4, 0.4, 0.8], 5);
        s.ball(0.12, LEAF, x! - 0.1, h! * 0.58, z!, [1.4, 0.4, 0.8], 5);
        blossom(s, x!, h!, z! + 0.05, {
          n: 11,
          r: 0.17,
          long: 0.09,
          wide: 0.5,
          colors: [0xffc929],
          heart: 0x7a4a25,
          tilt: 1.15,
        });
      }
      return s;
    },
    size: 1.1,
    count: 12,
    bits: 0xffc929,
    tune: -5,
  },
  {
    name: 'poppies',
    shape: () =>
      bunch(
        THREE_UP,
        (s, x, y, z) =>
          blossom(s, x, y, z, {
            n: 4,
            r: 0.09,
            long: 0.14,
            wide: 0.95,
            colors: [0xf23d32, 0xff5a45],
            heart: 0x33283a,
          }),
        false,
      ),
    size: 0.65,
    count: 9,
    bits: 0xf23d32,
    tune: 0,
  },
  {
    name: 'daisies',
    shape: () =>
      bunch([...THREE_UP, [-0.15, 0.28, 0.45]], (s, x, y, z) =>
        blossom(s, x, y, z, { n: 9, r: 0.12, long: 0.075, wide: 0.45, colors: [0xffffff] }),
      ),
    size: 0.6,
    count: 10,
    bits: 0xffffff,
    tune: 7,
  },
  {
    name: 'cornflowers',
    shape: () =>
      bunch(THREE_UP, (s, x, y, z) => {
        s.ball(0.06, 0x4f8f4a, x, y - 0.05, z, undefined, 5);
        blossom(s, x, y, z, {
          n: 8,
          r: 0.12,
          long: 0.08,
          wide: 0.55,
          colors: [0x3d6bff, 0x6b8fff],
          heart: 0x6a3dc9,
        });
      }),
    size: 0.6,
    count: 9,
    bits: 0x3d6bff,
    tune: 4,
  },
  {
    name: 'lavender',
    shape: () => {
      const s = sculpt();
      for (let k = 0; k < 7; k++) {
        const a = k * 0.9;
        const [x, z, h] = [Math.cos(a) * 0.24, Math.sin(a) * 0.24, 0.62 + (k % 3) * 0.1];
        s.bar([x * 0.3, 0, z * 0.3], [x, h, z], 0.015, 0x7fae72, 4);
        for (let p = 0; p < 4; p++)
          s.dot(0.055, p % 2 ? 0x9a7bea : 0xb79bff, x, h - 0.1 + p * 0.075, z);
      }
      return s;
    },
    size: 0.68,
    count: 8,
    bits: 0x9a7bea,
    tune: 9,
  },
  {
    name: 'dandelion clocks',
    shape: () =>
      bunch(
        [
          [-0.18, 0, 0.8],
          [0.2, 0.1, 0.58],
        ],
        (s, x, y, z, k) => {
          if (k)
            return blossom(s, x, y, z, {
              n: 10,
              r: 0.09,
              long: 0.07,
              wide: 0.4,
              colors: [0xffd21f],
              heart: 0xffb81f,
            });
          s.ball(0.05, 0xa08a6a, x, y, z, undefined, 5);
          for (let p = 0; p < 20; p++) {
            const up = 1 - (p + 0.5) / 10;
            const r = Math.sqrt(1 - up * up);
            s.dot(
              0.05,
              0xffffff,
              x + Math.cos(p * 2.4) * r * 0.17,
              y + up * 0.17,
              z + Math.sin(p * 2.4) * r * 0.17,
            );
          }
        },
      ),
    size: 0.62,
    count: 8,
    bits: 0xffffff,
    tune: 12,
  },
  {
    name: 'rose bush',
    shape: (i) => {
      const s = sculpt().ball(0.36, 0x3f9a4a, 0, 0.32, 0, [1, 0.9, 1], 8);
      for (let k = 0; k < 8; k++) {
        const a = k * 2.4;
        const up = 0.25 + (k / 8) * 0.7;
        const r = Math.sqrt(1 - up * up) * 0.36;
        const color = nth([0xe8364f, 0xff8ab8, 0xfff0e0, 0xffb03a], i);
        s.ball(0.1, color, Math.cos(a) * r, 0.33 + up * 0.33, Math.sin(a) * r, [1, 0.85, 1], 6);
        s.dot(
          0.05,
          nth([0xb81f3a, 0xff5f95, 0xffd9b8, 0xff8a1f], i),
          Math.cos(a) * r,
          0.42 + up * 0.33,
          Math.sin(a) * r,
        );
      }
      return s;
    },
    size: 0.72,
    count: 7,
    bits: 0xff8ab8,
    tune: 2,
  },
  {
    name: 'rainbow flower',
    shape: () =>
      bunch([[0, 0, 0.8]], (s, x, y, z) => {
        blossom(s, x, y, z, {
          n: 6,
          r: 0.24,
          long: 0.17,
          wide: 0.75,
          colors: RAINBOW,
          heart: 0xffe14d,
          tilt: 0.95,
        });
        s.dot(0.03, 0x2b2430, x - 0.05, y + 0.13, z + 0.1, [1, 1.4, 0.7]);
        s.dot(0.03, 0x2b2430, x + 0.05, y + 0.13, z + 0.1, [1, 1.4, 0.7]);
      }),
    size: 0.95,
    count: 2,
    bits: 0xffd23f,
    tune: 5,
    rare: true,
  },
];

/** After somebody found it, it stays this long, and then pops up in another place. */
const STAY = 14;
/** Without that, it moves on by itself now and then. */
const WANDER = 90;
const SPROUT = 0.5;
const spot = newVector();
const DOWNTOWN = { x: 4, z: -2, r: 27, share: 0.5 } as const;
const isDowntown = ({ x, z }: WildSpot) => Math.hypot(x - DOWNTOWN.x, z - DOWNTOWN.z) < DOWNTOWN.r;

/** Sows these at random over the free spots of a season; a tap makes them bounce and sound. */
function sow(
  world: World,
  plants: readonly Plant[],
  spots: readonly WildSpot[],
  found: (plant: Plant, at: Part, key: string) => void,
): Actor {
  const { stage, bits, layout } = world;
  const free = spots.filter(({ x, z }) => !isHidden(layout, x, z));
  // Another place on every visit to the town.
  const take = (): WildSpot | undefined => {
    // Most of the grass is out in the country, but most of the looking is done in the city.
    const near = Math.random() < DOWNTOWN.share ? free.filter(isDowntown) : [];
    const from = near.length > 0 ? near : free;
    const at = from[Math.floor(Math.random() * from.length)];
    if (at) free.splice(free.indexOf(at), 1);
    return at;
  };
  const all = plants.flatMap((plant) =>
    Array.from({ length: plant.count }, (_, i) => ({ plant, i })),
  );
  const grown = all.flatMap(({ plant, i }) => {
    const at = take();
    if (!at) return [];
    const root = stage.part(null).at(at.x, at.y, at.z);
    const part = stage.part(plant.shape(i), { parent: root, shadow: true });
    const one = {
      at,
      root,
      part,
      size: plant.size * (0.88 + Math.random() * 0.24),
      hop: new Hop(2.6, 12),
      /** Seconds until it goes somewhere else. */
      left: WANDER * (0.3 + Math.random()),
      age: SPROUT,
      wobble: 0,
      again: 0,
    };
    // Mostly turned to the camera, as some have a face.
    root.ry = Math.PI / 4 + (Math.random() - 0.5) * 0.5;
    world.tappable(root, plant.size * 0.45, Math.max(0.3, plant.size * 0.55), () => {
      one.hop.bounce();
      one.wobble = 1.6;
      one.again = 0.42;
      one.left = STAY;
      const { x, y, z } = one.at;
      bits.splash(x, y + plant.size * 0.7, z, 7, 2.4, 1.2, plant.bits);
      if (plant.rare) {
        world.effects.sparkle(spot.set(x, y + 0.9, z));
        playGlitter('rare plant');
      }
      found(plant, root, `${plant.name}${i}`);
    });
    return [one];
  });
  return {
    update(dt, time) {
      for (const one of grown) {
        const { root, part, hop } = one;
        one.left -= dt;
        one.age += dt;
        if (one.left <= 0) {
          const next = take();
          if (next) {
            free.push(one.at);
            one.at = next;
            root.at(next.x, next.y, next.z);
          }
          one.age = 0;
          one.left = WANDER * (0.6 + Math.random());
        }
        if (one.again > 0 && (one.again -= dt) <= 0) hop.bounce(0.7);
        one.wobble = Math.max(0, one.wobble - dt);
        hop.update(dt);
        // It sinks into the ground, and comes up again somewhere else.
        const up = Math.min(1, one.age / SPROUT, one.left / SPROUT);
        hop.apply(part, 0, Math.max(0.001, one.size * up));
        part.rz = Math.sin(one.wobble * 17) * 0.24 * Math.min(1, one.wobble);
        part.rx = Math.sin(time * 1.3 + one.at.x + one.at.z) * 0.03;
      }
    },
  };
}

export const createMushrooms = (world: World, spots: readonly WildSpot[]): Actor =>
  sow(world, MUSHROOMS, spots, ({ name, tune }, at, key) => {
    playBoing(key, tune);
    if (name === 'puffball')
      for (let i = 0; i < 4; i++) world.bits.puff(at.x, at.y + 0.5, at.z, 0.4, 0xf3ead8);
  });

export const createSpringFlowers = (world: World, spots: readonly WildSpot[]): Actor =>
  sow(world, SPRING_FLOWERS, spots, ({ tune }, at, key) => {
    playBloom(key, tune);
    world.bits.note(at.x, at.y + 1, at.z, 2);
  });

/** A bee comes out of the one that is tapped, and flies around it. */
export function createSummerFlowers(world: World, spots: readonly WildSpot[]): Actor {
  const bees = [0, 1, 2].map(() => {
    const body = world.stage.part(
      sculpt()
        .ball(0.12, 0xffc929, 0, 0, 0, [0.9, 0.9, 1.35], 7)
        .tube(0.115, 0.115, 0.045, 0x3a2f2a, 0, 0, 0.03, [Math.PI / 2, 0, 0], 8)
        .tube(0.095, 0.095, 0.045, 0x3a2f2a, 0, 0, -0.08, [Math.PI / 2, 0, 0], 8)
        .dot(0.028, 0x2b2430, -0.05, 0.04, 0.14)
        .dot(0.028, 0x2b2430, 0.05, 0.04, 0.14),
    );
    const wings = world.stage.part(
      sculpt()
        .ball(0.09, 0xeaf8ff, -0.1, 0, 0, [1.2, 0.2, 0.8], 5)
        .ball(0.09, 0xeaf8ff, 0.1, 0, 0, [1.2, 0.2, 0.8], 5),
      { parent: body },
    );
    wings.y = 0.1;
    body.visible = false;
    return { body, wings, home: { x: 0, y: 0, z: 0 }, left: 0 };
  });
  let next = 0;
  const flowers = sow(world, SUMMER_FLOWERS, spots, ({ name, size, tune }, at, key) => {
    playBuzz(key, tune);
    const bee = bees[next++ % bees.length]!;
    bee.home = { x: at.x, y: at.y + size, z: at.z };
    bee.left = BEE;
    if (name === 'dandelion clocks')
      for (let i = 0; i < 6; i++) world.bits.puff(at.x, at.y + 0.6, at.z, 0.12, 0xffffff, 0.9);
  });
  return {
    update(dt, time) {
      flowers.update(dt, time);
      for (const bee of bees) {
        const { body, wings, home } = bee;
        bee.left = Math.max(0, bee.left - dt);
        body.visible = wings.visible = bee.left > 0;
        if (!body.visible) continue;
        const t = BEE - bee.left;
        const r = Math.min(0.5, t * 0.8);
        const a = t * 5;
        body.at(
          home.x + Math.cos(a) * r,
          home.y + 0.15 + Math.sin(t * 7) * 0.1 + Math.max(0, t - 2.4) ** 2 * 2,
          home.z + Math.sin(a) * r,
        );
        body.ry = -a;
        body.scale(Math.min(1, t * 5, bee.left * 3));
        wings.rz = Math.sin(time * 60) * 0.5;
      }
    },
  };
}
const BEE = 3.4;
