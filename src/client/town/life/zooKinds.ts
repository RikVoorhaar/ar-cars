import * as THREE from 'three';
import { sculpt, type Sculpt } from './sculpt.ts';

/** The shapes of the zoo animals, looking along +z with their feet at y = 0. */
export interface Design {
  body: Sculpt;
  head: Sculpt;
  /** Where the head turns, in the body: height and forward. */
  neck: readonly [y: number, z: number];
  /** Eyes in the head, for blinking: sideways, up, forward and radius; `lid` is the skin. */
  eyes: { x: number; y: number; z: number; r: number; lid: number };
  /** Pairs that swing in turn, hanging down from their own origin. */
  legs: readonly { shape: Sculpt; y: number; z: number }[];
  /** Middle of the animal, for fingers. */
  height: number;
  /** How far the head goes down to eat, in radians. */
  graze: number;
  /** Steps per unit of distance; long legs swing slower. */
  stride?: number;
}

const DARK = 0x2b2430;
const WHITE = 0xffffff;
type Triple = readonly [number, number, number];
const FORWARD: Triple = [Math.PI / 2, 0, 0];

export function pair(
  color: number,
  x: number,
  r: number,
  h: number,
  hoof = color,
  sides = 6,
): Sculpt {
  const s = sculpt();
  for (const side of [-1, 1]) {
    s.tube(r, r * 0.9, h, color, side * x, -h / 2, 0, undefined, sides, true);
    s.tube(r * 1.1, r * 1.22, h * 0.22, hoof, side * x, -h * 0.89, r * 0.12, undefined, sides);
  }
  return s;
}

/** Two dark eyes with a glint, big enough to read from far away. */
export function eyes(s: Sculpt, e: Design['eyes']): Sculpt {
  for (const side of [-1, 1]) {
    s.dot(e.r, DARK, side * e.x, e.y, e.z, [0.8, 1.2, 0.8]);
    s.dot(e.r * 0.35, WHITE, side * e.x * 1.04, e.y + e.r * 0.5, e.z + e.r * 0.62);
  }
  return s;
}

export function lids({ x, y, z, r, lid }: Design['eyes']): Sculpt {
  const s = sculpt();
  for (const side of [-1, 1]) s.dot(r * 1.45, lid, side * x, y, z, [0.85, 1.1, 0.85]);
  return s;
}

/**
 * A round body along z out of rings of different colors: stripes without a texture.
 * Each stop is [z, y, radius]; the band up to the next stop has its color.
 */
export function banded(
  s: Sculpt,
  stops: readonly (readonly [number, number, number])[],
  colors: readonly number[],
  sides = 8,
  wide = 1,
): Sculpt {
  const from = new THREE.Vector3();
  const along = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const turn = new THREE.Euler();
  const quaternion = new THREE.Quaternion();
  for (let i = 0; i + 1 < stops.length; i++) {
    const [z, y, r] = stops[i]!;
    const [z2, y2, r2] = stops[i + 1]!;
    from.set(0, y, z);
    along.set(0, y2 - y, z2 - z);
    const length = along.length();
    turn.setFromQuaternion(quaternion.setFromUnitVectors(up, along.divideScalar(length)));
    s.add(
      new THREE.CylinderGeometry(r2, r, length, sides, 1, true),
      colors[i % colors.length]!,
      0,
      (y + y2) / 2,
      (z + z2) / 2,
      [turn.x, turn.y, turn.z],
      [wide, 1, 1],
    );
  }
  return s;
}

const tuft = (s: Sculpt, from: Triple, to: Triple, color: number, end: number, r = 0.025) =>
  s.bar(from, to, r, color, 4).dot(r * 2.6, end, to[0], to[1], to[2], [1, 1.5, 1]);

const GREY = 0x9fb0c8;
export function elephant(calf: boolean): Design {
  const skin = calf ? 0xb3c3da : GREY;
  const e = { x: 0.24, y: 0.1, z: 0.33, r: 0.055, lid: skin };
  const head = eyes(sculpt().ball(0.36, skin, 0, 0.02, 0.1, [0.95, 1, 0.95], 8), e);
  for (const side of [-1, 1]) {
    // Ears like big fans, a bit forward.
    head
      .ball(0.4, skin, side * 0.5, 0.02, -0.02, [0.95, 1.05, 0.16], 8)
      .ball(0.3, 0xf3b8c6, side * 0.5, 0, 0.035, [0.95, 1.05, 0.12], 8);
    if (!calf) head.cone(0.05, 0.42, 0xfffbe9, side * 0.2, -0.24, 0.42, [Math.PI * 0.62, 0, 0], 5);
  }
  return {
    body: tuft(
      sculpt()
        .ball(0.52, skin, 0, 0.92, -0.05, [0.92, 0.9, 1.25], 8)
        .ball(0.36, skin, 0, 0.98, 0.36, [0.95, 0.95, 0.9], 8),
      [0, 1.05, -0.66],
      [0, 0.62, -0.78],
      skin,
      0x5d6b80,
      0.03,
    ),
    head,
    neck: [1.16, 0.62],
    eyes: e,
    legs: [
      { shape: pair(skin, 0.27, 0.16, 0.62, 0x8496b0, 7), y: 0.62, z: 0.34 },
      { shape: pair(skin, 0.27, 0.16, 0.62, 0x8496b0, 7), y: 0.62, z: -0.4 },
    ],
    height: 0.95,
    graze: 0.15,
    stride: 7,
  };
}
/** One of the three links of a trunk; each hangs from the end of the one before. */
export const trunkLink = (i: number, calf: boolean) => {
  const r = [0.13, 0.1, 0.08, 0.065][i]!;
  const next = [0.1, 0.08, 0.065, 0.06][i]!;
  const skin = calf ? 0xb3c3da : GREY;
  const s = sculpt().tube(r, next, 0.27, skin, 0, -0.12, 0, undefined, 7, true);
  s.ring(r * 0.95, 0.012, 0x8496b0, 0, -0.1, 0, FORWARD, 7);
  if (i === 2) s.ball(0.07, 0xf3b8c6, 0, -0.25, 0, undefined, 5);
  return s;
};

const FUR = 0xffc93c;
const SPOT = 0xb8692e;
export function giraffe(): Design {
  const e = { x: 0.13, y: 0.1, z: 0.13, r: 0.05, lid: 0xe0a52c };
  const body = sculpt()
    .ball(0.36, FUR, 0, 1.12, 0, [0.85, 0.85, 1.35], 8)
    .ball(0.24, 0xfff0c4, 0, 0.98, 0, [0.85, 0.7, 1.5], 7);
  for (const [x, y, z] of [
    [0.27, 1.2, 0.22],
    [0.3, 1.14, -0.1],
    [0.22, 1.28, -0.32],
    [0.12, 1.41, 0.05],
    [0.24, 1.0, 0.36],
    [0.22, 1.01, -0.36],
  ] as const)
    for (const side of [-1, 1])
      body.dot(0.115, SPOT, side * x, y, z, x < 0.2 ? [1, 0.35, 1] : [0.35, 1, 1]);
  return {
    body: tuft(body, [0, 1.22, -0.46], [0, 0.78, -0.58], FUR, 0x6b3d1e),
    head: sculpt(),
    neck: [1.24, 0.36],
    eyes: e,
    legs: [
      { shape: pair(FUR, 0.17, 0.065, 0.95, 0x6b3d1e), y: 0.95, z: 0.32 },
      { shape: pair(FUR, 0.17, 0.065, 0.95, 0x6b3d1e), y: 0.95, z: -0.32 },
    ],
    height: 1.35,
    graze: 0.12,
    stride: 6,
  };
}
export function giraffeNeck(): Sculpt {
  const s = sculpt()
    .tube(0.095, 0.17, 1.25, FUR, 0, 0.55, 0, undefined, 7, true)
    .box(0.045, 1.2, 0.07, 0x9b5526, 0, 0.58, -0.13, [0.05, 0, 0]);
  for (let i = 0; i < 4; i++)
    for (const side of [-1, 1])
      s.dot(
        0.085,
        SPOT,
        side * (0.135 - i * 0.012),
        0.18 + i * 0.26 + side * 0.05,
        0.03,
        [0.4, 1, 1],
      );
  return s
    .dot(0.075, SPOT, 0, 0.4, 0.13, [1, 1.1, 0.4])
    .dot(0.07, SPOT, 0, 0.78, 0.11, [1, 1, 0.4]);
}
export function giraffeHead(e: Design['eyes']): Sculpt {
  const s = eyes(
    sculpt()
      .ball(0.17, FUR, 0, 0.06, 0.06, [0.95, 1, 1.1], 8)
      .ball(0.135, 0xffe5a3, 0, -0.03, 0.26, [0.95, 0.75, 1.1], 7)
      .dot(0.022, 0x7a4a1e, -0.055, 0, 0.4)
      .dot(0.022, 0x7a4a1e, 0.055, 0, 0.4),
    e,
  );
  for (const side of [-1, 1])
    s.bar([side * 0.07, 0.18, 0], [side * 0.09, 0.38, -0.02], 0.024, FUR, 5)
      .ball(0.05, 0x6b3d1e, side * 0.09, 0.4, -0.02, undefined, 5)
      .ball(0.09, FUR, side * 0.23, 0.12, -0.03, [1.3, 0.55, 0.4], 5);
  return s;
}

export function zebra(): Design {
  const e = { x: 0.105, y: 0.08, z: 0.12, r: 0.042, lid: 0xd9d9e0 };
  const stops = [
    [-0.47, 0.74, 0.1],
    [-0.41, 0.72, 0.21],
    [-0.31, 0.7, 0.26],
    [-0.21, 0.69, 0.275],
    [-0.1, 0.68, 0.28],
    [0.01, 0.68, 0.28],
    [0.12, 0.69, 0.275],
    [0.23, 0.71, 0.265],
    [0.33, 0.74, 0.24],
    [0.42, 0.78, 0.15],
  ] as const;
  const body = banded(sculpt(), stops, [WHITE, DARK], 9, 0.85)
    .dot(0.12, WHITE, 0, 0.74, -0.45, [1, 1, 0.6])
    .dot(0.2, DARK, 0, 0.77, 0.38, [0.85, 0.8, 0.7]);
  const head = eyes(
    banded(
      sculpt(),
      [
        [-0.27, -0.33, 0.16],
        [-0.2, -0.23, 0.145],
        [-0.13, -0.13, 0.135],
        [-0.06, -0.03, 0.125],
        [0, 0.07, 0.11],
      ],
      [WHITE, DARK],
      8,
      0.85,
    )
      .ball(0.15, WHITE, 0, 0.07, 0.05, [0.88, 0.95, 1.15], 8)
      .ball(0.115, 0x3a3340, 0, -0.03, 0.25, [0.95, 0.85, 1.05], 6)
      .box(0.03, 0.05, 0.16, DARK, 0, 0.21, 0.08, [0.3, 0, 0])
      .box(0.06, 0.52, 0.12, DARK, 0, 0.02, -0.2, [0.62, 0, 0]),
    e,
  );
  for (const side of [-1, 1])
    head.cone(0.05, 0.16, WHITE, side * 0.09, 0.27, 0, [0, 0, -side * 0.2], 5);
  const legs = () => {
    const s = sculpt();
    for (const side of [-1, 1])
      for (let i = 0; i < 5; i++)
        s.tube(
          0.06,
          0.058,
          0.1,
          i === 4 ? 0x3a3340 : i % 2 ? DARK : WHITE,
          side * 0.13,
          -0.05 - i * 0.1,
          0,
          undefined,
          5,
          i < 4,
        );
    return s;
  };
  return {
    body: tuft(body, [0, 0.8, -0.46], [0, 0.45, -0.58], WHITE, DARK),
    head,
    neck: [1.06, 0.56],
    eyes: e,
    legs: [
      { shape: legs(), y: 0.5, z: 0.26 },
      { shape: legs(), y: 0.5, z: -0.3 },
    ],
    height: 0.75,
    graze: 0.8,
  };
}

export function ostrich(): Design {
  const pink = 0xf5a78e;
  const e = { x: 0.08, y: 0.05, z: 0.07, r: 0.045, lid: pink };
  const body = sculpt()
    .ball(0.32, 0x3a3344, 0, 0.84, -0.03, [0.9, 0.85, 1.2], 8)
    .ball(0.16, 0x4c4358, -0.25, 0.84, -0.03, [0.6, 1, 1.5], 6)
    .ball(0.16, 0x4c4358, 0.25, 0.84, -0.03, [0.6, 1, 1.5], 6);
  // White plumes behind and at the wings.
  for (const [x, y, z] of [
    [0, 1.06, -0.4],
    [-0.13, 0.99, -0.42],
    [0.13, 0.99, -0.42],
    [0, 0.92, -0.46],
    [-0.27, 0.75, -0.24],
    [0.27, 0.75, -0.24],
  ] as const)
    body.ball(0.11, WHITE, x, y, z, undefined, 5);
  return {
    body,
    head: sculpt(),
    neck: [0.96, 0.27],
    eyes: e,
    legs: [
      {
        shape: pair(pink, 0.12, 0.04, 0.62)
          .ball(0.09, 0x3a3344, -0.12, 0, 0, undefined, 5)
          .ball(0.09, 0x3a3344, 0.12, 0, 0, undefined, 5),
        y: 0.64,
        z: 0,
      },
    ],
    height: 0.95,
    graze: 0,
    stride: 8,
  };
}
/** With the head on top, so that the whole thing can go into the sand. */
export function ostrichNeck(e: Design['eyes']): Sculpt {
  const pink = 0xf5a78e;
  const top = sculpt();
  eyes(
    top
      .ball(0.11, pink, 0, 0.04, 0.02, [0.95, 1, 1.1], 6)
      .cone(0.055, 0.17, 0xffa51f, 0, 0.01, 0.19, FORWARD, 5)
      .cone(0.05, 0.12, DARK, 0, 0.16, -0.03, [-0.4, 0, 0], 4),
    e,
  );
  return sculpt()
    .tube(0.05, 0.07, 0.74, pink, 0, 0.35, 0, undefined, 6, true)
    .ball(0.1, WHITE, 0, 0.02, 0, [1.1, 0.7, 1.1], 6)
    .attach(top, 0, 0.74, 0);
}

/** Lion, lioness and tiger. */
export function cat(kind: 'lion' | 'lioness' | 'tiger'): Design {
  const tiger = kind === 'tiger';
  const fur = tiger ? 0xff8f2b : 0xf7bd55;
  const pale = tiger ? WHITE : 0xffe9bd;
  const e = { x: 0.1, y: 0.09, z: 0.215, r: 0.048, lid: fur };
  const body = sculpt();
  if (tiger)
    banded(
      body,
      [
        [-0.46, 0.5, 0.1],
        [-0.38, 0.49, 0.19],
        [-0.33, 0.49, 0.205],
        [-0.21, 0.48, 0.215],
        [-0.16, 0.48, 0.218],
        [-0.04, 0.48, 0.22],
        [0.01, 0.48, 0.22],
        [0.13, 0.49, 0.22],
        [0.18, 0.49, 0.22],
        [0.29, 0.51, 0.21],
        [0.34, 0.52, 0.2],
        [0.42, 0.54, 0.14],
      ],
      [fur, DARK],
      9,
      0.9,
    )
      .ball(0.17, WHITE, 0, 0.4, 0.02, [0.8, 0.8, 2], 7)
      .dot(0.11, fur, 0, 0.5, -0.44, [1, 1, 0.6]);
  else
    body
      .ball(0.23, fur, 0, 0.49, 0, [0.88, 0.88, 1.85], 8)
      .ball(0.15, pale, 0, 0.4, 0.05, [0.8, 0.8, 2], 6);
  if (tiger)
    banded(
      body,
      [
        [-0.44, 0.52, 0.045],
        [-0.55, 0.56, 0.045],
        [-0.61, 0.6, 0.045],
        [-0.67, 0.68, 0.045],
        [-0.7, 0.75, 0.045],
        [-0.7, 0.84, 0.04],
        [-0.68, 0.93, 0.02],
      ],
      [fur, DARK],
      5,
    );
  else
    body
      .bar([0, 0.54, -0.4], [0, 0.6, -0.62], 0.032, fur, 5)
      .bar([0, 0.6, -0.62], [0, 0.82, -0.7], 0.03, fur, 5)
      .ball(0.075, 0x8f4a22, 0, 0.87, -0.71, [0.9, 1.3, 0.9], 5);
  const head = sculpt()
    .ball(0.225, fur, 0, 0.03, 0.05, [1, 0.95, 0.9], 8)
    .ball(0.095, pale, -0.065, -0.05, 0.225, [1, 0.8, 0.8], 6)
    .ball(0.095, pale, 0.065, -0.05, 0.225, [1, 0.8, 0.8], 6)
    .dot(0.045, tiger ? 0xf57f95 : 0x7a3d24, 0, 0.005, 0.3, [1.3, 0.8, 0.7]);
  for (const side of [-1, 1]) {
    head
      .ball(0.08, fur, side * 0.17, 0.225, 0.02, [1, 1, 0.55], 6)
      .ball(0.05, tiger ? WHITE : 0xffd9a0, side * 0.17, 0.225, 0.055, [1, 1, 0.45], 5);
    if (tiger)
      head
        .box(0.12, 0.028, 0.03, DARK, side * 0.205, 0.04, 0.14, [0, side * 0.9, side * 0.25])
        .box(0.11, 0.028, 0.03, DARK, side * 0.205, -0.04, 0.14, [0, side * 0.9, side * 0.1])
        .ball(0.055, WHITE, side * 0.1, 0.165, 0.18, [1.1, 0.7, 0.5], 5);
  }
  if (tiger)
    for (const [y, w] of [
      [0.245, 0.17],
      [0.205, 0.11],
    ] as const)
      head.box(w, 0.026, 0.05, DARK, 0, y, 0.11, [-0.6, 0, 0]);
  eyes(head, e);
  const paws = (z: number) => {
    const s = pair(fur, 0.12, 0.06, 0.34, pale);
    if (tiger)
      for (const side of [-1, 1])
        for (const y of [-0.1, -0.2])
          s.tube(0.066, 0.064, 0.035, DARK, side * 0.12, y, 0, undefined, 6, true);
    return { shape: s, y: 0.35, z };
  };
  return {
    body,
    head,
    neck: [0.66, 0.4],
    eyes: e,
    legs: [paws(0.27), paws(-0.29)],
    height: 0.55,
    graze: 0.35,
  };
}
/** A ring of tufts, a part of its own so that it can puff up. */
export function mane(): Sculpt {
  const s = sculpt().ball(0.31, 0xa5531f, 0, 0.02, -0.07, [1.05, 1.08, 0.72], 8);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    s.ball(
      0.135,
      i % 2 ? 0xb9642a : 0x93471b,
      Math.sin(a) * 0.285,
      0.02 + Math.cos(a) * 0.295,
      0.03,
      [1, 1, 0.8],
      5,
    );
  }
  return s;
}
/** Hangs open below the snout. */
export const jaw = (color: number, w: number, l: number) =>
  sculpt()
    .ball(w, color, 0, 0, l * 0.5, [1, 0.4, l / w / 1.6], 7)
    .ball(w * 0.75, 0xf2607a, 0, w * 0.14, l * 0.5, [1, 0.38, l / w / 1.7], 6);

export function hippo(): Design {
  const skin = 0xa78bb5;
  const e = { x: 0.15, y: 0.245, z: 0.12, r: 0.05, lid: 0x9a7da9 };
  const head = sculpt()
    .ball(0.26, skin, 0, 0.05, 0.05, [1, 0.85, 1.05], 8)
    .ball(0.27, 0xb99cc4, 0, 0.05, 0.38, [1.12, 0.58, 0.92], 8)
    .ball(0.21, 0xe98aa5, 0, -0.045, 0.37, [1.1, 0.3, 0.95], 7);
  for (const side of [-1, 1])
    head
      .ball(0.05, 0x7c6189, side * 0.11, 0.18, 0.55, [1, 0.8, 1], 5)
      .ball(0.085, skin, side * 0.15, 0.215, 0.09, undefined, 5)
      .ball(0.065, skin, side * 0.24, 0.24, -0.06, [1, 1, 0.5], 5)
      .ball(0.035, 0xf3b8c6, side * 0.24, 0.24, -0.03, [1, 1, 0.5], 5)
      .box(0.055, 0.1, 0.05, WHITE, side * 0.17, -0.07, 0.53);
  eyes(head, e);
  return {
    body: sculpt()
      .ball(0.47, skin, 0, 0.42, -0.12, [0.95, 0.85, 1.25], 8)
      .ball(0.3, 0xcbb0d2, 0, 0.27, -0.05, [1, 0.8, 1.5], 7)
      .ball(0.06, skin, 0, 0.55, -0.7, [0.6, 1.2, 0.8], 5),
    head,
    neck: [0.6, 0.42],
    eyes: e,
    legs: [
      { shape: pair(skin, 0.25, 0.12, 0.25, 0x7c6189), y: 0.25, z: 0.22 },
      { shape: pair(skin, 0.25, 0.12, 0.25, 0x7c6189), y: 0.25, z: -0.42 },
    ],
    height: 0.6,
    graze: 0.1,
  };
}
export const hippoJaw = () =>
  sculpt()
    .ball(0.24, 0x9a7da9, 0, -0.03, 0.27, [1.12, 0.42, 1.15], 8)
    .ball(0.19, 0xe98aa5, 0, 0.03, 0.26, [1.1, 0.34, 1.15], 7)
    .ball(0.11, 0xf2607a, 0, 0.065, 0.22, [1, 0.4, 1.5], 6)
    .box(0.065, 0.13, 0.06, WHITE, -0.15, 0.09, 0.42)
    .box(0.065, 0.13, 0.06, WHITE, 0.15, 0.09, 0.42);

export function rhino(): Design {
  const skin = 0x8f98a3;
  const e = { x: 0.185, y: 0.1, z: 0.17, r: 0.045, lid: 0x7f8894 };
  const head = eyes(
    sculpt()
      .ball(0.24, skin, 0, 0.03, 0.08, [0.9, 0.9, 1.15], 8)
      .ball(0.2, 0xa3acb7, 0, -0.06, 0.37, [0.95, 0.8, 1.05], 8)
      .cone(0.1, 0.46, 0xfff4d9, 0, 0.23, 0.5, [0.32, 0, 0], 7)
      .cone(0.075, 0.22, 0xfff4d9, 0, 0.21, 0.27, [0.1, 0, 0], 6),
    e,
  );
  for (const side of [-1, 1])
    head
      .cone(0.075, 0.2, skin, side * 0.16, 0.28, -0.06, [0, 0, -side * 0.3], 6)
      .dot(0.03, 0x5b636e, side * 0.09, -0.03, 0.56);
  return {
    body: tuft(
      sculpt()
        .ball(0.42, skin, 0, 0.72, -0.12, [0.95, 0.88, 1.3], 8)
        .ball(0.37, 0xa3acb7, 0, 0.77, 0.26, [0.98, 0.95, 0.75], 8)
        .ring(0.4, 0.035, 0x7f8894, 0, 0.75, 0.1, [0.12, 0, 0], 12)
        .ring(0.37, 0.035, 0x7f8894, 0, 0.72, -0.34, [-0.12, 0, 0], 12),
      [0, 0.85, -0.62],
      [0, 0.6, -0.72],
      skin,
      0x5b636e,
    ),
    head,
    neck: [0.76, 0.52],
    eyes: e,
    legs: [
      { shape: pair(skin, 0.24, 0.125, 0.42, 0x6c7580), y: 0.42, z: 0.26 },
      { shape: pair(skin, 0.24, 0.125, 0.42, 0x6c7580), y: 0.42, z: -0.42 },
    ],
    height: 0.75,
    graze: 0.4,
    stride: 9,
  };
}
export const bird = (color: number) =>
  sculpt()
    .ball(0.09, color, 0, 0.09, 0, [0.85, 0.9, 1.2], 5)
    .ball(0.065, color, 0, 0.18, 0.07, undefined, 5)
    .cone(0.03, 0.08, 0xff8c1f, 0, 0.17, 0.16, FORWARD, 4)
    .dot(0.018, DARK, -0.05, 0.2, 0.11)
    .dot(0.018, DARK, 0.05, 0.2, 0.11)
    .cone(0.05, 0.14, color, 0, 0.12, -0.14, [-1.3, 0, 0], 4);

interface Coat {
  fur: number;
  limbs: number;
  snout: number;
  ears: number;
  belly?: number;
  patches?: boolean;
}
export const COATS = {
  brown: { fur: 0x9a5a33, limbs: 0x84492a, snout: 0xe3b57f, ears: 0x84492a, belly: 0xc08552 },
  polar: { fur: 0xffffff, limbs: 0xf1f6fb, snout: 0xf4f0e6, ears: 0xe6edf4 },
  panda: { fur: 0xffffff, limbs: 0x2f2a38, snout: 0xffffff, ears: 0x2f2a38, patches: true },
} as const satisfies Record<string, Coat>;

export function bearHead(coat: Coat): { head: Sculpt; eyes: Design['eyes'] } {
  const { fur, snout, ears, patches } = coat;
  const e = { x: 0.115, y: 0.06, z: 0.245, r: 0.045, lid: patches ? 0x2f2a38 : fur };
  const head = sculpt()
    .ball(0.27, fur, 0, 0.03, 0.03, [1.03, 0.95, 0.92], 8)
    .ball(0.13, snout, 0, -0.055, 0.25, [1.05, 0.8, 1], 7)
    .dot(0.052, DARK, 0, 0, 0.375, [1.3, 0.85, 0.7]);
  for (const side of [-1, 1]) {
    head.ball(0.095, ears, side * 0.2, 0.25, -0.01, [1, 1, 0.6], 6);
    if (patches)
      head
        .ball(0.085, 0x2f2a38, side * 0.118, 0.05, 0.205, [0.85, 1.15, 0.6], 6)
        .dot(0.052, WHITE, side * 0.118, 0.06, 0.246, [0.9, 1.1, 0.5]);
    else head.ball(0.055, snout, side * 0.2, 0.25, 0.035, [1, 1, 0.5], 5);
  }
  return { head: eyes(head, e), eyes: e };
}

export function bear(coat: Coat): Design {
  const { head, eyes: e } = bearHead(coat);
  const { fur, limbs, belly } = coat;
  const body = sculpt()
    .ball(0.33, fur, 0, 0.55, -0.02, [0.95, 0.92, 1.4], 8)
    .ball(0.08, fur, 0, 0.62, -0.49, undefined, 5);
  if (belly) body.ball(0.25, belly, 0, 0.42, 0.05, [0.85, 0.7, 1.45], 7);
  return {
    body,
    head,
    neck: [0.73, 0.46],
    eyes: e,
    legs: [
      { shape: pair(limbs, 0.18, 0.105, 0.38), y: 0.38, z: 0.27 },
      { shape: pair(limbs, 0.18, 0.11, 0.38), y: 0.38, z: -0.32 },
    ],
    height: 0.6,
    graze: 0.5,
  };
}

/** A panda sits; one of its arms holds the bamboo. */
export function pandaBody(): Sculpt {
  const { fur, limbs } = COATS.panda;
  const s = sculpt()
    .ball(0.36, fur, 0, 0.36, 0, [1, 1.02, 0.92], 8)
    .ball(0.3, limbs, 0, 0.57, -0.01, [1.12, 0.5, 0.98], 8);
  for (const side of [-1, 1])
    s.ball(0.14, limbs, side * 0.25, 0.14, 0.28, [0.9, 0.85, 1.6], 7).ball(
      0.1,
      0x4d4658,
      side * 0.27,
      0.16,
      0.5,
      [0.9, 1, 0.35],
      6,
    );
  return s;
}
export const bearArm = (color: number, bamboo = false) => {
  const s = sculpt()
    .tube(0.095, 0.08, 0.34, color, 0, -0.16, 0, undefined, 6, true)
    .ball(0.095, color, 0, -0.34, 0, undefined, 5);
  if (bamboo) {
    s.bar([-0.02, -0.36, -0.24], [0.02, -0.36, 0.4], 0.032, 0x7ec850, 5);
    for (const [x, z] of [
      [0.08, 0.36],
      [-0.08, 0.3],
      [0.02, 0.46],
    ] as const)
      s.dot(0.09, 0x4fb84a, x, -0.36, z, [0.7, 0.25, 1.2]);
  }
  return s;
};

export function gorilla(): Design {
  const fur = 0x423b4d;
  const skin = 0x7d7488;
  const e = { x: 0.075, y: 0.065, z: 0.215, r: 0.04, lid: 0x5d5568 };
  const head = eyes(
    sculpt()
      .ball(0.23, fur, 0, 0.06, 0, [0.95, 1.05, 0.95], 8)
      .ball(0.13, fur, 0, 0.27, -0.06, [0.9, 0.9, 1.1], 7)
      .ball(0.17, skin, 0, 0.05, 0.11, [0.95, 0.85, 0.65], 8)
      .ball(0.135, 0x958ca0, 0, -0.06, 0.17, [1.1, 0.75, 0.8], 8)
      .box(0.27, 0.05, 0.08, 0x37303f, 0, 0.135, 0.19)
      .dot(0.024, DARK, -0.035, -0.015, 0.275)
      .dot(0.024, DARK, 0.035, -0.015, 0.275)
      .box(0.12, 0.018, 0.03, 0x4a4153, 0, -0.09, 0.275),
    e,
  );
  for (const side of [-1, 1]) head.ball(0.055, skin, side * 0.23, 0.05, 0, [0.6, 1, 1], 5);
  const legs = sculpt();
  for (const side of [-1, 1])
    legs
      .tube(0.12, 0.1, 0.28, fur, side * 0.17, -0.14, 0, undefined, 6, true)
      .ball(0.11, skin, side * 0.18, -0.25, 0.07, [0.95, 0.55, 1.5], 6);
  return {
    body: sculpt()
      .ball(0.34, fur, 0, 0.55, -0.02, [1, 1.05, 0.85], 8)
      .ball(0.31, 0xa9a5b5, 0, 0.6, -0.09, [0.85, 0.8, 0.85], 8)
      .ball(0.25, skin, 0, 0.6, 0.12, [1, 0.75, 0.75], 8),
    head,
    neck: [0.92, 0.1],
    eyes: e,
    legs: [{ shape: legs, y: 0.29, z: -0.02 }],
    height: 0.75,
    graze: 0.15,
  };
}
export const gorillaArm = () =>
  sculpt()
    .ball(0.15, 0x423b4d, 0, 0, 0, undefined, 7)
    .tube(0.115, 0.125, 0.52, 0x423b4d, 0, -0.27, 0, undefined, 7, true)
    .ball(0.13, 0x7d7488, 0, -0.55, 0.02, [1, 0.8, 1.1], 6);

const MONKEY = 0xa9673c;
/** Hangs by its hands from its own origin. */
export function monkey(): { body: Sculpt; head: Sculpt; eyes: Design['eyes'] } {
  const face = 0xffd9ae;
  const e = { x: 0.07, y: 0.045, z: 0.165, r: 0.036, lid: face };
  const body = sculpt()
    .ball(0.17, MONKEY, 0, -0.62, 0, [0.9, 1.15, 0.85], 8)
    .ball(0.125, face, 0, -0.63, 0.06, [0.9, 1.1, 0.8], 7)
    .ring(0.13, 0.024, MONKEY, 0, -0.74, -0.26, [0, Math.PI / 2, 0], 9, Math.PI * 1.5);
  for (const side of [-1, 1])
    body
      .bar([side * 0.12, -0.52, 0], [side * 0.05, 0, 0], 0.038, MONKEY, 5)
      .ball(0.05, face, side * 0.05, 0, 0, undefined, 5)
      .bar([side * 0.09, -0.75, 0], [side * 0.13, -0.93, 0.13], 0.042, MONKEY, 5)
      .ball(0.055, face, side * 0.13, -0.95, 0.15, [1, 0.8, 1.3], 5);
  const head = eyes(
    sculpt()
      .ball(0.185, MONKEY, 0, 0.03, 0, undefined, 8)
      .ball(0.13, face, -0.045, 0.045, 0.085, [0.75, 0.85, 0.75], 7)
      .ball(0.13, face, 0.045, 0.045, 0.085, [0.75, 0.85, 0.75], 7)
      .ball(0.12, face, 0, -0.055, 0.11, [1.1, 0.75, 0.9], 7)
      .dot(0.02, 0x6b3a22, 0, -0.02, 0.215)
      .add(new THREE.TorusGeometry(0.055, 0.012, 3, 5, Math.PI), 0x9c3b3b, 0, -0.055, 0.213, [
        0.2,
        0,
        Math.PI,
      ]),
    e,
  );
  for (const side of [-1, 1])
    head
      .ball(0.085, MONKEY, side * 0.2, 0.04, 0, [0.75, 1, 0.5], 5)
      .ball(0.055, face, side * 0.205, 0.04, 0.025, [0.75, 1, 0.5], 5);
  return { body, head, eyes: e };
}

export function kangaroo(): Design {
  const fur = 0xd98a4e;
  const pale = 0xffe2bd;
  const e = { x: 0.095, y: 0.05, z: 0.1, r: 0.042, lid: fur };
  const head = eyes(
    sculpt()
      .ball(0.15, fur, 0, 0.03, 0.02, [0.92, 1, 1.05], 8)
      .ball(0.095, pale, 0, -0.03, 0.16, [0.95, 0.85, 1.15], 6)
      .dot(0.038, DARK, 0, 0, 0.265),
    e,
  );
  for (const side of [-1, 1])
    head
      .ball(0.075, fur, side * 0.095, 0.27, -0.02, [0.75, 2.1, 0.5], 5)
      .ball(0.045, 0xffb7a6, side * 0.095, 0.27, 0.013, [0.75, 2.2, 0.45], 5);
  const legs = sculpt();
  for (const side of [-1, 1])
    legs
      .ball(0.15, fur, side * 0.16, 0, 0, [0.75, 1.25, 1.1], 7)
      .box(0.09, 0.07, 0.42, 0xc27540, side * 0.16, -0.22, 0.13);
  return {
    body: sculpt()
      .ball(0.24, fur, 0, 0.42, -0.02, [0.95, 1.15, 1], 8)
      .ball(0.17, fur, 0, 0.72, 0.06, [0.9, 1.25, 0.9], 8)
      .ball(0.17, pale, 0, 0.44, 0.1, [0.95, 1.2, 0.9], 7)
      .ball(0.12, pale, 0, 0.7, 0.13, [0.8, 1.2, 0.7], 6)
      // The rim of the pouch.
      .ring(0.125, 0.026, fur, 0, 0.53, 0.2, [1.0, 0, 0], 10)
      .bar([0, 0.3, -0.18], [0, 0.08, -0.45], 0.075, fur, 6)
      .bar([0, 0.08, -0.45], [0, 0.05, -0.78], 0.05, fur, 6)
      .bar([-0.13, 0.75, 0.13], [-0.09, 0.62, 0.3], 0.035, 0xc27540, 5)
      .bar([0.13, 0.75, 0.13], [0.09, 0.62, 0.3], 0.035, 0xc27540, 5),
    head,
    neck: [1.03, 0.13],
    eyes: e,
    legs: [{ shape: legs, y: 0.26, z: -0.02 }],
    height: 0.65,
    graze: 0.25,
  };
}
export function joey(): Sculpt {
  const s = sculpt()
    .ball(0.105, 0xe8a163, 0, 0.05, 0, undefined, 6)
    .ball(0.06, 0xffe2bd, 0, 0.02, 0.085, [1, 0.8, 1], 5)
    .dot(0.024, DARK, 0, 0.035, 0.15)
    .dot(0.026, DARK, -0.055, 0.075, 0.08)
    .dot(0.026, DARK, 0.055, 0.075, 0.08);
  for (const side of [-1, 1])
    s.ball(0.045, 0xe8a163, side * 0.06, 0.18, -0.01, [0.75, 1.8, 0.5], 5).ball(
      0.035,
      0xe8a163,
      side * 0.09,
      -0.03,
      0.07,
      undefined,
      4,
    );
  return s;
}

/** Stands on its feet at y = 0; also slides on its belly. */
export function penguin(): Sculpt {
  const coat = 0x2f3550;
  const s = sculpt()
    .ball(0.2, coat, 0, 0.27, 0, [0.95, 1.3, 0.9], 8)
    .ball(0.17, WHITE, 0, 0.25, 0.055, [0.9, 1.25, 0.85], 8)
    .ball(0.15, coat, 0, 0.55, 0, undefined, 8)
    .ball(0.075, WHITE, -0.055, 0.55, 0.095, [0.9, 1.1, 0.6], 5)
    .ball(0.075, WHITE, 0.055, 0.55, 0.095, [0.9, 1.1, 0.6], 5)
    .cone(0.045, 0.13, 0xff9a1f, 0, 0.52, 0.2, FORWARD, 5)
    .dot(0.03, DARK, -0.06, 0.575, 0.137, [0.9, 1.2, 0.7])
    .dot(0.03, DARK, 0.06, 0.575, 0.137, [0.9, 1.2, 0.7]);
  for (const side of [-1, 1]) s.ball(0.075, 0xff9a1f, side * 0.09, 0.025, 0.07, [1, 0.4, 1.4], 5);
  return s;
}
export const flipper = (color: number, l = 0.28) =>
  sculpt().ball(l / 2, color, 0, -l / 2, 0, [0.28, 1, 0.6], 6);

export function seaLion(): { body: Sculpt; head: Sculpt; eyes: Design['eyes'] } {
  const skin = 0x7a5a4c;
  const e = { x: 0.105, y: 0.055, z: 0.11, r: 0.046, lid: skin };
  const head = eyes(
    sculpt()
      .ball(0.165, skin, 0, 0.02, 0.02, undefined, 8)
      .ball(0.075, 0xc9a48c, -0.045, -0.03, 0.155, undefined, 5)
      .ball(0.075, 0xc9a48c, 0.045, -0.03, 0.155, undefined, 5)
      .dot(0.042, DARK, 0, 0.02, 0.215, [1.2, 0.9, 0.8]),
    e,
  );
  for (const side of [-1, 1]) head.dot(0.035, 0x5f4438, side * 0.165, 0.03, -0.03, [0.7, 1, 1]);
  return {
    // Chest up, tail along the ground.
    body: banded(
      sculpt(),
      [
        [-0.72, 0.06, 0.03],
        [-0.55, 0.1, 0.09],
        [-0.3, 0.17, 0.18],
        [-0.05, 0.26, 0.235],
        [0.12, 0.44, 0.205],
        [0.17, 0.64, 0.15],
        [0.17, 0.8, 0.12],
      ],
      [skin],
      9,
    )
      .ball(0.16, 0xa07c6a, 0, 0.4, 0.17, [0.95, 1.5, 0.8], 7)
      .ball(0.15, skin, -0.13, 0.07, -0.76, [0.9, 0.25, 1.1], 6)
      .ball(0.15, skin, 0.13, 0.07, -0.76, [0.9, 0.25, 1.1], 6),
    head,
    eyes: e,
  };
}
export function ball(r: number): Sculpt {
  // Beach ball: slices in turn.
  const s = sculpt();
  const colors = [0xf2545b, 0xffffff, 0x3d8bfd, 0xffffff, 0xffd23f, 0xffffff];
  colors.forEach((c, i) =>
    s.add(new THREE.SphereGeometry(r, 2, 6, (i / 6) * Math.PI * 2, Math.PI / 3), c),
  );
  return s;
}

/** Lies flat; the upper jaw is part of the head, the lower one of the body. */
export function crocodile(): { body: Sculpt; head: Sculpt; eyes: Design['eyes'] } {
  const skin = 0x5fae45;
  const dark = 0x438a35;
  const belly = 0xd8ea9b;
  const e = { x: 0.115, y: 0.17, z: 0.08, r: 0.045, lid: dark };
  const body = banded(
    sculpt(),
    [
      [-1.05, 0.1, 0.015],
      [-0.8, 0.1, 0.07],
      [-0.5, 0.12, 0.14],
      [-0.2, 0.15, 0.21],
      [0.1, 0.15, 0.2],
      [0.24, 0.14, 0.16],
    ],
    [skin],
    8,
    1.15,
  );
  for (let i = 0; i < 9; i++) {
    const z = 0.14 - i * 0.125;
    body.cone(0.06, 0.12, dark, 0, 0.36 - Math.max(0, i - 2) * 0.031, z, undefined, 4);
  }
  for (const side of [-1, 1])
    for (const z of [0.06, -0.3]) body.ball(0.09, dark, side * 0.25, 0.06, z, [1.3, 0.6, 1.1], 5);
  body
    .box(0.23, 0.07, 0.52, belly, 0, 0.09, 0.5)
    .ball(0.115, belly, 0, 0.09, 0.76, [1, 0.32, 0.7], 6)
    .box(0.17, 0.03, 0.46, 0xf2607a, 0, 0.125, 0.48);
  const head = sculpt()
    .ball(0.17, skin, 0, 0.05, 0.02, [1, 0.75, 1], 8)
    .box(0.24, 0.09, 0.44, skin, 0, 0.045, 0.3)
    .ball(0.13, skin, 0, 0.05, 0.53, [1, 0.6, 0.75], 7)
    .dot(0.03, dark, -0.05, 0.12, 0.57)
    .dot(0.03, dark, 0.05, 0.12, 0.57);
  for (const side of [-1, 1]) {
    head.ball(0.08, skin, side * 0.1, 0.13, 0.04, undefined, 5);
    // A few big friendly teeth.
    for (let i = 0; i < 4; i++)
      head.cone(0.027, 0.07, WHITE, side * 0.105, -0.02, 0.2 + i * 0.105, [Math.PI, 0, 0], 4);
  }
  return { body, head: eyes(head, e), eyes: e };
}

/** Body and head; the legs are separate because it stands on one. */
export function flamingo(): { body: Sculpt; head: Sculpt; eyes: Design['eyes'] } {
  const pink = 0xff7fa5;
  const e = { x: 0.055, y: 0.02, z: 0.03, r: 0.028, lid: pink };
  const head = sculpt();
  // The neck in an S, from its own origin at the shoulders.
  const curve = [
    [0, 0, 0],
    [0, 0.1, 0.12],
    [0, 0.24, 0.13],
    [0, 0.37, 0.05],
    [0, 0.5, 0.04],
    [0, 0.59, 0.12],
  ] as const;
  for (let i = 0; i + 1 < curve.length; i++) head.bar(curve[i]!, curve[i + 1]!, 0.036, pink, 4);
  const top = eyes(
    sculpt()
      .ball(0.08, pink, 0, 0, 0, undefined, 6)
      .cone(0.042, 0.1, 0xfff0e2, 0, -0.03, 0.095, [2.1, 0, 0], 5)
      .cone(0.036, 0.1, DARK, 0, -0.09, 0.125, [2.8, 0, 0], 5),
    e,
  );
  return {
    body: sculpt()
      .ball(0.17, pink, 0, 0, 0, [0.85, 0.85, 1.3], 8)
      .cone(0.1, 0.22, 0xff5f8d, 0, 0.03, -0.24, [-1.35, 0, 0], 5),
    head: head.attach(top, 0, 0.6, 0.14),
    eyes: { ...e, y: e.y + 0.6, z: e.z + 0.14 },
  };
}
export const flamingoWing = (side: number) =>
  sculpt()
    .ball(0.13, 0xff5f8d, side * 0.03, -0.05, -0.03, [0.35, 0.85, 1.4], 6)
    .ball(0.07, DARK, side * 0.03, -0.08, -0.17, [0.35, 0.7, 1.1], 5);
/** Thigh or shin, hanging from its origin. */
export const flamingoLeg = (foot: boolean) => {
  const s = sculpt()
    .tube(0.018, 0.018, 0.24, 0xff5a7e, 0, -0.12, 0, undefined, 4, true)
    .dot(0.03, 0xe84a70, 0, 0, 0);
  if (foot) s.box(0.09, 0.02, 0.12, 0xe84a70, 0, -0.235, 0.03);
  return s;
};

export function camel(): Design {
  const fur = 0xdba05a;
  const e = { x: 0.105, y: 0.08, z: 0.1, r: 0.042, lid: 0xc98a45 };
  const head = eyes(
    sculpt()
      .bar([0, -0.52, -0.32], [0, -0.42, -0.14], 0.11, fur, 6)
      .bar([0, -0.44, -0.15], [0, 0.03, 0], 0.09, fur, 6)
      .ball(0.14, fur, 0, 0.07, 0.03, [0.9, 0.95, 1.15], 8)
      .ball(0.11, 0xf0c98f, 0, 0, 0.2, [1.05, 0.8, 1.05], 6)
      .dot(0.02, 0x7a4a26, -0.04, 0.03, 0.31)
      .dot(0.02, 0x7a4a26, 0.04, 0.03, 0.31)
      .ball(0.1, 0xa86a35, 0, 0.19, -0.01, [0.9, 0.6, 1], 6),
    e,
  );
  for (const side of [-1, 1]) head.ball(0.05, fur, side * 0.13, 0.17, -0.04, [1.2, 0.8, 0.5], 5);
  return {
    body: tuft(
      sculpt()
        .ball(0.3, fur, 0, 0.82, 0, [0.88, 0.82, 1.65], 8)
        .ball(0.2, 0xf0c98f, 0, 0.72, 0, [0.8, 0.75, 1.9], 6),
      [0, 0.9, -0.48],
      [0, 0.6, -0.58],
      fur,
      0xa86a35,
    ),
    head,
    neck: [1.25, 0.66],
    eyes: e,
    legs: [
      { shape: pair(fur, 0.15, 0.06, 0.66, 0xa86a35), y: 0.66, z: 0.33 },
      { shape: pair(fur, 0.15, 0.06, 0.66, 0xa86a35), y: 0.66, z: -0.35 },
    ],
    height: 0.95,
    graze: 0.35,
    stride: 9,
  };
}
/** Stands on its origin, so that it wobbles from the bottom. */
export const hump = () =>
  sculpt()
    .ball(0.2, 0xdba05a, 0, 0.08, 0, [0.85, 1.45, 0.95], 8)
    .ball(0.11, 0xa86a35, 0, 0.27, 0, [0.9, 0.85, 1], 6);

export function meerkat(): Sculpt {
  const fur = 0xe0a868;
  const s = sculpt()
    .ball(0.115, fur, 0, 0.17, 0, [0.9, 1.6, 0.85], 6)
    .ball(0.085, 0xfff0d2, 0, 0.17, 0.045, [0.85, 1.7, 0.8], 5)
    .ball(0.115, fur, 0, 0.44, 0.01, undefined, 7)
    .ball(0.055, 0xfff0d2, 0, 0.415, 0.105, [1, 0.8, 1.1], 5)
    .dot(0.025, DARK, 0, 0.43, 0.165);
  for (const side of [-1, 1])
    s.ball(0.045, 0x6b4326, side * 0.055, 0.46, 0.082, [1, 1.1, 0.6], 5)
      .dot(0.022, WHITE, side * 0.056, 0.468, 0.112)
      .dot(0.035, 0x6b4326, side * 0.115, 0.48, -0.01)
      .bar([side * 0.09, 0.3, 0.04], [side * 0.04, 0.2, 0.12], 0.022, fur, 4);
  return s;
}

/** The shell stays; head and legs can go inside. */
export const tortoiseShell = () => {
  const s = sculpt()
    .dome(0.34, 0x6f9a3c, 0, 0.1, 0, 0.5, undefined, 10)
    .tube(0.355, 0.34, 0.07, 0xb9cf6a, 0, 0.11, 0, undefined, 10);
  s.dot(0.13, 0xc7a24a, 0, 0.41, 0, [1, 0.35, 1]);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.5;
    s.dot(0.105, 0xc7a24a, Math.sin(a) * 0.23, 0.31, Math.cos(a) * 0.23, [1, 0.6, 1]);
  }
  return s;
};
export const tortoiseHead = () => {
  const skin = 0xa8cf6b;
  return eyes(
    sculpt()
      .bar([0, 0, -0.1], [0, 0.09, 0.07], 0.06, skin, 6)
      .ball(0.115, skin, 0, 0.13, 0.13, [0.95, 0.95, 1.1], 7),
    { x: 0.075, y: 0.17, z: 0.2, r: 0.033, lid: skin },
  );
};
export const tortoiseLegs = () => {
  const s = sculpt();
  for (const [x, z] of [
    [-0.23, 0.2],
    [0.23, 0.2],
    [-0.23, -0.2],
    [0.23, -0.2],
  ] as const)
    s.ball(0.085, 0xa8cf6b, x, 0.055, z, [1, 0.75, 1.1], 5);
  return s.cone(0.04, 0.12, 0xa8cf6b, 0, 0.08, -0.38, [-1.7, 0, 0], 5);
};

/** Sits on its origin. */
export function parrot(color: number, belly: number): Sculpt {
  const s = sculpt()
    .ball(0.125, color, 0, 0.13, 0, [0.9, 1.3, 0.9], 7)
    .ball(0.09, belly, 0, 0.11, 0.05, [0.85, 1.3, 0.8], 5)
    .ball(0.115, color, 0, 0.32, 0.02, undefined, 7)
    .ball(0.06, WHITE, -0.06, 0.33, 0.075, [0.7, 1, 0.8], 5)
    .ball(0.06, WHITE, 0.06, 0.33, 0.075, [0.7, 1, 0.8], 5)
    .cone(0.055, 0.13, 0x3a3344, 0, 0.285, 0.145, [2.5, 0, 0], 5)
    .dot(0.024, DARK, -0.083, 0.345, 0.105)
    .dot(0.024, DARK, 0.083, 0.345, 0.105);
  s.box(0.07, 0.34, 0.03, color, 0, -0.12, -0.12, [0.25, 0, 0]);
  s.box(0.045, 0.4, 0.03, belly, 0, -0.17, -0.11, [0.25, 0, 0]);
  return s;
}
export const parrotWing = (color: number, tip: number) =>
  sculpt()
    .ball(0.1, color, 0, -0.07, -0.02, [0.3, 1.1, 0.85], 6)
    .ball(0.06, tip, 0, -0.17, -0.04, [0.3, 1.2, 0.8], 5);

/** One bead of the snake, thinner towards the tail. */
export const snakeBead = (i: number, count: number) => {
  const r = 0.105 * (1 - 0.6 * (i / count) ** 2);
  return sculpt()
    .ball(r, i % 2 ? 0xffd23f : 0xe8433f, 0, r, 0, [1, 1, 1.35], 6)
    .dot(r * 0.5, i % 2 ? 0xe8433f : 0xffd23f, 0, r * 1.95, 0, [1, 0.4, 1.4]);
};
export const snakeHead = () =>
  eyes(
    sculpt()
      .ball(0.14, 0xe8433f, 0, 0.12, 0.05, [1, 0.8, 1.3], 8)
      .dot(0.06, 0xffd23f, 0, 0.225, 0.03, [1, 0.4, 1.5])
      .ball(0.05, 0xffffff, -0.075, 0.19, 0.12, undefined, 5)
      .ball(0.05, 0xffffff, 0.075, 0.19, 0.12, undefined, 5),
    { x: 0.08, y: 0.205, z: 0.155, r: 0.032, lid: 0xe8433f },
  );
export const snakeTongue = () =>
  sculpt()
    .box(0.03, 0.012, 0.16, 0xff4f86, 0, 0, 0.08)
    .box(0.02, 0.012, 0.09, 0xff4f86, -0.025, 0, 0.19, [0, -0.5, 0])
    .box(0.02, 0.012, 0.09, 0xff4f86, 0.025, 0, 0.19, [0, 0.5, 0]);

export function peacock(): { body: Sculpt; head: Sculpt; legs: Sculpt } {
  const blue = 0x1f6fe0;
  const head = sculpt()
    .bar([0, 0, 0], [0, 0.27, 0.06], 0.055, blue, 6)
    .ball(0.095, blue, 0, 0.31, 0.08, undefined, 7)
    .cone(0.035, 0.1, 0xffc23a, 0, 0.3, 0.2, FORWARD, 4)
    .dot(0.045, WHITE, -0.07, 0.325, 0.125, [0.6, 1, 1])
    .dot(0.045, WHITE, 0.07, 0.325, 0.125, [0.6, 1, 1])
    .dot(0.026, DARK, -0.088, 0.325, 0.135)
    .dot(0.026, DARK, 0.088, 0.325, 0.135);
  for (const a of [-0.5, 0, 0.5])
    head
      .bar([0, 0.38, 0.06], [Math.sin(a) * 0.13, 0.38 + Math.cos(a) * 0.13, 0.04], 0.008, blue, 3)
      .dot(0.026, 0x27c4b4, Math.sin(a) * 0.14, 0.38 + Math.cos(a) * 0.14, 0.04);
  return {
    body: sculpt()
      .ball(0.17, blue, 0, 0.36, 0, [0.85, 0.95, 1.25], 8)
      .ball(0.1, 0xd9a45b, -0.13, 0.36, -0.05, [0.4, 0.8, 1.4], 6)
      .ball(0.1, 0xd9a45b, 0.13, 0.36, -0.05, [0.4, 0.8, 1.4], 6),
    head,
    legs: pair(0x9a8f7a, 0.06, 0.018, 0.22, 0x9a8f7a, 4),
  };
}
/** Fan standing up in the xy plane, from its root; narrow it and lay it down to fold it. */
export function peacockTail(): Sculpt {
  const s = sculpt();
  const row = (count: number, r: number, size: number, spread: number, z: number) => {
    for (let i = 0; i < count; i++) {
      const a = ((i / (count - 1)) * 2 - 1) * spread;
      const x = Math.sin(a) * r;
      const y = Math.cos(a) * r;
      const flat = (d: number, color: number, dz: number, k: number) =>
        s.add(
          new THREE.CircleGeometry(d, 7),
          color,
          x * k,
          y * k,
          z + dz,
          [0, 0, -a],
          [0.85, 1.15, 1],
        );
      s.add(
        new THREE.CircleGeometry(r * 0.52, 5),
        i % 2 ? 0x1fa878 : 0x2bc48a,
        x * 0.5,
        y * 0.5,
        z,
        [0, 0, -a],
        [0.34 * (size / 0.14), 1, 1],
      );
      flat(size, i % 2 ? 0x35cf8f : 0x22b57c, 0.004, 1);
      flat(size * 0.7, 0xffc23a, 0.012, 1);
      flat(size * 0.46, 0x25c8d8, 0.02, 1);
      flat(size * 0.25, 0x24349b, 0.028, 0.99);
    }
  };
  row(11, 0.92, 0.15, 1.5, -0.03);
  row(8, 0.6, 0.115, 1.35, 0.02);
  return s;
}

/** White where the color of the moment goes. */
export function chameleon(): Sculpt {
  const s = sculpt()
    .ball(0.16, WHITE, 0, 0.17, 0, [0.75, 1, 1.5], 8)
    .ball(0.13, WHITE, 0, 0.2, 0.27, [0.85, 0.9, 1.2], 8)
    .cone(0.11, 0.22, WHITE, 0, 0.32, 0.17, [-0.55, 0, 0], 5)
    // The tail is a big curl.
    .ring(0.135, 0.036, WHITE, 0, 0.09, -0.32, [0, Math.PI / 2, 0], 12, Math.PI * 1.65)
    .ring(0.06, 0.026, WHITE, 0, 0.08, -0.32, [0, Math.PI / 2, 0], 9);
  for (const z of [-0.08, 0.05, 0.16])
    s.dot(0.05, 0xd6d6d6, 0, 0.33 - Math.abs(z) * 0.15, z - 0.06, [0.5, 1, 1.2]);
  for (const side of [-1, 1])
    for (const z of [0.12, -0.12])
      s.bar([side * 0.08, 0.13, z], [side * 0.1, 0, z + 0.03], 0.028, 0xd6d6d6, 4);
  return s;
}
/** Sticks out at the side and rolls around. */
export const chameleonEye = () =>
  sculpt()
    .ball(0.075, WHITE, 0, 0, 0, undefined, 6)
    .ball(0.046, 0xffffff, 0, 0, 0.048, [1, 1, 0.8], 5)
    .dot(0.034, DARK, 0, 0, 0.085);
