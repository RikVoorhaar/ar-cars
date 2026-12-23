import { sculpt, type Sculpt } from './sculpt.ts';
import { eyes, pair, type Design } from './zooKinds.ts';

/** The shapes of the animals on the far side of the railway; see zooKinds.ts. */
const DARK = 0x2b2430;
const WHITE = 0xffffff;
const HORN = 0xfff0cf;
const SIDES = [-1, 1] as const;

type Eyes = Design['eyes'];
/** Four legs: the same pair in front and behind. */
const fours = (
  color: number,
  x: number,
  r: number,
  h: number,
  front: number,
  hind: number,
  hoof = color,
): Design['legs'] => [
  { shape: pair(color, x, r, h, hoof), y: h, z: front },
  { shape: pair(color, x, r, h, hoof), y: h, z: -hind },
];

/** Long hair hanging down around a body, in locks of a few shades. */
function skirt(
  s: Sculpt,
  colors: readonly number[],
  x: number,
  y: number,
  z: number,
  length: number,
  n: number,
): Sculpt {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    s.cone(
      0.15,
      length * (0.9 + ((i * 5) % 3) * 0.12),
      colors[i % colors.length]!,
      Math.cos(a) * x,
      y - length / 2,
      Math.sin(a) * z,
      [Math.PI, a, 0],
      5,
    );
  }
  return s;
}

/** Shaggy, with a fringe between its eyes and horns out to both sides. */
export function highland(calf = false): Design {
  const fur = calf ? 0xe08a43 : 0xc9682b;
  const shade = calf ? 0xcd7634 : 0xb1561f;
  const e: Eyes = { x: 0.17, y: 0.0, z: 0.23, r: 0.05, lid: shade };
  const head = eyes(
    sculpt()
      .ball(0.26, fur, 0, 0.03, 0.05, [0.95, 1, 0.95], 8)
      .ball(0.17, 0xf0b9a0, 0, -0.14, 0.27, [1.1, 0.8, 0.9], 7),
    e,
  );
  for (const side of SIDES) {
    head
      .dot(0.028, 0x8a4a3c, side * 0.07, -0.12, 0.42)
      .ball(0.12, shade, side * 0.32, 0.06, -0.02, [1.4, 0.7, 0.5], 6);
    if (calf) head.dot(0.05, HORN, side * 0.17, 0.27, 0);
    else
      head
        .bar([side * 0.18, 0.2, 0], [side * 0.55, 0.23, 0.06], 0.05, HORN, 6)
        .bar([side * 0.54, 0.22, 0.06], [side * 0.72, 0.5, 0.12], 0.035, HORN, 5)
        .dot(0.035, 0x6b5648, side * 0.72, 0.51, 0.12);
  }
  // The fringe falls apart in the middle, so that we still see its eyes.
  for (const [x, turn] of [
    [-0.13, -0.42],
    [-0.05, -0.12],
    [0.05, 0.12],
    [0.13, 0.42],
  ] as const)
    head.cone(0.08, 0.3, x < 0 ? 0xdf8443 : fur, x, 0.13, 0.25, [Math.PI + 0.25, 0, turn], 5);
  head.ball(0.17, 0xdf8443, 0, 0.26, 0.08, [1.2, 0.55, 1], 7);
  return {
    body: skirt(
      sculpt()
        .ball(0.43, fur, 0, 0.8, -0.05, [0.95, 0.85, 1.4], 9)
        .bar([0, 0.95, -0.6], [0, 0.45, -0.72], 0.035, shade, 5)
        .ball(0.09, 0xdf8443, 0, 0.4, -0.73, [0.8, 1.6, 0.8], 5),
      [fur, shade, 0xdf8443],
      0.33,
      0.78,
      0.48,
      0.42,
      12,
    ),
    head,
    neck: [0.96, 0.62],
    eyes: e,
    legs: fours(shade, 0.22, 0.095, 0.46, 0.32, 0.38, 0x5b4034),
    height: 0.8,
    graze: 0.6,
    stride: 8,
  };
}

/** A dark rug on short legs, with horns that curl around its cheeks. */
export function muskOx(): Design {
  const fur = 0x54392a;
  const shade = 0x432c20;
  const e: Eyes = { x: 0.19, y: 0.02, z: 0.2, r: 0.05, lid: 0x6d4c38 };
  const head = eyes(
    sculpt()
      .ball(0.27, 0x6d4c38, 0, 0, 0.05, [0.95, 1, 1], 8)
      .ball(0.17, 0xe9dccb, 0, -0.14, 0.26, [1, 0.8, 0.9], 7)
      .ball(0.18, HORN, 0, 0.23, 0.06, [1.5, 0.45, 0.8], 7),
    e,
  );
  for (const side of SIDES)
    head
      .dot(0.03, DARK, side * 0.065, -0.11, 0.41)
      .dot(0.035, WHITE, side * 0.2, 0.02, 0.18, [1, 1.5, 0.6])
      .bar([side * 0.22, 0.23, 0.05], [side * 0.38, 0, 0.09], 0.06, HORN, 6)
      .bar([side * 0.38, 0.01, 0.09], [side * 0.52, 0.1, 0.24], 0.042, 0xe8d3a8, 5)
      .dot(0.04, 0x6b5648, side * 0.53, 0.12, 0.25);
  return {
    body: skirt(
      sculpt()
        .ball(0.48, fur, 0, 0.76, -0.08, [0.95, 0.88, 1.35], 9)
        .ball(0.34, 0x6d4c38, 0, 0.98, 0.26, [1, 0.75, 0.9], 8)
        .ball(0.3, 0xc7a67c, 0, 1.03, -0.14, [0.95, 0.5, 0.95], 8),
      [fur, shade, 0x614331],
      0.37,
      0.72,
      0.5,
      0.56,
      14,
    ),
    head,
    neck: [0.82, 0.62],
    eyes: e,
    legs: fours(0xe9dccb, 0.22, 0.095, 0.34, 0.3, 0.4, 0x3a2b24),
    height: 0.75,
    graze: 0.5,
    stride: 9,
  };
}

/** Antlers like open hands. */
export function moose(): Design {
  const fur = 0x7a5138;
  const e: Eyes = { x: 0.14, y: 0.08, z: 0.13, r: 0.048, lid: 0x694430 };
  const head = eyes(
    sculpt()
      .ball(0.2, fur, 0, 0.04, 0.02, [0.95, 1, 1.1], 8)
      .ball(0.19, 0x94674a, 0, -0.09, 0.32, [0.9, 0.85, 1.25], 8)
      .ball(0.08, fur, 0, -0.3, 0.12, [0.7, 1.7, 0.7], 6),
    e,
  );
  for (const side of SIDES) {
    head
      .dot(0.035, 0x4c3224, side * 0.09, -0.05, 0.51)
      .ball(0.1, fur, side * 0.23, 0.14, -0.04, [1.4, 0.6, 0.5], 6)
      .bar([side * 0.1, 0.2, 0], [side * 0.32, 0.35, 0], 0.04, 0xe6c796, 5)
      .ball(0.24, 0xe6c796, side * 0.52, 0.45, 0, [1.05, 0.75, 0.22], 8);
    for (let i = 0; i < 4; i++)
      head.cone(
        0.055,
        0.24,
        HORN,
        side * (0.38 + i * 0.12),
        0.66 - i * 0.045,
        0,
        [0, 0, -side * (0.05 + i * 0.28)],
        5,
      );
  }
  return {
    body: sculpt()
      .ball(0.38, fur, 0, 1.02, -0.1, [0.9, 0.88, 1.45], 9)
      .ball(0.32, 0x694430, 0, 1.13, 0.25, [0.9, 0.95, 0.9], 8)
      .bar([0, 1.12, 0.36], [0, 1.3, 0.6], 0.16, fur, 7)
      .ball(0.07, 0x94674a, 0, 1.12, -0.64, [0.8, 1.2, 0.8], 5),
    head,
    neck: [1.36, 0.62],
    eyes: e,
    legs: fours(0xb59a84, 0.19, 0.075, 0.76, 0.3, 0.42, 0x4c3224),
    height: 1.05,
    graze: 0.35,
    stride: 7,
  };
}

/** A red harness with bells, ready for the winter. */
export function reindeer(): Design {
  const fur = 0xa57c5a;
  const e: Eyes = { x: 0.125, y: 0.07, z: 0.13, r: 0.048, lid: 0x8f6747 };
  const head = eyes(
    sculpt()
      .ball(0.19, fur, 0, 0.03, 0.03, [0.95, 1, 1.05], 8)
      .ball(0.13, 0xf1e2cf, 0, -0.05, 0.24, [0.95, 0.8, 1.15], 7)
      .dot(0.055, 0x4c3224, 0, 0, 0.38, [1.2, 0.9, 0.8]),
    e,
  );
  for (const side of SIDES) {
    const up = (
      from: readonly [number, number, number],
      to: readonly [number, number, number],
      r = 0.026,
    ) => head.bar([side * from[0], from[1], from[2]], [side * to[0], to[1], to[2]], r, 0xe6c796, 4);
    up([0.07, 0.18, 0], [0.24, 0.46, -0.1], 0.032);
    up([0.24, 0.45, -0.1], [0.3, 0.78, 0]);
    up([0.2, 0.4, -0.08], [0.36, 0.5, 0.05]);
    up([0.27, 0.6, -0.05], [0.42, 0.72, -0.03]);
    up([0.11, 0.26, -0.02], [0.13, 0.4, 0.14]);
    head.ball(0.08, fur, side * 0.21, 0.13, -0.04, [1.5, 0.6, 0.5], 6);
  }
  const body = sculpt()
    .ball(0.31, fur, 0, 0.78, -0.05, [0.9, 0.9, 1.4], 8)
    .ball(0.24, 0xf1e2cf, 0, 0.84, 0.3, [0.95, 1.05, 0.8], 7)
    .bar([0, 0.88, 0.3], [0, 1.04, 0.44], 0.13, 0xf1e2cf, 7)
    .ball(0.08, WHITE, 0, 0.88, -0.48, [0.8, 1.2, 0.8], 5)
    .ring(0.29, 0.035, 0xe5414b, 0, 0.8, 0.1, [0.1, 0, 0], 12);
  for (const side of SIDES)
    for (const y of [0.72, 0.9]) body.dot(0.05, 0xffd23f, side * (y > 0.8 ? 0.27 : 0.29), y, 0.1);
  return {
    body,
    head,
    neck: [1.1, 0.46],
    eyes: e,
    legs: fours(0x8f6747, 0.15, 0.062, 0.58, 0.26, 0.34, 0x4c3224),
    height: 0.85,
    graze: 0.5,
  };
}

/** A loaf with a blunt nose that nothing can upset. */
export function capybara(baby = false): Design {
  const fur = baby ? 0xc08a55 : 0xa9713f;
  const e: Eyes = { x: 0.155, y: 0.11, z: 0.1, r: 0.042, lid: 0x94602f };
  const head = eyes(
    sculpt()
      .ball(0.2, fur, 0, 0.03, 0.02, [0.95, 0.95, 1.1], 8)
      .ball(0.17, 0x94602f, 0, -0.01, 0.24, [0.95, 0.95, 0.95], 8)
      .dot(0.045, DARK, 0, 0.06, 0.39, [1.6, 0.8, 0.6]),
    e,
  );
  for (const side of SIDES) head.ball(0.055, 0x7f5027, side * 0.13, 0.22, -0.05, [1, 1, 0.6], 5);
  return {
    body: sculpt()
      .ball(0.33, fur, 0, 0.45, -0.08, [0.95, 0.88, 1.4], 9)
      .ball(0.25, 0xc89a67, 0, 0.33, -0.05, [0.95, 0.7, 1.5], 7),
    head,
    neck: [0.62, 0.38],
    eyes: e,
    legs: fours(0x94602f, 0.17, 0.075, 0.24, 0.24, 0.36, 0x6d4422),
    height: 0.45,
    graze: 0.35,
  };
}
export const orange = (r = 0.12) =>
  sculpt()
    .ball(r, 0xff9a26, 0, 0, 0, undefined, 7)
    .ball(r * 0.42, 0x4fae52, r * 0.3, r * 0.98, 0, [1.4, 0.3, 0.8], 5);

/** Half of it is nose and the other half is tail. */
export function anteater(): Design {
  const fur = 0x9b8f8a;
  const e: Eyes = { x: 0.105, y: 0.05, z: 0.1, r: 0.04, lid: 0x877b76 };
  const head = eyes(
    sculpt()
      .ball(0.16, fur, 0, 0.01, 0, [0.95, 1, 1.15], 8)
      .tube(0.055, 0.115, 0.56, 0xb7aca6, 0, -0.07, 0.36, [Math.PI / 2 + 0.16, 0, 0], 8)
      .dot(0.055, DARK, 0, -0.115, 0.64),
    e,
  );
  for (const side of SIDES) head.ball(0.055, 0x7d716c, side * 0.13, 0.13, -0.05, [1, 1, 0.6], 5);
  const body = sculpt()
    .ball(0.31, fur, 0, 0.56, -0.05, [0.85, 0.9, 1.45], 9)
    .ball(0.21, fur, 0, 0.64, 0.33, [0.9, 0.95, 1], 7);
  // A black band with white edges from the chest to the back.
  for (const side of SIDES)
    body
      .bar([side * 0.17, 0.52, 0.42], [side * 0.22, 0.75, -0.12], 0.09, WHITE, 6)
      .bar([side * 0.19, 0.51, 0.42], [side * 0.245, 0.74, -0.1], 0.07, 0x37313c, 6);
  return {
    body,
    head,
    neck: [0.68, 0.52],
    eyes: e,
    legs: [
      { shape: pair(0xd9d0ca, 0.17, 0.08, 0.4, 0x5b514e), y: 0.4, z: 0.28 },
      { shape: pair(0x877b76, 0.17, 0.09, 0.4, 0x5b514e), y: 0.4, z: -0.32 },
    ],
    height: 0.6,
    graze: 0.4,
  };
}
export const plume = () => {
  const s = sculpt().ball(0.21, 0x877b76, 0, 0, -0.3, [0.5, 1.1, 1.7], 8);
  for (let i = 0; i < 6; i++)
    s.cone(
      0.1,
      0.42,
      i % 2 ? 0x6f6460 : 0x9b8f8a,
      (i % 2 ? 1 : -1) * 0.03,
      -0.16,
      -0.08 - i * 0.11,
      [Math.PI - 0.5, 0, 0],
      5,
    );
  return s;
};

/** Nobody knows what it is: small and fuzzy, with a scarf and ears like dinner plates. */
export function bigEars(): Design {
  const fur = 0x8a5533;
  const face = 0xf4c596;
  const e: Eyes = { x: 0.1, y: 0.02, z: 0.295, r: 0.055, lid: face };
  const head = eyes(
    sculpt()
      .ball(0.28, fur, 0, 0.03, 0, [1.05, 0.98, 0.95], 9)
      .ball(0.225, face, 0, -0.03, 0.125, [1.1, 0.98, 0.85], 9)
      .dot(0.04, 0x5a3420, 0, -0.04, 0.325, [1.3, 0.8, 0.8])
      .ring(0.055, 0.013, 0xb5523f, 0, -0.105, 0.31, [Math.PI, 0, 0], 8)
      .cone(0.06, 0.16, 0xa56a41, 0.02, 0.34, 0.02, [0, 0, -0.3], 5)
      .cone(0.05, 0.13, 0xa56a41, -0.05, 0.33, 0.02, [0, 0, 0.4], 5),
    e,
  );
  for (const side of SIDES) head.dot(0.035, 0xff9d8a, side * 0.17, -0.07, 0.26, [1, 0.7, 0.5]);
  const body = sculpt()
    .ball(0.25, fur, 0, 0.34, 0, [1, 1.15, 0.9], 9)
    .ball(0.18, face, 0, 0.32, 0.09, [0.95, 1.1, 0.85], 7)
    .ring(0.17, 0.055, 0x37b3a4, 0, 0.56, 0.02, [Math.PI / 2, 0, 0], 12)
    .box(0.1, 0.24, 0.04, 0x37b3a4, 0.11, 0.43, 0.23, [-0.2, 0, 0.15])
    .box(0.105, 0.05, 0.045, 0xffe08a, 0.125, 0.34, 0.25, [-0.2, 0, 0.15])
    .ball(0.1, 0xa56a41, 0, 0.22, -0.26, undefined, 6);
  return {
    body,
    head,
    neck: [0.8, 0.02],
    eyes: e,
    legs: [{ shape: pair(fur, 0.12, 0.08, 0.14, 0xa56a41), y: 0.14, z: 0.03 }],
    height: 0.6,
    graze: 0,
  };
}
export const plate = () =>
  sculpt()
    .ball(0.29, 0x8a5533, 0, 0, 0, [1, 1, 0.24], 10)
    .ball(0.21, 0xf4c596, 0, 0, 0.045, [1, 1, 0.2], 9);
export const arm = (color: number, length: number, r: number, hand = color) =>
  sculpt()
    .tube(r, r * 0.85, length, color, 0, -length / 2, 0, undefined, 6, true)
    .ball(r * 1.15, hand, 0, -length, 0, undefined, 6);
export const crate = () => {
  const s = sculpt().box(0.68, 0.05, 0.5, 0xb07a45, 0, 0.03, 0);
  for (const y of [0.1, 0.23, 0.36])
    for (const side of SIDES)
      s.box(0.7, 0.1, 0.035, y === 0.23 ? 0xe2b477 : 0xd39d5d, 0, y, side * 0.25).box(
        0.035,
        0.1,
        0.5,
        y === 0.23 ? 0xe2b477 : 0xd39d5d,
        side * 0.34,
        y,
        0,
      );
  for (const x of SIDES)
    for (const z of SIDES) s.box(0.06, 0.44, 0.06, 0xb07a45, x * 0.33, 0.22, z * 0.24);
  for (let i = 0; i < 12; i++)
    s.attach(
      orange(0.115),
      ((i % 4) - 1.5) * 0.16,
      0.36 + (i % 3 === 1 ? 0.07 : 0),
      (Math.floor(i / 4) - 1) * 0.155,
    );
  return s;
};

const SLOTH = 0xa68f73;
/** Hangs on its back from y = 0: feet up, belly up and a face that looks at us. */
export function sloth(): { body: Sculpt; head: Sculpt; eyes: Eyes; limb: Sculpt } {
  const e: Eyes = { x: 0.095, y: 0.035, z: 0.195, r: 0.042, lid: 0x5d4a3a };
  const head = sculpt()
    .ball(0.23, SLOTH, 0, 0, 0, [1.05, 0.98, 0.9], 9)
    .ball(0.185, 0xf3e3c8, 0, -0.01, 0.075, [1.05, 0.9, 0.8], 8)
    .dot(0.045, DARK, 0, -0.02, 0.24, [1.3, 0.8, 0.7])
    .ring(0.07, 0.013, 0x6b4a38, 0, -0.045, 0.215, [Math.PI, 0, 0], 8);
  for (const side of SIDES)
    head.ball(0.07, 0x5d4a3a, side * 0.115, 0.025, 0.165, [1.25, 0.75, 0.6], 6);
  return {
    body: sculpt()
      .ball(0.3, SLOTH, 0, 0, 0, [1.35, 0.85, 0.9], 9)
      .ball(0.22, 0xc4af92, 0.02, 0.05, 0.1, [1.3, 0.8, 0.85], 7),
    head: eyes(head, e),
    eyes: e,
    limb: sculpt()
      .bar([0, 0, 0], [0, 0.4, 0], 0.075, 0x968064, 6)
      .bar([0, 0.38, 0.02], [0, 0.5, 0.09], 0.035, 0xfff0cf, 4)
      .bar([0.05, 0.38, 0.02], [0.05, 0.49, 0.09], 0.03, 0xfff0cf, 4),
  };
}

/** Along +z, on a branch. */
export const toucan = () => {
  const e: Eyes = { x: 0.085, y: 0.43, z: 0.13, r: 0.035, lid: WHITE };
  const s = sculpt()
    .ball(0.17, 0x2f2a3c, 0, 0.18, 0, [0.9, 1.2, 1], 8)
    .ball(0.13, WHITE, 0, 0.28, 0.07, [0.9, 1.05, 0.85], 7)
    .ball(0.12, 0x2f2a3c, 0, 0.42, 0.04, undefined, 7)
    .box(0.12, 0.05, 0.3, 0x2f2a3c, 0, 0.06, -0.22, [0.5, 0, 0])
    .ball(0.09, 0xff9a26, 0, 0.41, 0.27, [0.65, 0.95, 1.9], 7)
    .ball(0.06, 0xffd23f, 0, 0.46, 0.25, [0.7, 0.7, 2], 6)
    .dot(0.045, DARK, 0, 0.375, 0.43, [0.8, 1, 0.8]);
  for (const side of SIDES)
    s.dot(0.055, 0x5fc7f2, side * 0.078, 0.43, 0.1, [0.6, 1.1, 1]).dot(
      0.03,
      0x4f8ff0,
      side * 0.05,
      0,
      0.05,
      [0.8, 0.8, 1.8],
    );
  return eyes(s, e);
};
export const toucanWing = () => sculpt().ball(0.13, 0x3d374f, 0, -0.1, -0.02, [0.3, 1.25, 0.9], 6);

/** Dressed in black, with a white blanket. */
export function tapir(): Design {
  const black = 0x3f3a49;
  const e: Eyes = { x: 0.125, y: 0.07, z: 0.11, r: 0.045, lid: 0x57516a };
  const head = eyes(
    sculpt()
      .ball(0.19, black, 0, 0.02, 0.02, [0.92, 1, 1.15], 8)
      .ball(0.12, 0x57516a, 0, -0.06, 0.23, [0.9, 0.85, 1.1], 7)
      .bar([0, -0.05, 0.28], [0, -0.17, 0.41], 0.06, 0x57516a, 6)
      .dot(0.035, 0xf3a9b5, 0, -0.18, 0.42),
    e,
  );
  for (const side of SIDES)
    head
      .ball(0.07, black, side * 0.14, 0.2, -0.04, [0.9, 1.2, 0.5], 6)
      .dot(0.03, WHITE, side * 0.15, 0.25, -0.02);
  // Eyes on black need something light around them.
  for (const side of SIDES) head.dot(0.05, 0xe9e4f2, side * 0.12, 0.07, 0.1, [0.9, 1.25, 0.8]);
  return {
    body: sculpt()
      .ball(0.32, black, 0, 0.55, 0.12, [0.9, 0.9, 1.1], 8)
      .ball(0.335, WHITE, 0, 0.56, -0.17, [0.92, 0.92, 1.1], 9)
      .dot(0.06, black, 0, 0.6, -0.54),
    head,
    neck: [0.7, 0.42],
    eyes: e,
    legs: fours(black, 0.17, 0.085, 0.36, 0.24, 0.34, 0x2b2430),
    height: 0.55,
    graze: 0.4,
  };
}

export function redPanda(): Design {
  const fur = 0xd2602a;
  const e: Eyes = { x: 0.095, y: 0.03, z: 0.185, r: 0.042, lid: fur };
  const head = sculpt()
    .ball(0.21, fur, 0, 0.02, 0, [1.1, 0.95, 0.92], 8)
    .ball(0.1, WHITE, 0, -0.06, 0.16, [1.1, 0.8, 0.9], 7)
    .dot(0.038, DARK, 0, -0.02, 0.255, [1.3, 0.85, 0.7]);
  for (const side of SIDES)
    head
      .ball(0.075, WHITE, side * 0.16, -0.05, 0.12, [0.9, 0.9, 0.6], 6)
      .dot(0.035, WHITE, side * 0.09, 0.115, 0.17, [1.2, 0.7, 0.6])
      .cone(0.09, 0.17, WHITE, side * 0.17, 0.22, 0, [0, 0, -side * 0.35], 5)
      .cone(0.055, 0.11, 0x6b2f1c, side * 0.17, 0.21, 0.035, [0, 0, -side * 0.35], 5);
  return {
    body: sculpt()
      .ball(0.22, fur, 0, 0.38, -0.02, [0.9, 0.9, 1.4], 8)
      .ball(0.16, 0x4a2a22, 0, 0.3, 0.02, [0.95, 0.8, 1.55], 7),
    head: eyes(head, e),
    neck: [0.52, 0.29],
    eyes: e,
    legs: fours(0x4a2a22, 0.12, 0.065, 0.26, 0.18, 0.24),
    height: 0.42,
    graze: 0.4,
  };
}
/** A tail of rings, straight back from its origin. */
export const ringed = (a: number, b: number, r: number, length: number, end = b) => {
  const s = sculpt();
  const n = 6;
  for (let i = 0; i < n; i++)
    s.tube(
      r * (i === 0 ? 0.7 : 1),
      r * (i === n - 1 ? 0.8 : 1),
      length / n,
      i % 2 ? b : a,
      0,
      0,
      (-length * (i + 0.5)) / n,
      [Math.PI / 2, 0, 0],
      7,
      true,
    );
  return s.ball(r * 0.8, end, 0, 0, -length, undefined, 6);
};

export function alpaca(wool: number, face: number): Design {
  const e: Eyes = { x: 0.105, y: 0.05, z: 0.12, r: 0.042, lid: face };
  const head = sculpt()
    .ball(0.15, face, 0, 0.02, 0.03, [0.95, 1, 1.1], 8)
    .ball(0.09, face, 0, -0.03, 0.18, [0.95, 0.8, 1], 6)
    .dot(0.028, 0x5b4238, 0, 0, 0.27, [1.4, 0.8, 0.7])
    .ball(0.15, wool, 0, 0.17, -0.01, [1.1, 0.75, 1], 7)
    .ball(0.1, wool, 0.03, 0.26, 0.04, undefined, 6);
  for (const side of SIDES)
    head.cone(0.045, 0.17, face, side * 0.12, 0.25, -0.05, [0, 0, -side * 0.25], 5);
  const body = sculpt()
    .ball(0.3, wool, 0, 0.72, -0.05, [0.95, 0.9, 1.25], 8)
    .ball(0.13, wool, 0, 0.8, -0.42, undefined, 6);
  for (let i = 0; i < 4; i++)
    body.ball(0.16 - i * 0.008, wool, 0, 0.86 + i * 0.13, 0.27 + i * 0.03, undefined, 7);
  for (const side of SIDES)
    for (const z of [-0.22, 0.1]) body.ball(0.17, wool, side * 0.17, 0.66, z, undefined, 6);
  return {
    body,
    head: eyes(head, e),
    neck: [1.34, 0.38],
    eyes: e,
    legs: fours(wool, 0.14, 0.085, 0.5, 0.2, 0.28, face),
    height: 0.85,
    graze: 0.2,
  };
}

/** Lies on its back in the water, along x, with a shell on its belly. */
export function otter(): { body: Sculpt; head: Sculpt; eyes: Eyes } {
  const fur = 0x7d5238;
  const e: Eyes = { x: 0.085, y: 0.045, z: 0.145, r: 0.038, lid: 0xe2c19c };
  const head = sculpt()
    .ball(0.18, 0xe2c19c, 0, 0, 0, [1.05, 0.95, 0.92], 8)
    .ball(0.165, fur, 0, 0.06, -0.045, [1.12, 0.95, 0.95], 8)
    .ball(0.075, WHITE, 0, -0.045, 0.14, [1.25, 0.8, 0.8], 6)
    .dot(0.036, DARK, 0, -0.01, 0.205, [1.3, 0.9, 0.7]);
  for (const side of SIDES) head.dot(0.045, fur, side * 0.17, 0.1, -0.03);
  return {
    body: sculpt()
      .ball(0.21, fur, 0, 0, 0, [0.95, 0.75, 1.9], 8)
      .ball(0.17, 0xc99b72, 0, 0.055, 0.02, [0.9, 0.7, 1.9], 7)
      .bar([0, 0, 0.34], [0, 0.06, 0.78], 0.055, fur, 6)
      .ball(0.07, fur, -0.1, 0.09, 0.4, [0.8, 0.8, 1.4], 5)
      .ball(0.07, fur, 0.1, 0.09, 0.4, [0.8, 0.8, 1.4], 5),
    head: eyes(head, e),
    eyes: e,
  };
}
export const shell = () =>
  sculpt()
    .ball(0.09, 0xffb3c7, 0, 0, 0, [1.2, 0.5, 1], 7)
    .ball(0.06, 0xffe1e9, 0, 0.03, 0, [1.2, 0.4, 1], 6);

export function boar(piglet = false): Design {
  const fur = piglet ? 0xc98d56 : 0x6d5648;
  const e: Eyes = { x: 0.125, y: 0.07, z: 0.13, r: 0.042, lid: fur };
  const head = sculpt()
    .ball(0.21, fur, 0, 0.02, 0.02, [0.92, 0.95, 1.15], 8)
    .tube(0.085, 0.13, 0.24, 0x8c7060, 0, -0.05, 0.29, [Math.PI / 2, 0, 0], 8)
    .tube(0.095, 0.09, 0.05, 0xe99a9a, 0, -0.05, 0.42, [Math.PI / 2, 0, 0], 8);
  for (const side of SIDES) {
    head
      .dot(0.02, 0x7a3b44, side * 0.035, -0.045, 0.45)
      .cone(0.075, 0.17, fur, side * 0.14, 0.23, -0.03, [0, 0, -side * 0.3], 5);
    if (!piglet) head.cone(0.03, 0.15, WHITE, side * 0.12, -0.04, 0.34, [0.2, 0, -side * 0.4], 5);
  }
  const body = sculpt().ball(0.34, fur, 0, 0.52, -0.05, [0.85, 0.92, 1.35], 9);
  if (piglet)
    for (const x of [-0.17, 0, 0.17])
      body.bar(
        [x, 0.83 - Math.abs(x) * 0.5, 0.2],
        [x, 0.83 - Math.abs(x) * 0.5, -0.3],
        0.035,
        0xfff0cf,
        4,
      );
  else
    for (let i = 0; i < 6; i++)
      body.cone(
        0.07,
        0.2,
        0x4f3d33,
        0,
        0.86 - Math.abs(i - 1.5) * 0.02,
        0.3 - i * 0.12,
        [-0.4, 0, 0],
        4,
      );
  body.bar([0, 0.6, -0.48], [0.05, 0.74, -0.58], 0.022, fur, 4);
  return {
    body,
    head: eyes(head, e),
    neck: [0.6, 0.4],
    eyes: e,
    legs: fours(piglet ? 0xb0743f : 0x4f3d33, 0.16, 0.07, 0.28, 0.22, 0.3, 0x3b2d27),
    height: 0.5,
    graze: 0.45,
  };
}

export function walrus(): Design {
  const skin = 0xa9775f;
  const e: Eyes = { x: 0.13, y: 0.13, z: 0.2, r: 0.045, lid: 0x986750 };
  const head = eyes(
    sculpt()
      .ball(0.26, skin, 0, 0.05, 0.02, [0.95, 0.95, 0.95], 8)
      .dot(0.045, DARK, 0, 0.08, 0.285, [1.4, 0.8, 0.7]),
    e,
  );
  for (const side of SIDES) {
    head
      .ball(0.13, 0xd9ab8e, side * 0.09, -0.03, 0.22, [0.95, 0.85, 0.85], 7)
      .cone(0.04, 0.36, HORN, side * 0.09, -0.27, 0.25, [Math.PI - 0.08, 0, 0], 6);
    for (let i = 0; i < 3; i++)
      head.bar(
        [side * 0.15, -0.02 - i * 0.03, 0.29],
        [side * 0.32, 0.01 - i * 0.06, 0.31],
        0.009,
        WHITE,
        3,
      );
  }
  return {
    body: sculpt()
      .ball(0.45, skin, 0, 0.38, 0.05, [1, 0.88, 1.1], 9)
      .ball(0.33, skin, 0, 0.6, 0.27, [0.95, 1, 0.8], 8)
      .ball(0.3, 0xc48f74, 0, 0.42, 0.3, [0.95, 1, 0.75], 8)
      .ball(0.3, skin, 0, 0.24, -0.42, [0.9, 0.7, 1.2], 8)
      .ball(0.15, 0x986750, -0.13, 0.12, -0.78, [0.8, 0.3, 1.3], 6)
      .ball(0.15, 0x986750, 0.13, 0.12, -0.78, [0.8, 0.3, 1.3], 6),
    head,
    neck: [0.92, 0.36],
    eyes: e,
    legs: [],
    height: 0.6,
    graze: 0.15,
  };
}
export const walrusFlipper = () => sculpt().ball(0.17, 0x986750, 0, -0.17, 0, [0.4, 1.35, 0.85], 6);

export function lemur(): Design {
  const fur = 0xa9adb8;
  const e: Eyes = { x: 0.075, y: 0.03, z: 0.145, r: 0.042, lid: 0x3b3644 };
  const head = sculpt()
    .ball(0.17, WHITE, 0, 0, 0, [1, 0.98, 0.92], 8)
    .ball(0.14, fur, 0, 0.07, -0.04, [1.05, 0.9, 0.95], 7)
    .ball(0.06, 0x3b3644, 0, -0.045, 0.15, [0.9, 0.8, 1.1], 6);
  for (const side of SIDES)
    head
      .ball(0.06, 0x3b3644, side * 0.075, 0.025, 0.11, [1, 1.1, 0.6], 6)
      .dot(0.052, 0xffb52e, side * 0.078, 0.03, 0.13, [0.95, 1.15, 0.6])
      .ball(0.06, WHITE, side * 0.14, 0.15, -0.02, [0.8, 1.2, 0.5], 5);
  return {
    body: sculpt()
      .ball(0.18, fur, 0, 0.42, -0.03, [0.88, 0.95, 1.35], 8)
      .ball(0.12, WHITE, 0, 0.36, 0.04, [0.9, 0.9, 1.4], 6),
    head: eyes(head, e),
    neck: [0.58, 0.2],
    eyes: e,
    legs: fours(0xc3c6cf, 0.1, 0.045, 0.3, 0.14, 0.2, 0x3b3644),
    height: 0.45,
    graze: 0.4,
  };
}

export function porcupine(): Design {
  const fur = 0x6a5548;
  const e: Eyes = { x: 0.09, y: 0.05, z: 0.125, r: 0.04, lid: fur };
  const head = sculpt()
    .ball(0.15, 0x8c7462, 0, 0, 0.02, [0.95, 0.92, 1.15], 8)
    .dot(0.045, DARK, 0, 0.005, 0.2, [1.3, 0.9, 0.8]);
  for (const side of SIDES) head.dot(0.045, 0xc9a98d, side * 0.12, 0.08, -0.03);
  return {
    body: sculpt().ball(0.26, fur, 0, 0.32, -0.04, [0.95, 0.9, 1.2], 8),
    head: eyes(head, e),
    neck: [0.33, 0.27],
    eyes: e,
    legs: fours(0x8c7462, 0.13, 0.055, 0.16, 0.16, 0.2),
    height: 0.38,
    graze: 0.3,
  };
}
/** All of its needles, from the middle of its body: they stand up when it puffs itself up. */
export const quills = () => {
  const s = sculpt();
  for (let ring = 0; ring < 4; ring++) {
    const n = [5, 7, 7, 6][ring]!;
    const back = 0.15 + ring * 0.42;
    for (let i = 0; i < n; i++) {
      const a = ((i + (ring % 2) * 0.5) / (n - 0.5) - 0.5) * Math.PI * 1.05;
      const y = Math.cos(a) * Math.cos(back - 0.6);
      const x = Math.sin(a) * Math.cos(back - 0.6);
      const z = -Math.sin(back - 0.6);
      const at = (r: number, tail: number) => [x * r, y * r, z * r * 1.25 - tail] as const;
      s.bar(at(0.2, 0), at(0.4, 0.09), 0.02, 0x3d322c, 3).bar(
        at(0.4, 0.09),
        at(0.52, 0.16),
        0.014,
        0xfff6df,
        3,
      );
    }
  }
  return s;
};

export function armadillo(): Design {
  const skin = 0xd9b28f;
  const e: Eyes = { x: 0.075, y: 0.04, z: 0.1, r: 0.034, lid: skin };
  const head = sculpt()
    .ball(0.12, skin, 0, 0.01, 0.01, [0.9, 0.95, 1.1], 7)
    .cone(0.075, 0.2, skin, 0, -0.03, 0.18, [Math.PI / 2, 0, 0], 7)
    .dot(0.032, 0xe98a8a, 0, -0.03, 0.28);
  for (const side of SIDES)
    head.ball(0.045, 0xc7977a, side * 0.075, 0.15, -0.04, [0.8, 1.7, 0.5], 5);
  return {
    body: sculpt()
      .ball(0.2, skin, 0, 0.23, 0, [0.95, 0.8, 1.3], 7)
      .cone(0.05, 0.3, 0xc7977a, 0, 0.18, -0.4, [-Math.PI / 2, 0, 0], 6),
    head: eyes(head, e),
    neck: [0.27, 0.25],
    eyes: e,
    legs: fours(skin, 0.11, 0.05, 0.14, 0.13, 0.15, 0xc7977a),
    height: 0.35,
    graze: 0.2,
  };
}
/** Its armor around the origin: bands on a dome, or a whole ball when it is rolled up. */
export const armor = (ball: boolean) => {
  const s = sculpt().ball(0.25, 0x9c7a92, 0, 0, 0, ball ? [1, 1, 1] : [1, 0.85, 1.2], 10);
  for (let i = 0; i < (ball ? 6 : 5); i++) {
    const z = (i - (ball ? 2.5 : 2)) * 0.08;
    const r = Math.sqrt(Math.max(0, 1 - (z / (ball ? 0.25 : 0.3)) ** 2)) * 0.25;
    s.ring(r, 0.018, i % 2 ? 0xc7a5bd : 0x7f6078, 0, 0, z, undefined, 12);
  }
  return s;
};

/** Hugs a trunk that stands behind it. */
export function koala(): { body: Sculpt; head: Sculpt; eyes: Eyes } {
  const fur = 0xa3aebb;
  const e: Eyes = { x: 0.105, y: 0.045, z: 0.17, r: 0.04, lid: fur };
  const head = sculpt()
    .ball(0.21, fur, 0, 0, 0, [1.08, 0.95, 0.9], 8)
    .ball(0.065, 0x3b3644, 0, -0.01, 0.195, [0.85, 1.35, 0.7], 7);
  for (const side of SIDES)
    head
      .ball(0.13, fur, side * 0.24, 0.13, -0.02, [1, 1, 0.5], 7)
      .ball(0.09, 0xf4d5dc, side * 0.24, 0.125, 0.03, [1, 1, 0.4], 6);
  return {
    body: sculpt()
      .ball(0.23, fur, 0, 0.25, 0, [0.95, 1.15, 0.9], 8)
      .ball(0.16, WHITE, 0, 0.27, 0.1, [0.95, 1.2, 0.75], 7)
      .ball(0.09, 0x8794a3, -0.2, 0.08, -0.05, [0.9, 0.8, 1.6], 6)
      .ball(0.09, 0x8794a3, 0.2, 0.08, -0.05, [0.9, 0.8, 1.6], 6),
    head: eyes(head, e),
    eyes: e,
  };
}

export function beaver(): Design {
  const fur = 0x86563a;
  const e: Eyes = { x: 0.105, y: 0.07, z: 0.13, r: 0.04, lid: fur };
  const head = sculpt()
    .ball(0.18, fur, 0, 0.02, 0, [1, 0.95, 1], 8)
    .ball(0.1, 0xb98a63, 0, -0.04, 0.14, [1.25, 0.8, 0.9], 7)
    .dot(0.045, DARK, 0, 0.02, 0.225, [1.3, 0.85, 0.7])
    .box(0.045, 0.1, 0.03, 0xfff3c9, -0.026, -0.12, 0.2)
    .box(0.045, 0.1, 0.03, 0xfff3c9, 0.026, -0.12, 0.2);
  for (const side of SIDES) head.dot(0.048, 0x6d432b, side * 0.15, 0.16, -0.03);
  return {
    body: sculpt()
      .ball(0.26, fur, 0, 0.27, -0.03, [0.95, 0.92, 1.25], 8)
      .ball(0.18, 0xb98a63, 0, 0.24, 0.1, [0.95, 0.9, 1.1], 7),
    head: eyes(head, e),
    neck: [0.43, 0.24],
    eyes: e,
    legs: [],
    height: 0.4,
    graze: 0.1,
  };
}
export const paddle = () => {
  const s = sculpt().ball(0.17, 0x5a4640, 0, 0, -0.27, [0.85, 0.16, 1.7], 8);
  for (let i = 0; i < 4; i++) s.box(0.22, 0.012, 0.015, 0x7a625a, 0, 0.026, -0.12 - i * 0.09);
  return s;
};
export const lodge = () => {
  const s = sculpt().ball(0.5, 0x8a6a48, 0, 0, 0, [1.1, 0.75, 0.95], 8);
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4;
    const r = 0.1 + ((i * 3) % 8) * 0.055;
    const y = 0.4 - r * 0.55;
    s.bar(
      [Math.cos(a) * r - 0.2, y, Math.sin(a) * r - 0.12],
      [Math.cos(a) * r + 0.2, y + 0.06 * ((i % 3) - 1), Math.sin(a) * r + 0.12 * (i % 2 ? 1 : -1)],
      0.032,
      [0xc99a63, 0xa9784a, 0xe0b981][i % 3]!,
      4,
    );
  }
  return s;
};

export function fennec(): Design {
  const fur = 0xf5cf94;
  const e: Eyes = { x: 0.075, y: 0.03, z: 0.12, r: 0.04, lid: fur };
  const head = sculpt()
    .ball(0.15, fur, 0, 0, 0, [1.05, 0.92, 0.95], 8)
    .cone(0.075, 0.17, WHITE, 0, -0.045, 0.17, [Math.PI / 2, 0, 0], 7)
    .dot(0.03, DARK, 0, -0.03, 0.25);
  for (const side of SIDES)
    head
      .cone(0.105, 0.36, fur, side * 0.15, 0.25, -0.02, [0, 0, -side * 0.38], 6)
      .cone(0.065, 0.27, 0xffb9b0, side * 0.152, 0.235, 0.035, [0, 0, -side * 0.38], 5);
  return {
    body: sculpt()
      .ball(0.16, fur, 0, 0.32, -0.02, [0.85, 0.9, 1.4], 8)
      .ball(0.11, WHITE, 0, 0.3, 0.1, [0.85, 0.9, 1], 6)
      .ball(0.09, fur, 0, 0.36, -0.34, [0.9, 0.9, 1.7], 6)
      .dot(0.065, 0x5b4238, 0, 0.38, -0.49),
    head: eyes(head, e),
    neck: [0.48, 0.2],
    eyes: e,
    legs: fours(0xe7b97a, 0.085, 0.04, 0.22, 0.13, 0.17),
    height: 0.4,
    graze: 0.4,
  };
}

export function raccoon(): Design {
  const fur = 0x8d919d;
  const e: Eyes = { x: 0.085, y: 0.025, z: 0.16, r: 0.038, lid: 0x35313f };
  const head = sculpt()
    .ball(0.18, fur, 0, 0.02, 0, [1.12, 0.92, 0.92], 8)
    .ball(0.085, WHITE, 0, -0.05, 0.15, [1.1, 0.8, 1.05], 7)
    .dot(0.034, DARK, 0, -0.02, 0.24, [1.3, 0.9, 0.7]);
  for (const side of SIDES)
    head
      .dot(0.07, WHITE, side * 0.1, 0.075, 0.115, [1.2, 0.6, 0.6])
      .ball(0.075, 0x35313f, side * 0.11, 0.02, 0.115, [1.25, 0.8, 0.65], 6)
      .dot(0.045, WHITE, side * 0.087, 0.028, 0.15, [0.9, 1.1, 0.5])
      .cone(0.075, 0.14, fur, side * 0.14, 0.2, -0.01, [0, 0, -side * 0.3], 5);
  return {
    body: sculpt()
      .ball(0.22, fur, 0, 0.36, -0.03, [0.92, 0.95, 1.25], 8)
      .ball(0.15, 0xc6c9d2, 0, 0.31, 0.05, [0.9, 0.85, 1.3], 7),
    head: eyes(head, e),
    neck: [0.5, 0.25],
    eyes: e,
    legs: fours(0x6d7180, 0.12, 0.055, 0.22, 0.16, 0.2, 0x35313f),
    height: 0.42,
    graze: 0.4,
  };
}
export const trashCan = () => {
  const s = sculpt().tube(0.24, 0.2, 0.5, 0x7fa7b8, 0, 0.25, 0, undefined, 10);
  for (const y of [0.12, 0.36])
    s.ring(0.215 + y * 0.05, 0.018, 0x6990a1, 0, y, 0, [Math.PI / 2, 0, 0], 12);
  return s
    .ball(0.12, 0xffd23f, 0.05, 0.5, 0.05, [1, 0.6, 1], 6)
    .dot(0.08, 0xff7f7f, -0.09, 0.51, -0.03);
};
export const trashLid = () =>
  sculpt()
    .tube(0.2, 0.26, 0.07, 0x94bccd, 0, 0.03, 0, undefined, 10)
    .ring(0.05, 0.016, 0x5d8293, 0, 0.07, 0, undefined, 8);
