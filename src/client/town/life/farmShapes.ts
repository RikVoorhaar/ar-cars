import * as THREE from 'three';
import { PALETTE } from './common.ts';
import { sculpt, type Sculpt } from './sculpt.ts';

/** The machines and the crops of the farm. Everything looks at +z. */

const DARK = 0x474a57;
const GLASS = 0x8ed8ff;
const STEEL = 0x9aa1af;
const WOOD = 0xb07a4a;
const ACROSS = [0, 0, Math.PI / 2] as const;
export const EARTH = 0x9c6b42;
export const GOLD = 0xf3c340;

/** [aside, along, radius] of the wheels of a tractor; the big ones are at the back. */
export const TRACTOR_WHEELS = [
  [0.43, -0.42, 0.42],
  [0.38, 0.55, 0.26],
] as const;
/** Where something is pulled, behind the tractor. */
export const HITCH = -0.86;

export function wheel(r: number, wide: number, color: number): Sculpt {
  const s = sculpt()
    .tube(r, r, wide, 0x2f2c3f, 0, 0, 0, ACROSS, 12)
    .tube(r * 0.55, r * 0.55, wide + 0.03, color, 0, 0, 0, ACROSS, 8);
  // Thick treads, so that one sees it turn.
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    s.box(wide * 0.98, r * 0.16, r * 0.26, 0x2f2c3f, 0, Math.cos(a) * r, Math.sin(a) * r, [
      a,
      0,
      0,
    ]);
  }
  return s;
}

/** 1.9 long, with a round bonnet, a cab and a chimney. */
export function tractor(color: number, accent: number): Sculpt {
  const s = sculpt()
    .box(0.46, 0.44, 0.92, color, 0, 0.6, 0.48)
    .tube(0.23, 0.23, 0.92, color, 0, 0.8, 0.48, [Math.PI / 2, 0, 0], 10)
    .box(0.4, 0.2, 1.5, DARK, 0, 0.36, 0.05)
    .box(0.52, 0.1, 0.1, STEEL, 0, 0.4, 0.98)
    .box(0.66, 0.36, 0.62, color, 0, 0.62, -0.36)
    // The cab: glass between posts, under a roof.
    .box(0.58, 0.52, 0.56, GLASS, 0, 1.04, -0.36)
    .box(0.78, 0.09, 0.8, accent, 0, 1.35, -0.34)
    .tube(0.035, 0.045, 0.5, STEEL, 0.17, 1.18, 0.62, undefined, 6)
    .tube(0.055, 0.045, 0.07, DARK, 0.17, 1.43, 0.62, undefined, 6)
    .tube(0.06, 0.07, 0.1, PALETTE.orange, -0.24, 1.44, -0.34, undefined, 7);
  for (const x of [-0.28, 0.28])
    for (const z of [-0.63, -0.09]) s.box(0.06, 0.55, 0.06, color, x, 1.05, z);
  // Mudguards over the big wheels.
  for (const x of [-0.43, 0.43])
    s.add(
      new THREE.CylinderGeometry(0.5, 0.5, 0.26, 10, 1, true, -Math.PI * 0.5, Math.PI),
      color,
      x,
      0.42,
      -0.42,
      [0, 0, Math.PI / 2],
    );
  return s.eyes(0.125, 0.74, 0.94, 0.15);
}

export const driver = (hat: number): Sculpt =>
  sculpt()
    .ball(0.13, 0xffd9b8, 0, 0.32, 0, undefined, 8)
    .dome(0.145, hat, 0, 0.35, -0.01, 0.48)
    .tube(0.2, 0.2, 0.025, hat, 0, 0.36, 0, undefined, 9)
    .ball(0.15, 0x3d5a98, 0, 0.1, 0, [1, 1, 0.8], 7);

export type Tool = 'plough' | 'seeder' | 'sprayer' | 'baler' | 'trailer' | 'harvester';

/** What a tractor pulls, from the hitch at the origin backwards; about 1.4 long. */
export function tool(kind: Tool, color: number): Sculpt {
  const s = sculpt().bar([0, 0.36, 0.05], [0, 0.4, -0.3], 0.045, DARK);
  const tyres = (z: number, r = 0.2, x = 0.42) => {
    for (const side of [-1, 1])
      s.tube(r, r, 0.13, 0x2f2c3f, side * x, r, z, ACROSS, 10).tube(
        r * 0.5,
        r * 0.5,
        0.15,
        PALETTE.yellow,
        side * x,
        r,
        z,
        ACROSS,
        7,
      );
  };
  switch (kind) {
    case 'plough':
      s.box(0.95, 0.1, 0.12, color, 0, 0.46, -0.32).bar(
        [-0.4, 0.46, -0.3],
        [0.4, 0.46, -0.95],
        0.05,
        color,
      );
      for (let i = 0; i < 4; i++) {
        const [x, z] = [-0.38 + i * 0.25, -0.42 - i * 0.18];
        s.bar([x, 0.46, z], [x, 0.16, z - 0.03], 0.035, DARK);
        s.box(0.24, 0.24, 0.04, 0xd3d8e2, x + 0.03, 0.12, z - 0.02, [-0.4, 0.6, 0]);
      }
      return s;
    case 'seeder':
      s.box(1.02, 0.3, 0.36, color, 0, 0.62, -0.5)
        .box(1.06, 0.06, 0.42, PALETTE.white, 0, 0.79, -0.5)
        .box(0.96, 0.06, 0.1, DARK, 0, 0.4, -0.5);
      for (let i = 0; i < 6; i++) {
        const x = -0.4 + i * 0.16;
        s.bar([x, 0.48, -0.5], [x, 0.12, -0.72], 0.022, PALETTE.yellow, 4);
        s.tube(0.1, 0.1, 0.025, STEEL, x, 0.1, -0.76, ACROSS, 9);
      }
      tyres(-0.42, 0.22, 0.56);
      return s;
    case 'sprayer':
      s.tube(0.3, 0.3, 0.78, 0xf4f7fb, 0, 0.62, -0.62, [Math.PI / 2, 0, 0], 12)
        .tube(0.31, 0.31, 0.07, color, 0, 0.62, -0.4, [Math.PI / 2, 0, 0], 12)
        .tube(0.31, 0.31, 0.07, color, 0, 0.62, -0.84, [Math.PI / 2, 0, 0], 12)
        .tube(0.1, 0.1, 0.09, color, 0, 0.94, -0.62)
        .bar([-1.05, 0.5, -1.12], [1.05, 0.5, -1.12], 0.03, color);
      for (let i = 0; i < 7; i++) s.box(0.04, 0.09, 0.04, DARK, -0.96 + i * 0.32, 0.43, -1.12);
      tyres(-0.62);
      return s;
    case 'baler':
      s.box(0.8, 0.5, 0.5, color, 0, 0.52, -0.52)
        .tube(0.42, 0.42, 0.78, color, 0, 0.6, -0.92, ACROSS, 12)
        .tube(0.28, 0.28, 0.8, PALETTE.white, 0, 0.6, -0.92, ACROSS, 12)
        .tube(0.16, 0.16, 0.86, DARK, 0, 0.16, -0.3, ACROSS, 8);
      tyres(-0.86, 0.24, 0.5);
      return s;
    case 'harvester':
      s.box(0.9, 0.12, 0.3, DARK, 0, 0.24, -0.34, [0.3, 0, 0])
        .box(0.5, 0.08, 1, 0x5b5f6e, 0, 0.56, -0.82, [0.5, 0, 0])
        .box(0.9, 0.5, 0.52, color, 0, 0.62, -1.18)
        .box(0.78, 0.06, 0.42, 0xb98352, 0, 0.88, -1.18);
      for (let i = 0; i < 5; i++)
        s.box(0.46, 0.05, 0.05, PALETTE.yellow, 0, 0.4 + i * 0.1, -0.44 - i * 0.18, [0.5, 0, 0]);
      for (let i = 0; i < 6; i++)
        s.ball(
          0.09,
          0xe3b877,
          -0.28 + (i % 3) * 0.26,
          0.92,
          -1.28 + (i > 2 ? 0.2 : 0),
          undefined,
          5,
        );
      tyres(-1.1, 0.22, 0.5);
      return s;
    case 'trailer':
      s.box(0.9, 0.08, 1.3, WOOD, 0, 0.44, -0.98);
      for (const side of [-1, 1]) s.box(0.06, 0.34, 1.3, color, side * 0.43, 0.62, -0.98);
      s.box(0.9, 0.34, 0.06, color, 0, 0.62, -0.34).box(0.9, 0.34, 0.06, color, 0, 0.62, -1.62);
      tyres(-1.05, 0.23, 0.44);
      return s;
  }
}
/** What lies on a trailer; it grows from its bottom. White, to be tinted. */
export const cargo = (): Sculpt => {
  const s = sculpt().ball(0.4, 0xffffff, 0, 0, 0, [1, 0.8, 1.5], 9);
  for (let i = 0; i < 12; i++) {
    const a = i * 2.4;
    const r = 0.1 + i * 0.022;
    s.dot(0.11, 0xf2f2f2, Math.cos(a) * r, 0.3 - i * 0.02, Math.sin(a) * r * 1.4);
  }
  return s;
};
export const bale = (): Sculpt => {
  const s = sculpt()
    .tube(0.36, 0.36, 0.66, 0xf2cd5c, 0, 0.36, 0, ACROSS, 12)
    .tube(0.24, 0.24, 0.68, 0xe0b445, 0, 0.36, 0, ACROSS, 10)
    .tube(0.11, 0.11, 0.7, 0xc79a34, 0, 0.36, 0, ACROSS, 8);
  for (const x of [-0.18, 0.18]) s.tube(0.368, 0.368, 0.03, 0xffffff, x, 0.36, 0, ACROSS, 12, true);
  return s;
};

export const COMBINE_WHEELS = [
  [0.46, 0.42, 0.36],
  [0.4, -0.72, 0.24],
] as const;
/** The big combine; its reel and pipe are parts of their own. 2.3 long without the header. */
export function combine(color: number, accent: number): Sculpt {
  const s = sculpt()
    .box(0.84, 0.72, 1.7, color, 0, 0.86, -0.26)
    .box(0.88, 0.12, 1.74, accent, 0, 0.66, -0.26)
    .box(0.76, 0.24, 0.8, accent, 0, 1.32, -0.42)
    .box(0.66, 0.1, 0.7, GOLD, 0, 1.44, -0.42)
    .box(0.74, 0.56, 0.5, GLASS, 0, 1.26, 0.52)
    .box(0.86, 0.09, 0.66, PALETTE.white, 0, 1.58, 0.52)
    .box(0.8, 0.2, 0.56, color, 0, 0.94, 0.54)
    .box(0.7, 0.5, 0.3, color, 0, 0.7, -1.2, [0.4, 0, 0])
    .tube(0.06, 0.07, 0.1, PALETTE.orange, -0.26, 1.68, 0.5, undefined, 7)
    .box(0.4, 0.26, 0.7, DARK, 0, 0.48, 0.94, [0.35, 0, 0])
    // The header in front, open to the crop.
    .box(1.24, 0.34, 0.08, color, 0, 0.32, 1.24)
    .box(1.24, 0.05, 0.42, STEEL, 0, 0.12, 1.42);
  for (const x of [-0.62, 0.62])
    s.box(0.06, 0.36, 0.62, color, x, 0.28, 1.46).cone(
      0.09,
      0.34,
      accent,
      x,
      0.18,
      1.88,
      [Math.PI / 2, 0, 0],
      6,
    );
  for (const x of [-0.35, 0.35])
    for (const z of [0.29, 0.76]) s.box(0.06, 0.58, 0.06, color, x, 1.27, z);
  return s.eyes(0.13, 0.95, 0.84, 0.2);
}
export const REEL = { y: 0.42, z: 1.52 } as const;
export function reel(color: number): Sculpt {
  const s = sculpt().tube(0.04, 0.04, 1.16, DARK, 0, 0, 0, ACROSS, 6);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    s.box(1.14, 0.045, 0.045, color, 0, Math.cos(a) * 0.24, Math.sin(a) * 0.24);
    for (const x of [-0.5, 0, 0.5])
      s.bar([x, 0, 0], [x, Math.cos(a) * 0.24, Math.sin(a) * 0.24], 0.015, PALETTE.white, 3);
  }
  return s;
}
/** Where the grain comes out: a pipe that swings out to the side. */
export const PIPE = { x: 0.36, y: 1.46, z: -0.2, length: 1.05 } as const;
export const pipe = (color: number): Sculpt =>
  sculpt()
    .bar([0, 0, 0], [0, 0.14, -PIPE.length], 0.07, color, 7)
    .bar([0, 0.14, -PIPE.length], [0, -0.02, -PIPE.length - 0.12], 0.075, DARK, 7);

/** For the front of a tractor in winter. */
export const snowBlade = (): Sculpt =>
  sculpt()
    .box(1.12, 0.4, 0.07, PALETTE.orange, 0, 0.26, 1.24, [-0.15, 0.25, 0])
    .box(1.14, 0.07, 0.1, DARK, 0, 0.08, 1.26, [0, 0.25, 0])
    .bar([-0.2, 0.36, 0.9], [-0.2, 0.28, 1.2], 0.04, DARK)
    .bar([0.2, 0.36, 0.9], [0.2, 0.28, 1.2], 0.04, DARK);

// What grows. A piece covers `w` along the row and `d` across it, and grows from the ground.

const GREEN = 0x5aa845;
const LEAF = 0x6cc04a;

/** Ridges of earth along x; white, to be tinted. */
export function soil(w: number, d: number): Sculpt {
  const s = sculpt();
  for (let i = 0; i < 4; i++)
    s.tube(0.15, 0.15, w * 1.01, 0xffffff, 0, 0, ((i + 0.5) / 4 - 0.5) * d, ACROSS, 4, true);
  return s;
}
export function stubble(w: number, d: number): Sculpt {
  const s = sculpt();
  for (let i = 0; i < 18; i++) {
    const x = (((i % 6) + 0.5) / 6 - 0.5) * w + Math.sin(i * 7) * 0.05;
    s.tube(
      0.035,
      0.035,
      0.17,
      i % 3 ? 0xf0cf6c : 0xd9b04a,
      x,
      0.1,
      ((Math.floor(i / 6) + 0.5) / 3 - 0.5) * d,
      undefined,
      3,
      true,
    );
  }
  return s;
}
/** White, to be tinted from green to gold. */
export function wheat(w: number, d: number, seed: number): Sculpt {
  const s = sculpt();
  for (let i = 0; i < 24; i++) {
    const x = (((i % 6) + 0.5) / 6 - 0.5) * w + Math.sin(i * 5 + seed) * 0.06;
    const z = ((Math.floor(i / 6) + 0.5) / 4 - 0.5) * d + Math.cos(i * 3 + seed) * 0.05;
    const h = 0.6 + ((i * 7 + seed) % 5) * 0.035;
    const lean = Math.sin(i * 2.3 + seed) * 0.14;
    s.add(new THREE.ConeGeometry(0.075, h, 4, 1, true), 0xdedede, x, h / 2, z, [
      Math.PI + lean,
      i,
      lean,
    ]);
    s.dot(0.07, 0xffffff, x + lean * 0.1, h, z, [0.9, 1.9, 0.9]);
  }
  return s;
}
export function corn(w: number, d: number, seed: number): Sculpt {
  const s = sculpt();
  for (let i = 0; i < 6; i++) {
    const x = (((i % 3) + 0.5) / 3 - 0.5) * w + Math.sin(i * 5 + seed) * 0.05;
    const z = (i < 3 ? -0.25 : 0.25) * d;
    const h = 1.05 + ((i * 3 + seed) % 4) * 0.05;
    s.tube(0.03, 0.04, h, GREEN, x, h / 2, z, undefined, 4, true);
    s.cone(0.05, 0.24, 0xf0d488, x, h + 0.1, z, undefined, 4);
    for (let k = 0; k < 4; k++) {
      const a = k * 2.2 + i;
      s.box(
        0.055,
        0.02,
        0.34,
        k % 2 ? LEAF : GREEN,
        x + Math.sin(a) * 0.14,
        0.3 + k * 0.18,
        z + Math.cos(a) * 0.14,
        [-0.5, a, 0],
      );
    }
    const a = seed + i * 1.3;
    s.ball(
      0.065,
      0xffd23f,
      x + Math.sin(a) * 0.07,
      0.62,
      z + Math.cos(a) * 0.07 + 0.03,
      [0.9, 1.9, 0.9],
      6,
    );
  }
  return s;
}
export function sunflowers(w: number, d: number, seed: number): Sculpt {
  const s = sculpt();
  for (let i = 0; i < 4; i++) {
    const x = (((i % 2) + 0.5) / 2 - 0.5) * w + (i > 1 ? 0.14 : -0.1);
    const z = (i < 2 ? -0.25 : 0.25) * d;
    const h = 0.95 + ((i * 3 + seed) % 4) * 0.07;
    s.tube(0.025, 0.032, h, GREEN, x, h / 2, z, undefined, 4, true);
    s.ball(0.11, LEAF, x + 0.1, h * 0.4, z, [1.3, 0.35, 0.8], 5);
    s.ball(0.11, LEAF, x - 0.1, h * 0.6, z, [1.3, 0.35, 0.8], 5);
    // The faces look at the camera.
    const face = sculpt();
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2;
      face.dot(0.085, 0xffc929, Math.cos(a) * 0.15, Math.sin(a) * 0.15, 0, [1, 1, 0.4]);
    }
    face.ball(0.12, 0x7a4a25, 0, 0, 0.03, [1, 1, 0.45], 7);
    s.attach(face, x, h, z, [-0.35, Math.PI / 4, 0]);
  }
  return s;
}
export function tulips(w: number, d: number, color: number, seed: number): Sculpt {
  const s = sculpt();
  for (let i = 0; i < 15; i++) {
    const x = (((i % 5) + 0.5) / 5 - 0.5) * w;
    const z = ((Math.floor(i / 5) + 0.5) / 3 - 0.5) * d * 0.92 + Math.sin(i + seed) * 0.03;
    const h = 0.3 + ((i * 5 + seed) % 4) * 0.025;
    s.tube(0.016, 0.02, h, GREEN, x, h / 2, z, undefined, 3, true);
    s.dot(0.075, LEAF, x + 0.05, 0.1, z, [0.5, 1.9, 0.5]);
    s.add(new THREE.CylinderGeometry(0.105, 0.06, 0.15, 5, 1, true), color, x, h + 0.05, z);
    s.dot(0.07, 0xffe27a, x, h + 0.11, z, [1, 0.5, 1]);
  }
  return s;
}
/** Leaves close to the ground, for what grows below them. */
export function vines(w: number, d: number, seed: number): Sculpt {
  const s = sculpt();
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4 + seed;
    const r = 0.1 + i * 0.055;
    s.ball(
      0.15,
      i % 2 ? GREEN : LEAF,
      Math.cos(a) * r * w,
      0.09,
      Math.sin(a) * r * d * 1.6,
      [1.1, 0.6, 1.1],
      5,
    );
  }
  return s;
}
export function pumpkins(w: number, d: number, seed: number): Sculpt {
  const s = sculpt();
  for (let i = 0; i < 2; i++) {
    const [x, z] = [(i ? 0.24 : -0.26) * w, (i ? 0.16 : -0.14) * d];
    const r = 0.21 + ((seed + i) % 3) * 0.035;
    for (let k = -1; k <= 1; k++)
      s.ball(
        r * 0.75,
        k ? 0xff8a2b : 0xf57a1c,
        x + k * r * 0.42,
        r * 0.62,
        z,
        [0.8, 0.95, 1.05],
        7,
      );
    s.tube(0.025, 0.04, 0.12, 0x5f8a3a, x, r * 1.3, z, [0.2, 0, 0.2], 5);
  }
  return s;
}
export function potatoes(w: number, d: number, seed: number): Sculpt {
  const s = sculpt();
  for (let i = 0; i < 6; i++) {
    const x = (((i % 3) + 0.5) / 3 - 0.5) * w;
    const z = (i < 3 ? -0.24 : 0.24) * d;
    s.ball(0.19, (i + seed) % 2 ? 0x4f9f48 : 0x62b356, x, 0.13, z, [1, 0.85, 1], 6);
    s.dot(0.05, i % 2 ? 0xffffff : 0xd9b3ff, x + 0.05, 0.31, z + 0.05);
    s.dot(0.05, 0xffffff, x - 0.09, 0.27, z);
  }
  return s;
}
export function carrotLeaves(w: number, d: number): Sculpt {
  const s = sculpt();
  for (let i = 0; i < 10; i++) {
    const x = (((i % 5) + 0.5) / 5 - 0.5) * w;
    const z = (i < 5 ? -0.24 : 0.24) * d;
    for (let k = 0; k < 3; k++)
      s.cone(
        0.035,
        0.3,
        k ? LEAF : GREEN,
        x + (k - 1) * 0.05,
        0.2,
        z,
        [0.2, k * 2, (1 - k) * 0.5],
        3,
      );
  }
  return s;
}
export function carrotTops(w: number, d: number): Sculpt {
  const s = sculpt();
  for (let i = 0; i < 10; i++)
    s.ball(
      0.065,
      0xff8a2b,
      (((i % 5) + 0.5) / 5 - 0.5) * w,
      0.06,
      (i < 5 ? -0.24 : 0.24) * d,
      [1, 0.9, 1],
      5,
    );
  return s;
}

/** Straw arms, a pumpkin head and a hat that is too big. */
export const scarecrow = (): Sculpt =>
  sculpt()
    .bar([0, 0, 0], [0, 1.05, 0], 0.04, WOOD)
    .bar([-0.55, 0.92, 0], [0.55, 0.92, 0], 0.035, WOOD)
    .tube(0.16, 0.22, 0.46, 0x3d8bfd, 0, 0.72, 0, undefined, 8)
    .tube(0.085, 0.085, 0.42, 0xf2445b, -0.3, 0.92, 0, ACROSS, 7)
    .tube(0.085, 0.085, 0.42, 0xf2445b, 0.3, 0.92, 0, ACROSS, 7)
    .cone(0.11, 0.18, 0xf2cd5c, -0.56, 0.92, 0, [0, 0, -Math.PI / 2], 6)
    .cone(0.11, 0.18, 0xf2cd5c, 0.56, 0.92, 0, [0, 0, Math.PI / 2], 6)
    .box(0.12, 0.12, 0.03, 0xffd23f, 0.06, 0.66, 0.2)
    .ball(0.2, 0xffe0a8, 0, 1.2, 0, undefined, 9)
    .dot(0.03, 0x2b2430, -0.075, 1.23, 0.185)
    .dot(0.03, 0x2b2430, 0.075, 1.23, 0.185)
    .cone(0.03, 0.12, 0xff8a2b, 0, 1.18, 0.24, [Math.PI / 2, 0, 0], 5)
    .ring(0.085, 0.014, 0x9c3b3b, 0, 1.14, 0.175, [0, 0, Math.PI], 7, Math.PI)
    .tube(0.33, 0.35, 0.04, 0xb9854a, 0, 1.32, 0, [-0.12, 0, 0], 11)
    .tube(0.15, 0.2, 0.22, 0xb9854a, 0, 1.43, -0.02, [-0.12, 0, 0], 9);
export const crow = (): Sculpt =>
  sculpt()
    .ball(0.12, 0x33304a, 0, 0.12, 0, [0.85, 0.9, 1.3], 7)
    .ball(0.085, 0x33304a, 0, 0.25, 0.1, undefined, 7)
    .cone(0.035, 0.13, 0xffb01f, 0, 0.24, 0.23, [Math.PI / 2, 0, 0], 4)
    .cone(0.07, 0.18, 0x33304a, 0, 0.14, -0.2, [-Math.PI / 2, 0, 0], 4)
    .dot(0.026, 0xffffff, -0.045, 0.28, 0.165)
    .dot(0.026, 0xffffff, 0.045, 0.28, 0.165);
export const bee = (): Sculpt =>
  sculpt()
    .ball(0.075, 0xffc929, 0, 0, 0, [0.9, 0.9, 1.3], 6)
    .tube(0.072, 0.072, 0.03, 0x3a2f2a, 0, 0, -0.02, [Math.PI / 2, 0, 0], 7)
    .ball(0.05, 0x3a2f2a, 0, 0.01, 0.09, undefined, 5)
    .ball(0.06, 0xeaf6ff, -0.06, 0.07, 0, [1.3, 0.3, 0.8], 5)
    .ball(0.06, 0xeaf6ff, 0.06, 0.07, 0, [1.3, 0.3, 0.8], 5);
/** The wheel of the wind pump, with its middle at the origin; it turns around z. */
export function sails(): Sculpt {
  const s = sculpt()
    .ball(0.1, PALETTE.red, 0, 0, 0.05, undefined, 7)
    .ring(0.62, 0.02, STEEL, 0, 0, 0, undefined, 18);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    s.box(
      0.2,
      0.5,
      0.025,
      i % 2 ? PALETTE.white : PALETTE.red,
      Math.sin(a) * 0.44,
      Math.cos(a) * 0.44,
      0,
      [0, 0.35, -a],
    );
  }
  return s;
}
