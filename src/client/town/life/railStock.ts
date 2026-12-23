import * as THREE from 'three';
import { BRIGHT, PALETTE } from './common.ts';
import { sculpt, type Sculpt } from './sculpt.ts';

/** Engines and wagons for the rail yard. They look towards +z; y = 0 is the top of the rails. */
const UNDER = 0x4a4658;
const EYE = 0x2b2430;

function wheels(s: Sculpt, places: readonly number[], r = 0.17, color = 0x8a879c): void {
  for (const z of places)
    for (const x of [-0.35, 0.35]) s.tube(r, r, 0.07, color, x, r, z, [0, 0, Math.PI / 2], 8);
}

function buffers(s: Sculpt, half: number): void {
  for (const way of [-1, 1])
    for (const x of [-0.24, 0.24])
      s.tube(
        0.07,
        0.05,
        0.12,
        0x6d6a80,
        x,
        0.32,
        way * (half + 0.02),
        [way * (Math.PI / 2), 0, 0],
        6,
      );
}

function eyes(s: Sculpt, y: number, z: number, apart: number, r: number): void {
  for (const x of [-apart, apart]) {
    s.ball(r, 0xffffff, x, y, z, [1, 1.2, 0.5], 7);
    s.dot(r * 0.5, EYE, x * 0.9, y, z + r * 0.5, [1, 1.3, 0.6]);
  }
}

const smile = (s: Sculpt, r: number, y: number, z: number, color = 0xffffff) =>
  s.add(new THREE.TorusGeometry(r, r * 0.16, 4, 7, Math.PI * 0.8), color, 0, y, z, [
    0,
    0,
    Math.PI * 1.1,
  ]);

export const OLD_ENGINE = 2.5;
/** Grandpa: green and gold, with a tall chimney and a white moustache. */
export function oldEngine(): Sculpt {
  const green = 0x1f7a5c;
  const gold = 0xf2c14e;
  const s = sculpt()
    .box(0.76, 0.14, 2.4, 0x7c2b3a, 0, 0.36, 0)
    .tube(0.31, 0.31, 1.35, green, 0, 0.8, 0.4, [Math.PI / 2, 0, 0], 12)
    .tube(0.33, 0.33, 0.07, gold, 0, 0.8, -0.1, [Math.PI / 2, 0, 0], 12)
    .tube(0.33, 0.33, 0.07, gold, 0, 0.8, 0.5, [Math.PI / 2, 0, 0], 12)
    .tube(0.3, 0.34, 0.1, 0x33313f, 0, 0.8, 1.09, [Math.PI / 2, 0, 0], 12)
    .tube(0.1, 0.12, 0.6, 0x33313f, 0, 1.35, 0.84, undefined, 9)
    .tube(0.21, 0.1, 0.2, 0x33313f, 0, 1.7, 0.84, undefined, 9)
    .tube(0.215, 0.215, 0.05, gold, 0, 1.8, 0.84, undefined, 9)
    .dome(0.17, gold, 0, 1.06, 0.22, 0.5, undefined, 9)
    // An open cab with a round roof.
    .box(0.84, 0.5, 0.7, green, 0, 0.68, -0.68)
    .box(0.8, 0.05, 0.05, gold, 0, 0.95, -0.33)
    .box(0.98, 0.07, 1.0, 0x7c2b3a, 0, 1.36, -0.68)
    .add(
      new THREE.CylinderGeometry(0.47, 0.47, 0.94, 12).rotateX(Math.PI / 2),
      0x9c3b4c,
      0,
      1.38,
      -0.68,
      [0, 0, 0],
      [1, 0.36, 1],
    );
  for (const x of [-0.38, 0.38])
    for (const z of [-0.38, -0.98]) s.box(0.06, 0.5, 0.06, green, x, 1.1, z);
  s.box(0.6, 0.3, 0.3, 0x33313f, 0, 0.62, -1.08);
  eyes(s, 0.92, 1.13, 0.13, 0.095);
  s.ball(0.055, 0xff9d8a, 0, 0.8, 1.17, undefined, 6);
  for (const x of [-0.1, 0.1]) s.ball(0.1, 0xffffff, x, 0.7, 1.13, [1.25, 0.6, 0.6], 6);
  wheels(s, [0.78, -0.92], 0.17, gold);
  wheels(s, [0.28, -0.32], 0.29, 0xd8434e);
  for (const x of [-0.41, 0.41]) s.box(0.04, 0.06, 0.8, 0xd9dce6, x, 0.32, 0);
  buffers(s, 1.2);
  return s;
}

export const SHUNTER = 1.6;
/** Small, orange and busy. */
export function shunter(): Sculpt {
  const orange = 0xff8a1f;
  const s = sculpt()
    .box(0.84, 0.18, 1.55, 0x3f4a6b, 0, 0.36, 0)
    .box(0.62, 0.48, 0.85, orange, 0, 0.68, 0.28)
    .box(0.66, 0.06, 0.89, 0xffd23f, 0, 0.94, 0.28)
    .box(0.8, 0.95, 0.52, orange, 0, 0.92, -0.42)
    .box(0.84, 0.32, 0.4, 0x2a3042, 0, 1.13, -0.42)
    .box(0.62, 0.32, 0.56, 0x2a3042, 0, 1.13, -0.42)
    .box(0.94, 0.09, 0.66, 0xffffff, 0, 1.43, -0.42)
    .tube(0.05, 0.05, 0.3, 0x3f4a6b, 0.16, 1.08, 0.5, undefined, 6)
    .ball(0.09, 0xffc21f, 0, 1.52, -0.42, undefined, 6);
  for (const x of [-0.27, 0, 0.27]) s.box(0.12, 0.1, 0.02, 0xffd23f, x, 0.37, 0.785, [0, 0, 0.6]);
  eyes(s, 0.78, 0.71, 0.16, 0.1);
  smile(s, 0.11, 0.62, 0.71);
  wheels(s, [-0.45, 0.45], 0.19, 0xffd23f);
  buffers(s, 0.78);
  return s;
}

export const PLOUGH = 1.95;
/** Yellow, with a big blade. */
export function snowPlough(): Sculpt {
  const yellow = 0xffc928;
  const s = sculpt()
    .box(0.84, 0.16, 1.5, UNDER, 0, 0.34, -0.2)
    .box(0.84, 0.78, 1.2, yellow, 0, 0.8, -0.35)
    .box(0.88, 0.3, 0.8, 0x2a3042, 0, 0.98, -0.3)
    .box(0.62, 0.3, 1.24, 0x2a3042, 0, 0.98, -0.35)
    .box(0.94, 0.09, 1.34, 0xffffff, 0, 1.23, -0.35)
    .ball(0.09, 0xff8a1f, 0, 1.32, -0.1, undefined, 6);
  for (const x of [-0.3, 0, 0.3]) s.box(0.12, 0.14, 0.02, 0x4a4658, x, 0.52, 0.262, [0, 0, 0.6]);
  // Two curved halves that meet in the middle, and what is left of the last snow.
  for (const side of [-1, 1]) {
    s.box(0.62, 0.62, 0.07, 0x3d8bfd, side * 0.25, 0.38, 0.62, [-0.2, side * 0.72, 0]);
    s.box(0.62, 0.07, 0.09, 0xffffff, side * 0.25, 0.7, 0.56, [-0.2, side * 0.72, 0]);
    s.ball(0.16, 0xffffff, side * 0.42, 0.1, 0.72, [1.2, 0.8, 1], 6);
  }
  s.ball(0.19, 0xffffff, 0.12, 0.72, 0.62, [1.3, 0.6, 0.8], 6);
  wheels(s, [-0.7, 0.05]);
  return s;
}

export const WAGON = 1.7;
export type Load = 'fruit' | 'duck' | 'cars' | 'logs' | 'animals';

export function wagon(load: Load): Sculpt {
  const s = sculpt().box(0.74, 0.12, 1.62, UNDER, 0, 0.34, 0);
  wheels(s, [-0.5, 0.5]);
  buffers(s, 0.8);
  const crate = (color: number, h = 0.34) => {
    s.box(0.86, h, 1.6, color, 0, 0.4 + h / 2, 0);
    s.box(0.92, 0.07, 1.66, 0xffffff, 0, 0.4 + h, 0);
  };
  if (load === 'fruit') {
    crate(PALETTE.teal);
    // Fruit as big as a person.
    s.ball(0.31, PALETTE.red, 0, 0.98, 0.45, [1, 1.05, 1], 9)
      .ball(0.12, PALETTE.leaf, 0.08, 1.33, 0.45, [1.2, 0.4, 0.7], 5)
      .ball(0.3, 0xff9a2e, 0.05, 0.96, -0.15, undefined, 9)
      .ball(0.3, 0x8bd450, -0.03, 0.96, -0.62, [0.95, 1, 0.9], 8)
      .bar([0, 1.22, -0.62], [0.03, 1.38, -0.62], 0.025, PALETTE.wood, 4);
  } else if (load === 'duck') {
    // A bath toy on its way to somebody with a very big bath.
    s.box(0.86, 0.14, 1.6, 0x5cc8f2, 0, 0.46, 0)
      .ball(0.44, PALETTE.yellow, 0, 0.86, -0.12, [0.95, 0.8, 1.25], 10)
      .ball(0.3, PALETTE.yellow, 0, 1.36, 0.22, undefined, 9)
      .ball(0.13, 0xff8a1f, 0, 1.3, 0.52, [1.2, 0.5, 1], 6)
      .cone(0.16, 0.34, PALETTE.yellow, 0, 1.05, -0.68, [-0.9, 0, 0], 6);
    for (const x of [-0.2, 0.2]) s.dot(0.055, EYE, x, 1.43, 0.43);
    for (const x of [-0.41, 0.41]) s.ball(0.24, 0xffc21f, x, 0.9, -0.2, [0.3, 0.7, 1.2], 6);
  } else if (load === 'cars') {
    // Brand new little cars.
    s.box(0.86, 0.08, 1.62, PALETTE.purple, 0, 0.44, 0);
    for (const [i, z] of [0.4, -0.4].entries()) {
      const paint = [PALETTE.pink, PALETTE.green][i]!;
      s.box(0.52, 0.2, 0.68, paint, 0, 0.68, z)
        .box(0.46, 0.18, 0.36, 0x2a3042, 0, 0.86, z - 0.04)
        .box(0.44, 0.05, 0.34, paint, 0, 0.97, z - 0.04);
      for (const x of [-0.26, 0.26])
        for (const dz of [-0.2, 0.2])
          s.tube(0.1, 0.1, 0.07, EYE, x, 0.58, z + dz, [0, 0, Math.PI / 2], 7);
      for (const x of [-0.16, 0.16]) s.dot(0.055, 0xfffbe0, x, 0.7, z + 0.35);
    }
  } else if (load === 'logs') {
    s.box(0.86, 0.08, 1.62, 0x2f8f83, 0, 0.44, 0);
    for (const [x, y] of [
      [-0.27, 0.62],
      [0, 0.62],
      [0.27, 0.62],
      [-0.135, 0.85],
      [0.135, 0.85],
      [0, 1.08],
    ] as const) {
      s.tube(0.135, 0.135, 1.5, 0xa9744a, x, y, 0, [Math.PI / 2, 0, 0], 7);
      for (const z of [-0.755, 0.755])
        s.add(new THREE.CircleGeometry(0.1, 7).rotateY(z < 0 ? Math.PI : 0), 0xf3d3a0, x, y, z);
    }
    for (const x of [-0.42, 0.42])
      for (const z of [-0.5, 0.5]) s.box(0.05, 0.62, 0.06, UNDER, x, 0.74, z);
  } else {
    // A stable on wheels: three friends look over the side.
    crate(0xc2553b, 0.42);
    for (const x of [-0.4, 0.4])
      for (const z of [-0.76, 0.76]) s.box(0.06, 0.8, 0.06, 0x8a5a36, x, 1.1, z);
    s.box(0.96, 0.08, 1.72, 0xffe08a, 0, 1.62, 0);
    s.box(0.9, 0.08, 1.5, 0xffd257, 0, 0.88, 0);
  }
  return s;
}

/** Cow, pig and sheep, looking out over +x or -x. They bob on their own. */
export function passenger(kind: 0 | 1 | 2): Sculpt {
  const s = sculpt();
  const skin = [0xffffff, 0xff9fb6, 0xfff8ea][kind]!;
  s.ball(0.25, kind === 2 ? 0xfff8ea : skin, 0, 0, -0.12, undefined, 8);
  s.ball(0.19, kind === 2 ? 0x5a4a52 : skin, 0, 0.2, 0.1, [1, 1.05, 1], 8);
  const ear = [0x4a4150, 0xff86a3, 0x5a4a52][kind]!;
  for (const x of [-0.19, 0.19]) s.ball(0.075, ear, x, 0.3, 0.06, [1.3, 0.7, 0.6], 5);
  if (kind < 2) s.ball(0.12, kind ? 0xff7f9d : 0xffb9c4, 0, 0.13, 0.25, [1.15, 0.8, 0.7], 7);
  if (kind === 0) {
    s.ball(0.1, 0x4a4150, 0.1, 0.3, 0.17, [1, 1.1, 0.6], 6);
    for (const x of [-0.08, 0.08]) s.cone(0.03, 0.12, 0xf3e0b0, x, 0.42, 0.08, undefined, 5);
  }
  if (kind === 2)
    for (const x of [-0.09, 0, 0.09]) s.ball(0.09, 0xfff8ea, x, 0.38, 0.04, undefined, 5);
  for (const x of [-0.08, 0.08]) {
    s.dot(0.042, 0xffffff, x, 0.24, 0.265);
    s.dot(0.028, EYE, x, 0.24, 0.29);
  }
  return s;
}

export const WASH = 0.8;
/** The arch of the train wash, over the track. */
export function washArch(): Sculpt {
  const s = sculpt();
  for (const x of [-0.85, 0.85]) s.box(0.22, 1.75, WASH, 0x3aa7e8, x, 0.72, 0);
  s.box(1.94, 0.24, WASH + 0.1, 0xffffff, 0, 1.72, 0);
  s.box(1.96, 0.1, WASH + 0.12, 0x3aa7e8, 0, 1.64, 0);
  // Drops on the front and on the roof, to show what it is for.
  for (const x of [-0.5, 0, 0.5]) {
    s.ball(0.1, 0x8fe0ff, x, 1.93, 0, undefined, 6);
    s.cone(0.085, 0.16, 0x8fe0ff, x, 2.04, 0, undefined, 6);
  }
  return s;
}

/** An upright roller with soft stripes. */
export function brush(): Sculpt {
  const s = sculpt();
  for (let i = 0; i < 6; i++) {
    const turn = (i / 6) * Math.PI * 2;
    s.box(
      0.05,
      1.25,
      0.2,
      i % 2 ? BRIGHT[6]! : 0xffffff,
      Math.sin(turn) * 0.09,
      0,
      Math.cos(turn) * 0.09,
      [0, turn, 0],
    );
  }
  return s;
}
