import * as THREE from 'three';
import { GRIM } from '../scenery/spooky.ts';
import type { Costume } from './person.ts';
import type { CarPlan } from './railConsist.ts';
import { sculpt, type Sculpt } from './sculpt.ts';

/** Shapes for the Halloween neighborhood: bones, sheets and pumpkins, all of them friendly. */
const { bone: BONE, pumpkin: PUMPKIN, stalk: STALK, candle: CANDLE } = GRIM;
const DARK = 0x2b2438;
const PURPLE = 0x7a4fc0;

/** A head of this size around the origin, with big round eye sockets and a grin. */
export function skull(r: number): Sculpt {
  const s = sculpt()
    .ball(r, BONE, 0, r * 0.12, 0, [1, 0.98, 1], 10)
    .box(r * 1.1, r * 0.5, r * 0.8, BONE, 0, -r * 0.72, r * 0.36);
  for (const side of [-1, 1]) {
    s.ball(r * 0.31, DARK, side * r * 0.4, r * 0.08, r * 0.82, [1, 1.1, 0.5], 8);
    s.dot(r * 0.13, 0xffffff, side * r * 0.4 + r * 0.06, r * 0.14, r * 0.99);
  }
  s.dot(r * 0.13, DARK, 0, -r * 0.3, r * 0.95, [0.8, 1.2, 0.5]);
  for (const x of [-0.3, 0, 0.3]) s.box(r * 0.06, r * 0.3, 0.02, DARK, x * r, -r * 0.76, r * 0.77);
  s.box(r * 0.95, r * 0.06, 0.02, DARK, 0, -r * 0.7, r * 0.77);
  return s;
}

/** A long bone with knuckles, from one point to another. */
function longBone(
  s: Sculpt,
  a: [number, number, number],
  b: [number, number, number],
  r: number,
): Sculpt {
  s.bar(a, b, r, BONE);
  for (const p of [a, b]) s.ball(r * 1.8, BONE, ...p, undefined, 5);
  return s;
}

export const HEAD_HEIGHT = 0.79;
/** The skull is a part of its own, because it comes off. */
export const skeletonCostume = (): Costume => {
  const body = sculpt()
    .tube(0.035, 0.035, 0.42, BONE, 0, 0.42, 0, undefined, 5)
    .ball(0.1, BONE, 0, 0.27, 0, [1.25, 0.6, 0.8], 7);
  for (const [i, w] of [0.115, 0.13, 0.12].entries())
    body.ring(w, 0.026, BONE, 0, 0.37 + i * 0.075, 0, [Math.PI / 2, 0, 0], 9);
  return {
    body,
    leg: () =>
      longBone(sculpt(), [0, 0, 0], [0, -0.18, 0], 0.025).box(
        0.08,
        0.05,
        0.15,
        BONE,
        0,
        -0.215,
        0.03,
      ),
    arm: () =>
      longBone(sculpt(), [0, 0, 0], [0, -0.2, 0], 0.022).ball(
        0.045,
        BONE,
        0,
        -0.24,
        0,
        undefined,
        5,
      ),
  };
};

/** Green, sleepy and in need of a tailor. */
export function zombieCostume(i: number): Costume {
  const skin = [0x9cc97a, 0x86bf8f, 0xaac46a][i % 3]!;
  const shirt = [0x6d5a8c, 0x8a6a4a, 0x4f7487][i % 3]!;
  const trousers = [0x4a5568, 0x3f4a6b, 0x5a4a52][i % 3]!;
  const r = 0.2;
  const head = sculpt()
    .ball(r, skin, 0, 0, 0, [1, 1.08, 1], 9)
    .dome(r * 1.06, 0x3a4438, 0, r * 0.1, -r * 0.1, 0.4, [-0.5, 0, 0.12], 7)
    // One eye is wide awake, the other one is not.
    .ball(r * 0.34, 0xffffff, -r * 0.4, r * 0.12, r * 0.76, [1, 1, 0.6], 8)
    .ball(r * 0.23, 0xffffff, r * 0.4, r * 0.08, r * 0.82, [1, 1, 0.6], 8)
    .dot(r * 0.13, DARK, -r * 0.36, r * 0.1, r * 0.98)
    .dot(r * 0.1, DARK, r * 0.42, r * 0.02, r * 0.98)
    .ball(r * 0.26, DARK, 0, -r * 0.45, r * 0.8, [1.2, 0.6, 0.4], 7)
    .box(r * 0.16, r * 0.14, 0.02, BONE, r * 0.08, -r * 0.36, r * 0.93)
    .box(r * 0.5, 0.012, 0.02, 0x4c6b45, r * 0.1, r * 0.55, r * 0.86, [-0.5, 0, 0.3]);
  for (const k of [-1, 0, 1])
    head.cone(0.03, 0.09, 0x3a4438, k * 0.07, r * 1.05, -0.02, [0, 0, -k * 0.5], 4);
  const body = sculpt()
    .tube(0.105, 0.155, 0.32, shirt, 0, 0.43, 0, undefined, 8, true)
    .tube(0.158, 0.13, 0.1, trousers, 0, 0.235, 0, undefined, 7, true)
    // A patch, and a shirt that has seen better centuries.
    .box(0.09, 0.09, 0.02, 0xd9b45a, 0.05, 0.38, 0.135, [-0.15, 0.2, 0.2])
    .attach(head, 0, 0.555 + r * 0.92, 0.02, [-0.32, 0, 0.12]);
  for (const a of [0, 1.3, 2.4, 3.6, 4.9])
    body.cone(0.035, 0.09, shirt, Math.sin(a) * 0.15, 0.25, Math.cos(a) * 0.15, [Math.PI, 0, 0], 3);
  return {
    body,
    leg: () =>
      sculpt()
        .tube(0.062, 0.05, 0.2, trousers, 0, -0.1, 0, undefined, 5, true)
        .ball(0.07, skin, 0, -0.205, 0.03, [0.9, 0.6, 1.4], 5),
    arm: () =>
      sculpt()
        .tube(0.055, 0.05, 0.11, shirt, 0, -0.05, 0, undefined, 5, true)
        .tube(0.036, 0.034, 0.14, skin, 0, -0.16, 0, undefined, 5, true)
        .ball(0.052, skin, 0, -0.24, 0, undefined, 4),
  };
}

/** A sheet with eyes; it floats, so it has no feet. */
export function ghostShape(tint = 0xf4f7ff): Sculpt {
  const s = sculpt()
    .dome(0.32, tint, 0, 0.5, 0, 0.5, undefined, 11)
    .tube(0.32, 0.38, 0.42, tint, 0, 0.29, 0, undefined, 11, true)
    .ball(0.12, tint, -0.33, 0.42, 0.1, [1.3, 0.8, 0.9], 6)
    .ball(0.12, tint, 0.33, 0.42, 0.1, [1.3, 0.8, 0.9], 6);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    s.cone(0.16, 0.22, tint, Math.sin(a) * 0.25, 0.01, Math.cos(a) * 0.25, [Math.PI, 0, 0], 5);
  }
  for (const side of [-1, 1]) {
    s.ball(0.075, DARK, side * 0.115, 0.57, 0.27, [1, 1.4, 0.5], 8);
    s.dot(0.025, 0xffffff, side * 0.115 + 0.02, 0.61, 0.315);
    s.dot(0.05, 0xffa9c0, side * 0.2, 0.44, 0.29, [1, 0.6, 0.5]);
  }
  s.ball(0.055, DARK, 0, 0.41, 0.335, [1, 1.25, 0.5], 7);
  return s;
}

/** Sits with its tail to the back; the tail is separate. */
export function spookyCat(): Sculpt {
  const fur = 0x4c4468;
  const s = sculpt()
    .ball(0.19, fur, 0, 0.17, -0.04, [0.9, 1, 1.15], 8)
    .ball(0.17, fur, 0, 0.43, 0.08, [1.12, 0.95, 0.95], 9)
    .ball(0.05, fur, -0.08, 0.05, 0.14, undefined, 5)
    .ball(0.05, fur, 0.08, 0.05, 0.14, undefined, 5)
    .dot(0.022, 0xff9db5, 0, 0.41, 0.245)
    .tube(0.115, 0.125, 0.045, PUMPKIN, 0, 0.3, 0.05, [0.25, 0, 0], 8)
    .ball(0.035, CANDLE, 0, 0.28, 0.17, undefined, 5);
  for (const side of [-1, 1]) {
    s.cone(0.075, 0.16, fur, side * 0.1, 0.6, 0.06, [0, 0, -side * 0.22], 4);
    s.ball(0.055, 0xc9ff5c, side * 0.075, 0.46, 0.215, [1, 1.1, 0.6], 7);
    s.dot(0.03, 0x17131f, side * 0.075, 0.46, 0.25, [0.5, 1.4, 0.6]);
    s.bar([side * 0.05, 0.4, 0.23], [side * 0.22, 0.42, 0.2], 0.007, 0xe9e4f2, 3);
  }
  return s;
}
export const catTail = () =>
  sculpt()
    .bar([0, 0, 0], [0, 0.2, -0.12], 0.034, 0x4c4468)
    .bar([0, 0.2, -0.12], [0, 0.42, -0.06], 0.03, 0x4c4468)
    .ball(0.04, 0xf4f0ff, 0, 0.43, -0.05, undefined, 5);

export function batShape(): Sculpt {
  const s = sculpt().ball(0.1, 0x3b3155, 0, 0, 0, [1, 1.1, 1], 7);
  for (const side of [-1, 1]) {
    s.cone(0.035, 0.08, 0x3b3155, side * 0.05, 0.12, 0, undefined, 4);
    s.dot(0.024, 0xffffff, side * 0.04, 0.03, 0.09);
  }
  return s;
}
export function batWing(side: -1 | 1): Sculpt {
  const shape = new THREE.Shape()
    .moveTo(0, 0.05)
    .lineTo(0.2, 0.13)
    .lineTo(0.36, 0.02)
    .lineTo(0.26, -0.03)
    .lineTo(0.2, -0.09)
    .lineTo(0.13, -0.04)
    .lineTo(0, -0.07);
  const g = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
  return sculpt().add(g, 0x54467a, side * 0.05, 0, 0, undefined, [side, 1, 1]);
}

/** Pumpkin with ribs around the origin, squashed a bit, and a carved face that looks to +z. */
export function lantern(s: Sculpt, r: number, y = 0, z = 0, big = false): Sculpt {
  const ribs = big ? 9 : 7;
  for (let i = 0; i < ribs; i++) {
    const a = (i / ribs) * Math.PI * 2;
    s.ball(
      r * 0.6,
      i % 2 ? PUMPKIN : 0xf57a1a,
      Math.sin(a) * r * 0.5,
      y,
      z + Math.cos(a) * r * 0.5,
      [0.95, 1.36, 0.95],
      big ? 8 : 6,
    );
  }
  s.tube(r * 0.09, r * 0.15, r * 0.42, STALK, 0, y + r * 0.95, z, [0, 0, 0.2], 6);
  const front = z + r * 1.03;
  const cut = (points: [number, number][], out = 0) => {
    const shape = new THREE.Shape(points.map(([u, v]) => new THREE.Vector2(u * r, v * r)));
    s.add(
      new THREE.ExtrudeGeometry(shape, { depth: r * 0.1, bevelEnabled: false }),
      CANDLE,
      0,
      y,
      front - r * 0.02 + out * r,
    );
  };
  for (const side of [-1, 1] as const)
    cut(
      [
        [side * 0.14, 0.12],
        [side * 0.52, 0.14],
        [side * 0.36, 0.5],
      ],
      -0.06,
    );
  cut([
    [-0.07, -0.02],
    [0.07, -0.02],
    [0, 0.12],
  ]);
  cut(
    [
      [-0.55, -0.12],
      [-0.3, -0.26],
      [-0.16, -0.26],
      [-0.12, -0.14],
      [0, -0.14],
      [0.04, -0.28],
      [0.3, -0.26],
      [0.55, -0.12],
      [0.38, -0.44],
      [0.14, -0.55],
      [-0.14, -0.55],
      [-0.38, -0.44],
    ],
    -0.05,
  );
  return s;
}

function witchHat(s: Sculpt, r: number, y: number, z: number, color = 0x4a3a78): Sculpt {
  return s
    .tube(r * 1.7, r * 1.75, r * 0.14, color, 0, y, z, [-0.18, 0, 0], 11)
    .cone(r * 1.02, r * 1.5, color, 0, y + r * 0.78, z - r * 0.14, [-0.18, 0, 0], 9)
    .cone(r * 0.4, r * 0.8, color, r * 0.12, y + r * 1.66, z - r * 0.42, [-0.75, 0, -0.35], 7)
    .tube(
      r * 0.98,
      r * 1.03,
      r * 0.24,
      PUMPKIN,
      0,
      y + r * 0.2,
      z - r * 0.04,
      [-0.18, 0, 0],
      9,
      true,
    );
}

/** On her broom, 1.8 long, looking to +z. */
export function witchShape(i: number): Sculpt {
  const dress = [0xa06be8, 0x35c2b0, 0xf0609c, 0x5f8df0][i % 4]!;
  const hair = [0xff8a3c, 0xd9d4e8, 0x5cc06a, 0x2f2740][i % 4]!;
  const skin = [0xa9d48a, 0xffd9b8, 0xb97a4c, 0xa9d48a][i % 4]!;
  const s = sculpt()
    .bar([0, 0.3, -0.5], [0, 0.42, 0.92], 0.035, 0xa9744a)
    .cone(0.2, 0.55, 0xe3b04f, 0, 0.28, -0.66, [Math.PI / 2 + 0.05, 0, 0], 8)
    .tube(0.09, 0.09, 0.09, PUMPKIN, 0, 0.3, -0.42, [Math.PI / 2, 0, 0], 7)
    // Her cloak blows behind her.
    .tube(0.11, 0.25, 0.42, dress, 0, 0.58, -0.02, [0.12, 0, 0], 9)
    .cone(0.26, 0.6, dress, 0, 0.56, -0.3, [Math.PI / 2 - 0.35, 0, Math.PI], 7);
  for (const side of [-1, 1]) {
    s.bar([side * 0.12, 0.7, 0], [side * 0.05, 0.45, 0.34], 0.045, dress);
    s.ball(0.055, skin, side * 0.05, 0.44, 0.36, undefined, 5);
    s.bar([side * 0.13, 0.42, 0.06], [side * 0.16, 0.2, 0.18], 0.04, 0x3a3550);
    s.ball(0.065, DARK, side * 0.16, 0.18, 0.23, [0.8, 0.7, 1.5], 5);
  }
  const r = 0.21;
  const head = sculpt().ball(r, skin, 0, 0, 0, undefined, 10);
  for (const side of [-1, 1]) {
    head.ball(r * 0.27, 0xffffff, side * r * 0.4, r * 0.08, r * 0.8, [1, 1.15, 0.6], 8);
    head.dot(r * 0.16, DARK, side * r * 0.37, r * 0.08, r * 0.97, [1, 1.3, 0.6]);
    head.dot(r * 0.17, 0xff9d9d, side * r * 0.66, -r * 0.28, r * 0.72, [1, 0.7, 0.6]);
    head.ball(r * 0.5, hair, side * r * 0.85, -r * 0.35, -r * 0.2, [0.7, 1.5, 0.9], 6);
  }
  head.cone(r * 0.16, r * 0.5, skin, 0, -r * 0.1, r * 1.12, [Math.PI / 2 + 0.25, 0, 0], 5);
  head.add(
    new THREE.TorusGeometry(r * 0.32, r * 0.07, 3, 7, Math.PI),
    0x8c3048,
    0,
    -r * 0.26,
    r * 0.88,
    [0.2, 0, Math.PI],
  );
  head.ball(r * 0.98, hair, 0, -r * 0.1, -r * 0.3, [1, 1.1, 0.9], 7);
  witchHat(head, r, r * 0.62, -r * 0.08, [0x7350c0, 0x2b8f84, 0xa03c78, 0x4460b8][i % 4]);
  return s.attach(head, 0, 0.98, 0.06, [-0.22, 0, 0]);
}

export const BONE_CAR = 2.2;
/** A hot rod of bones, with a skull for a bonnet. Drives to +z. */
export function boneCar(): Sculpt {
  const s = sculpt()
    .box(0.62, 0.12, 1.8, DARK, 0, 0.32, -0.05)
    .box(0.8, 0.22, 0.75, PURPLE, 0, 0.46, -0.42)
    .box(0.8, 0.42, 0.16, PURPLE, 0, 0.72, -0.82);
  // Ribs over the sides, and a spine in the middle.
  for (let i = 0; i < 5; i++)
    for (const side of [-1, 1]) {
      const z = 0.38 - i * 0.24;
      s.bar([0, 0.66 - (i > 1 ? 0.12 : 0), z], [side * 0.4, 0.56, z], 0.032, BONE, 4);
      s.bar([side * 0.4, 0.56, z], [side * 0.36, 0.3, z], 0.032, BONE, 4);
    }
  longBone(s, [-0.42, 0.24, -1.02], [0.42, 0.24, -1.02], 0.05);
  longBone(s, [-0.44, 0.22, 0.98], [0.44, 0.22, 0.98], 0.05);
  s.attach(skull(0.36), 0, 0.68, 0.62, [-0.12, 0, 0]);
  // Two exhausts.
  for (const side of [-1, 1]) {
    s.bar([side * 0.46, 0.4, -0.2], [side * 0.46, 0.78, -1.02], 0.045, 0xb9c3cf);
    s.ball(0.05, PUMPKIN, side * 0.46, 0.8, -1.05, undefined, 5);
  }
  s.ring(0.12, 0.022, BONE, 0, 0.84, -0.12, [-0.5, 0, 0], 9);
  return s;
}
export const boneWheel = () =>
  sculpt()
    .ring(0.22, 0.06, DARK, 0, 0, 0, [0, Math.PI / 2, 0], 11)
    .bar([0, -0.19, 0], [0, 0.19, 0], 0.03, BONE)
    .bar([0, 0, -0.19], [0, 0, 0.19], 0.03, BONE)
    .ball(0.06, BONE, 0, 0, 0, [1.6, 1, 1], 6);

function trainWheels(s: Sculpt, places: readonly number[], r: number, color: number): void {
  for (const z of places)
    for (const x of [-0.35, 0.35]) {
      s.tube(r, r, 0.07, color, x, r, z, [0, 0, Math.PI / 2], 9);
      s.tube(r * 0.45, r * 0.45, 0.09, DARK, x, r, z, [0, 0, Math.PI / 2], 6);
    }
}

function skeletonEngine(): Sculpt {
  const s = sculpt()
    .box(0.72, 0.14, 2.4, DARK, 0, 0.36, 0)
    .tube(0.24, 0.24, 1.3, 0x4a3f66, 0, 0.8, 0.3, [Math.PI / 2, 0, 0], 9)
    // Under a tall hat of smoke.
    .tube(0.07, 0.09, 0.55, BONE, 0, 1.28, 0.42, undefined, 7)
    .ball(0.13, BONE, -0.07, 1.56, 0.42, undefined, 6)
    .ball(0.13, BONE, 0.07, 1.56, 0.42, undefined, 6)
    .box(0.84, 0.46, 0.7, 0x4a3f66, 0, 0.66, -0.75)
    .box(1, 0.08, 1, PURPLE, 0, 1.42, -0.75)
    .box(0.86, 0.1, 0.8, PURPLE, 0, 1.5, -0.75);
  for (let i = 0; i < 5; i++) s.ring(0.33, 0.045, BONE, 0, 0.8, 0.72 - i * 0.24, [0, 0, 0], 12);
  s.bar([0, 1.14, 0.85], [0, 1.14, -0.36], 0.05, BONE);
  for (const x of [-0.38, 0.38])
    for (const z of [-0.44, -1.06]) longBone(s, [x, 0.9, z], [x, 1.36, z], 0.035);
  s.attach(skull(0.46), 0, 0.86, 1.0, [-0.1, 0, 0]);
  trainWheels(s, [0.8, -0.95], 0.17, BONE);
  trainWheels(s, [0.25, -0.38], 0.27, BONE);
  for (const x of [-0.42, 0.42]) longBone(s, [x, 0.28, 0.28], [x, 0.28, -0.4], 0.035);
  // The driver.
  s.attach(skull(0.17), 0, 1.15, -0.5);
  return s;
}

function coffinWagon(lining: number): Sculpt {
  const s = sculpt().box(0.7, 0.12, 1.6, DARK, 0, 0.34, 0);
  trainWheels(s, [-0.5, 0.5], 0.17, BONE);
  const outline = [
    [-0.26, 0.82],
    [0.26, 0.82],
    [0.44, 0.35],
    [0.28, -0.82],
    [-0.28, -0.82],
    [-0.44, 0.35],
  ].map(([x, z]) => new THREE.Vector2(x!, -z!));
  const box = (size: number, h: number, color: number, y: number) =>
    s.add(
      new THREE.ExtrudeGeometry(
        new THREE.Shape(outline.map((p) => p.clone().multiplyScalar(size))),
        {
          depth: h,
          bevelEnabled: false,
        },
      ).rotateX(-Math.PI / 2),
      color,
      0,
      y,
      0,
    );
  box(1, 0.36, 0x8a5a3c, 0.4);
  box(1.05, 0.06, 0xb07a4a, 0.73);
  box(0.86, 0.03, lining, 0.785);
  // Someone woke up for the ride.
  s.tube(0.035, 0.035, 0.3, BONE, 0, 0.92, 0.1, undefined, 5);
  for (const [i, w] of [0.13, 0.15].entries())
    s.ring(w, 0.028, BONE, 0, 0.88 + i * 0.1, 0.1, [Math.PI / 2, 0, 0], 9);
  return s.attach(skull(0.22), 0, 1.24, 0.12, [-0.15, 0.5, 0]);
}
/** Arms that go up when the passenger waves. */
const boneArms = () => {
  const s = sculpt();
  for (const side of [-1, 1])
    longBone(s, [side * 0.14, 1.02, 0.1], [side * 0.38, 1.42, 0.14], 0.028);
  return s;
};

const ENGINE = 2.5;
const WAGON = 1.7;
export const skeletonTrain = (): CarPlan[] => [
  { length: ENGINE, body: skeletonEngine() },
  { length: WAGON, body: coffinWagon(0xd8434e), arms: boneArms() },
  { length: WAGON, body: coffinWagon(0x7a4fc0), arms: boneArms() },
  { length: WAGON, body: coffinWagon(0x3aa77a), arms: boneArms() },
];

function pumpkinEngine(): Sculpt {
  const s = sculpt()
    .box(0.74, 0.14, 2.4, 0x3f6b35, 0, 0.36, 0)
    .tube(0.28, 0.28, 0.8, 0x4f8a42, 0, 0.78, -0.05, [Math.PI / 2, 0, 0], 10)
    .tube(0.09, 0.12, 0.45, STALK, 0, 1.26, -0.02, [0, 0, 0.12], 7)
    .tube(0.19, 0.1, 0.16, STALK, -0.04, 1.53, -0.02, [0, 0, 0.12], 8)
    .box(0.84, 0.5, 0.7, PURPLE, 0, 0.68, -0.78)
    .box(0.98, 0.08, 0.96, 0x4a3a78, 0, 1.36, -0.78);
  for (const x of [-0.38, 0.38])
    for (const z of [-0.48, -1.08]) s.box(0.06, 0.5, 0.06, PURPLE, x, 1.1, z);
  lantern(s, 0.52, 0.88, 0.66, true);
  // A witch drives it.
  const driver = sculpt().ball(0.17, 0xa9d48a, 0, 0, 0, undefined, 8);
  for (const side of [-1, 1]) driver.dot(0.035, DARK, side * 0.065, 0.02, 0.16);
  s.attach(driver, 0, 1.08, -0.62);
  witchHat(s, 0.24, 1.42, -0.78);
  // Curly vines along the sides.
  for (const x of [-0.4, 0.4])
    for (const [i, z] of [0.1, -0.2].entries())
      s.ring(0.1, 0.022, 0x8bc34a, x, 0.52 + i * 0.05, z, [0, Math.PI / 2, 0], 8, 5);
  trainWheels(s, [0.8, -0.98], 0.17, PUMPKIN);
  trainWheels(s, [0.22, -0.42], 0.26, PUMPKIN);
  return s;
}

function pumpkinWagon(kind: number): Sculpt {
  const s = sculpt().box(0.7, 0.12, 1.6, 0x3f6b35, 0, 0.34, 0);
  trainWheels(s, [-0.5, 0.5], 0.17, PUMPKIN);
  s.box(0.86, 0.12, 1.6, PURPLE, 0, 0.46, 0);
  if (kind === 1) {
    // A cauldron full of something that glows.
    s.ball(0.44, 0x37324f, 0, 0.86, 0, [1.05, 0.85, 1.05], 10)
      .tube(0.42, 0.42, 0.09, 0x4d4668, 0, 1.12, 0, undefined, 11)
      .tube(0.36, 0.36, 0.05, 0x8bff6a, 0, 1.16, 0, undefined, 11)
      .bar([0.1, 1.1, 0], [0.42, 1.62, -0.1], 0.035, 0xa9744a);
    for (const [x, z, r] of [
      [-0.12, 0.1, 0.1],
      [0.1, 0.16, 0.07],
      [0, -0.16, 0.08],
    ] as const)
      s.ball(r, 0xb6ff8f, x, 1.2, z, undefined, 6);
    s.eyes(0.1, 0.92, 0.43, 0.14);
    return s;
  }
  // One on each side, so that they look at whoever stands beside the track.
  const side = kind ? -1 : 1;
  s.attach(lantern(sculpt(), 0.36), 0, 0.94, 0.4, [0, side * (Math.PI / 2 - 0.4), 0]);
  s.attach(lantern(sculpt(), 0.32), 0, 0.9, -0.42, [0, side * (0.4 - Math.PI / 2), 0]);
  return s;
}
export const pumpkinTrain = (): CarPlan[] => [
  { length: ENGINE, body: pumpkinEngine() },
  { length: WAGON, body: pumpkinWagon(0) },
  { length: WAGON, body: pumpkinWagon(1) },
  { length: WAGON, body: pumpkinWagon(2) },
];
