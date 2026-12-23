import * as THREE from 'three';
import type { CarPlan } from './railConsist.ts';
import { bellows, bogies, face, flip, hull, smile, type Slice } from './railModels.ts';
import { sculpt, type Sculpt } from './sculpt.ts';

/** Things that go fast. Everything looks towards +z. */

const PEARL = 0xf7f9ff;
const BLUE = 0x2456d6;
const GOLD = 0xffc533;
const GLASS = 0x232a3f;
const DARK = 0x2f2c3f;

export const BULLET_GAP = 0.1;

/** A long pointed nose at both ends: made up, and faster than any train there is. */
export function bulletTrain(): CarPlan[] {
  const profile = [
    [0.44, 0.14],
    [0.5, 0.28],
    [0.5, 0.52],
    [0.5, 0.66],
    [0.49, 0.96],
    [0.4, 1.18],
    [0.17, 1.28],
  ] as const;
  const car = (kind: 'front' | 'middle' | 'back', seed: number): CarPlan => {
    const length = kind === 'middle' ? 2 : 2.7;
    const L = length / 2;
    const s = sculpt();
    const detail = sculpt();
    const nose: Slice[] = [
      { z: L, wide: 0.3, tall: 0.2 },
      { z: L - 0.12, wide: 0.52, tall: 0.31 },
      { z: L - 0.4, wide: 0.76, tall: 0.45 },
      { z: L - 0.72, wide: 0.9, tall: 0.6, as: 'cab' },
      { z: L - 1.08, wide: 0.98, tall: 0.88 },
      { z: L - 1.36, as: 'window' },
    ];
    const plain: Slice[] = [
      { z: L, wide: 0.94, tall: 0.97 },
      { z: L - 0.08, as: 'window' },
    ];
    hull(
      s,
      profile,
      [
        ...(kind === 'front' ? nose : plain),
        { z: 0, as: 'window' },
        ...flip(kind === 'back' ? nose : plain),
      ],
      (as, band) => {
        if (band === 0) return DARK;
        if (as === 'cab') return band >= 4 ? GLASS : band === 2 ? GOLD : PEARL;
        if (band === 1) return BLUE;
        if (band === 2) return GOLD;
        return as === 'window' && band === 3 ? GLASS : PEARL;
      },
    );
    if (kind === 'front') {
      detail.eyes(0.15, 0.6, L - 0.42, 0.22);
      smile(detail, 0.1, 0xffffff, 0.3, L - 0.06);
    } else if (kind === 'back')
      for (const x of [-0.22, 0.22]) detail.ball(0.08, 0xff6a5c, x, 0.5, -L + 0.36, [1, 1, 0.8], 6);
    if (kind !== 'back') bellows(detail, -L - BULLET_GAP / 2, 0.72, 0.3, 1.1);
    const seats = kind === 'front' ? [-0.5, -1] : kind === 'back' ? [0.5, 1] : [-0.5, 0.5];
    seats.forEach((z, i) => {
      face(detail, seed + i, 0.507, 0.83, z, 0.12);
      face(detail, seed + i + 2, -0.507, 0.83, z, 0.12);
    });
    bogies(detail, [-L + 0.55, L - 0.7]);
    return { length, body: s, detail };
  };
  return [car('front', 1), car('middle', 4), car('middle', 7), car('middle', 2), car('back', 5)];
}

export const RACER = 2;
/** Where its wheels are: [aside, along, radius]. */
export const RACER_WHEELS = [
  [0.47, 0.62, 0.21],
  [0.47, -0.6, 0.25],
] as const;

export interface Livery {
  main: number;
  accent: number;
  number: number;
  kind: 'formula' | 'coupe';
}
export const LIVERIES: readonly Livery[] = [
  { main: 0x35c46a, accent: 0xffe14d, number: 3, kind: 'formula' },
  { main: 0xff7a2f, accent: 0xffffff, number: 8, kind: 'coupe' },
  { main: 0x8a4fe0, accent: 0x5ce0d2, number: 5, kind: 'formula' },
  { main: 0x2f86ff, accent: 0xffffff, number: 1, kind: 'coupe' },
  { main: 0xff5f9e, accent: 0xfff0a0, number: 7, kind: 'formula' },
];

/** Digits from a few bars, flat on a roof or a bonnet, to be read from behind. */
function digit(s: Sculpt, n: number, size: number, y: number, z: number, color: number): void {
  //  0 top, 1 upper left, 2 upper right, 3 middle, 4 lower left, 5 lower right, 6 bottom
  const lit = [
    '012456',
    '25',
    '02346',
    '02356',
    '1235',
    '01356',
    '013456',
    '025',
    '0123456',
    '012356',
  ][n]!;
  for (const k of lit) {
    const [x, up, wide] = [
      [0, 1, true],
      [0.5, 0.5, false],
      [-0.5, 0.5, false],
      [0, 0, true],
      [0.5, -0.5, false],
      [-0.5, -0.5, false],
      [0, -1, true],
    ][Number(k)] as [number, number, boolean];
    s.box(
      size * (wide ? 1.2 : 0.24),
      0.02,
      size * (wide ? 0.24 : 1.1),
      color,
      x * size,
      y,
      z + up * size,
    );
  }
}

export function racerBody({ main, accent, number, kind }: Livery): Sculpt {
  const s = sculpt();
  if (kind === 'formula') {
    s.box(0.42, 0.2, 1.5, main, 0, 0.3, -0.12)
      .add(cone(), main, 0, 0.27, 0.8, [Math.PI / 2, 0, 0], [1, 1, 0.75])
      .box(0.98, 0.06, 0.24, accent, 0, 0.16, 0.92)
      .box(0.26, 0.2, 0.7, accent, -0.32, 0.28, -0.12)
      .box(0.26, 0.2, 0.7, accent, 0.32, 0.28, -0.12)
      .ball(0.22, main, 0, 0.46, -0.45, [0.9, 1, 1.5], 8)
      // The wing at the back.
      .box(0.92, 0.05, 0.3, accent, 0, 0.78, -0.88)
      .box(0.05, 0.3, 0.32, main, -0.45, 0.7, -0.88)
      .box(0.05, 0.3, 0.32, main, 0.45, 0.7, -0.88)
      .box(0.1, 0.4, 0.12, DARK, 0, 0.56, -0.85)
      // The driver.
      .ball(0.2, accent, 0, 0.58, 0.02, undefined, 9)
      .box(0.3, 0.1, 0.12, GLASS, 0, 0.6, 0.15)
      .eyes(0.13, 0.42, 0.72, 0.15);
    for (const [x, z] of [
      [0.47, 0.62],
      [0.47, -0.6],
    ] as const)
      s.bar([-x, 0.23, z], [x, 0.23, z], 0.035, DARK, 4);
    digit(s, number, 0.085, 0.42, 0.42, 0xffffff);
  } else {
    s.box(0.94, 0.26, 1.9, main, 0, 0.32, 0)
      .box(0.9, 0.1, 0.5, main, 0, 0.45, 0.62, [0.12, 0, 0])
      .box(0.74, 0.3, 0.82, GLASS, 0, 0.6, -0.14)
      .box(0.7, 0.07, 0.62, main, 0, 0.77, -0.16)
      .box(0.24, 0.02, 1.92, accent, 0, 0.462, 0)
      .box(0.22, 0.02, 0.62, accent, 0, 0.812, -0.16)
      .box(1, 0.05, 0.3, accent, 0, 0.86, -0.88)
      .box(0.07, 0.36, 0.14, DARK, -0.34, 0.66, -0.86)
      .box(0.07, 0.36, 0.14, DARK, 0.34, 0.66, -0.86)
      .box(0.98, 0.06, 0.16, accent, 0, 0.17, 0.94)
      .eyes(0.15, 0.5, 0.92, 0.26);
    digit(s, number, 0.13, 0.83, -0.16, DARK);
  }
  // Where the flames come from.
  for (const x of [-0.16, 0.16])
    s.tube(0.06, 0.06, 0.14, 0xb9c3cf, x, 0.27, -1, [Math.PI / 2, 0, 0], 6);
  return s;
}
const cone = () => new THREE.CylinderGeometry(0.09, 0.22, 0.55, 8);

export const racerWheel = (r: number, color: number): Sculpt =>
  sculpt()
    .tube(r, r, 0.2, DARK, 0, 0, 0, [0, 0, Math.PI / 2], 10)
    .tube(r * 0.55, r * 0.55, 0.22, color, 0, 0, 0, [0, 0, Math.PI / 2], 5);

export const flame = (): Sculpt => {
  const s = sculpt();
  for (const x of [-0.16, 0.16])
    s.cone(0.13, 0.75, 0xff7a2f, x, 0, -0.36, [-Math.PI / 2, 0, 0], 6).cone(
      0.075,
      0.5,
      0xffe14d,
      x,
      0.03,
      -0.24,
      [-Math.PI / 2, 0, 0],
      5,
    );
  return s;
};

const SKINS = [0xffd9b8, 0xc98a5a, 0xf6c39a, 0xa66a42] as const;
const SHIRTS = [0xf2545b, 0xffd23f, 0x3d8bfd, 0x3ddc84, 0x9b5de5, 0xff9248, 0xffffff] as const;
/** Somebody in the audience, seen from the front, with both arms up or not. */
export function fan(s: Sculpt, seed: number, x: number, y: number, z: number): void {
  const shirt = SHIRTS[(seed * 5 + 2) % SHIRTS.length]!;
  const skin = SKINS[seed % SKINS.length]!;
  s.tube(0.1, 0.15, 0.32, shirt, x, y + 0.16, z, undefined, 6)
    .ball(0.13, skin, x, y + 0.42, z, undefined, 7)
    .dome(0.14, SHIRTS[(seed * 3) % SHIRTS.length]!, x, y + 0.45, z, 0.5, undefined, 6);
  if (seed % 3 === 0)
    for (const side of [-1, 1])
      s.bar([x + side * 0.1, y + 0.27, z], [x + side * 0.22, y + 0.56, z + 0.05], 0.035, shirt, 4);
}

/** Mechanics and marshals: a suit in one color and a cap. */
export const crew = (color: number, seed: number): Sculpt =>
  sculpt()
    .box(0.1, 0.24, 0.12, color, -0.07, 0.12, 0)
    .box(0.1, 0.24, 0.12, color, 0.07, 0.12, 0)
    .tube(0.11, 0.15, 0.34, color, 0, 0.4, 0, undefined, 7)
    .box(0.24, 0.05, 0.2, 0xffffff, 0, 0.36, 0)
    .ball(0.15, SKINS[seed % SKINS.length]!, 0, 0.7, 0, undefined, 8)
    .dome(0.165, color, 0, 0.73, 0, 0.5, undefined, 7)
    .box(0.2, 0.03, 0.12, color, 0, 0.75, 0.16)
    .dot(0.022, 0x2b2430, -0.055, 0.7, 0.145)
    .dot(0.022, 0x2b2430, 0.055, 0.7, 0.145)
    .bar([-0.13, 0.52, 0], [-0.2, 0.32, 0.1], 0.04, color, 4)
    .bar([0.13, 0.52, 0], [0.2, 0.32, 0.1], 0.04, color, 4);

/** Black and white, on a stick that is held at the origin. */
export const checkeredFlag = (): Sculpt => {
  const s = sculpt().bar([0, 0, 0], [0, 0.95, 0], 0.022, 0xb07a4a, 4);
  for (let i = 0; i < 4; i++)
    for (let k = 0; k < 3; k++)
      s.box(0.15, 0.15, 0.02, (i + k) % 2 ? 0xffffff : DARK, 0.09 + i * 0.15, 0.56 + k * 0.15, 0);
  return s;
};

/** Winners: a tortoise, a hare and a snail. */
export function winner(kind: number): Sculpt {
  const s = sculpt();
  if (kind === 0)
    return s
      .dome(0.3, 0x4fae58, 0, 0.14, -0.05, 0.5, undefined, 9)
      .dome(0.2, 0xffd23f, 0, 0.27, -0.05, 0.4, undefined, 7)
      .box(0.5, 0.1, 0.5, 0x9ad66a, 0, 0.1, -0.02)
      .ball(0.16, 0x9ad66a, 0, 0.42, 0.27, undefined, 8)
      .eyes(0.055, 0.47, 0.4, 0.075);
  if (kind === 1)
    return s
      .ball(0.2, 0xd9c7b0, 0, 0.2, 0, [1, 1.15, 0.9], 8)
      .ball(0.16, 0xd9c7b0, 0, 0.5, 0.04, undefined, 8)
      .bar([-0.07, 0.6, 0], [-0.12, 0.92, -0.03], 0.045, 0xd9c7b0, 5)
      .bar([0.07, 0.6, 0], [0.12, 0.92, -0.03], 0.045, 0xd9c7b0, 5)
      .dot(0.035, 0xff6f91, 0, 0.48, 0.2)
      .eyes(0.05, 0.54, 0.17, 0.07);
  return s
    .bar([0, 0.08, -0.3], [0, 0.08, 0.24], 0.09, 0xffc58a, 6)
    .ball(0.22, 0xff6f91, 0, 0.26, -0.08, [0.7, 1, 1], 9)
    .ball(0.12, 0xffd23f, 0, 0.26, -0.08, [1.35, 1, 1], 7)
    .ball(0.12, 0xffc58a, 0, 0.24, 0.27, undefined, 7)
    .bar([-0.05, 0.3, 0.28], [-0.08, 0.5, 0.3], 0.02, 0xffc58a, 4)
    .bar([0.05, 0.3, 0.28], [0.08, 0.5, 0.3], 0.02, 0xffc58a, 4)
    .ball(0.05, 0xffffff, -0.08, 0.52, 0.31, undefined, 6)
    .ball(0.05, 0xffffff, 0.08, 0.52, 0.31, undefined, 6)
    .dot(0.026, 0x2b2430, -0.08, 0.52, 0.36)
    .dot(0.026, 0x2b2430, 0.08, 0.52, 0.36);
}

export const tyres = (seed: number): Sculpt => {
  const s = sculpt();
  for (let i = 0; i < 3; i++)
    for (let k = 0; k < 3; k++)
      s.tube(
        0.24,
        0.24,
        0.16,
        (i + k + seed) % 2 ? 0xf2545b : 0xffffff,
        (i - 1) * 0.5,
        0.08 + k * 0.17,
        0,
        undefined,
        9,
      );
  return s;
};
