import * as THREE from 'three';
import type { Builder } from './builder.ts';
import { COLORS, FLOWERS, nth } from './colors.ts';

/** Small things along the streets. Each is drawn around its own spot, facing +z. */
type Prop = (b: Builder, x: number, y: number, z: number, turn?: number) => void;

/** The arm points to +z. */
export const addLamp: Prop = (b, x, y, z, turn = 0) => {
  b.place(x, y, z, turn);
  b.cone(0.1, 0.07, 0.12, 0x4d6a8c, 0, 0, 0, 6);
  b.cone(0.04, 0.03, 1.42, 0x4d6a8c, 0, 0.1, 0, 5);
  b.bar([0, 1.48, 0], [0, 1.58, 0.3], 0.05, 0x4d6a8c);
  b.cone(0.13, 0.05, 0.1, 0x4d6a8c, 0, 1.55, 0.32, 7);
  b.ball(0.09, 0xfff3a8, 0, 1.53, 0.32, 0);
  b.glow(0, 1.5, 0.32, 0.8, undefined, y);
};

/** A tall mast with a row of bright lamps that shine to +z. */
export const addFloodlight = (
  b: Builder,
  x: number,
  y: number,
  z: number,
  turn = Math.PI / 4,
  h = 3.4,
): void => {
  b.place(x, y, z, turn);
  b.cone(0.09, 0.05, h, COLORS.metal, 0, 0, 0, 6);
  b.box(0.8, 0.34, 0.08, 0x4d5a70, 0, h - 0.05, 0.03);
  for (const s of [-0.26, 0, 0.26]) b.box(0.2, 0.22, 0.05, 0xfff3a8, s, h, 0.08);
  b.glow(0, h + 0.1, 0.3, 1.1, 0xfff0c8);
  b.glow(0, 0.3, 1.9, 1.7, 0x9c8a62, 0.02);
};

export const addBench: Prop = (b, x, y, z, turn = 0) => {
  b.place(x, y, z, turn);
  for (const s of [-1, 1]) b.box(0.06, 0.2, 0.24, COLORS.metal, s * 0.3, 0, 0);
  b.box(0.8, 0.05, 0.13, COLORS.wood, 0, 0.2, 0.07);
  b.box(0.8, 0.05, 0.11, COLORS.wood, 0, 0.2, -0.07);
  b.box(0.8, 0.14, 0.04, COLORS.wood, 0, 0.3, -0.14);
};

/** The post stands at the kerb and shows its lights towards +z. */
export const addTrafficLight: Prop = (b, x, y, z, turn = 0) => {
  b.place(x, y, z, turn);
  b.cone(0.045, 0.04, 1.25, 0x59627a, 0, 0, 0, 5);
  b.box(0.22, 0.52, 0.16, 0x3f4658, 0, 0.92, 0.02);
  for (const [i, color] of [0x5be37d, 0xffd23f, 0xff5a5f].entries()) {
    b.ball(0.07, color, 0, 1 + i * 0.16, 0.11, 0, [1, 1, 0.6]);
    b.ball(0.07, color, 0.11, 1 + i * 0.16, 0.02, 0, [0.6, 1, 1]);
  }
};

export const addBusStop: Prop = (b, x, y, z, turn = 0) => {
  b.place(x, y, z, turn);
  for (const s of [-1, 1]) {
    b.box(0.06, 0.95, 0.06, COLORS.blue, s * 0.62, 0, -0.18);
    b.box(0.06, 0.95, 0.06, COLORS.blue, s * 0.62, 0, 0.18);
  }
  b.box(1.45, 0.07, 0.56, COLORS.yellow, 0, 0.95, 0);
  b.box(1.2, 0.55, 0.03, COLORS.glass, 0, 0.32, -0.18);
  b.box(0.9, 0.06, 0.2, COLORS.wood, 0, 0.24, -0.06);
  b.cone(0.035, 0.035, 1.3, COLORS.metal, 0.95, 0, 0.1, 5);
  b.box(0.36, 0.36, 0.05, COLORS.blue, 0.95, 1.1, 0.1);
  // A little bus on the sign.
  b.box(0.24, 0.13, 0.08, COLORS.white, 0.95, 1.23, 0.1);
};

export const addBike: Prop = (b, x, y, z, turn = 0) => {
  const color = nth(FLOWERS, Math.round(Math.abs(x * 7 + z * 3)));
  b.place(x, y, z, turn);
  for (const s of [-1, 1])
    b.shape(new THREE.TorusGeometry(0.17, 0.025, 3, 10), COLORS.dark, s * 0.26, 0.19, 0);
  b.bar([-0.26, 0.19, 0], [0, 0.17, 0], 0.035, color);
  b.bar([-0.26, 0.19, 0], [-0.1, 0.42, 0], 0.035, color);
  b.bar([0, 0.17, 0], [-0.1, 0.46, 0], 0.035, color);
  b.bar([0, 0.17, 0], [0.18, 0.44, 0], 0.035, color);
  b.bar([-0.1, 0.42, 0], [0.18, 0.44, 0], 0.035, color);
  b.bar([0.26, 0.19, 0], [0.17, 0.52, 0], 0.035, color);
  b.box(0.15, 0.04, 0.09, COLORS.dark, -0.11, 0.46, 0);
  b.box(0.04, 0.04, 0.28, COLORS.dark, 0.16, 0.52, 0);
};

export const addBin: Prop = (b, x, y, z) => {
  b.place(x, y, z);
  b.cone(0.12, 0.15, 0.32, COLORS.teal, 0, 0, 0, 8);
  b.cone(0.17, 0.08, 0.08, COLORS.white, 0, 0.32, 0, 8);
};

export const addMailbox: Prop = (b, x, y, z, turn = 0) => {
  b.place(x, y, z, turn);
  b.cone(0.17, 0.17, 0.55, COLORS.red, 0, 0, 0, 10);
  b.ball(0.18, COLORS.red, 0, 0.55, 0, 1, [1, 0.6, 1]);
  b.box(0.2, 0.05, 0.05, COLORS.white, 0, 0.42, 0.16);
};

export const addHydrant: Prop = (b, x, y, z) => {
  b.place(x, y, z);
  b.cone(0.09, 0.08, 0.26, COLORS.yellow, 0, 0, 0, 7);
  b.ball(0.09, COLORS.yellow, 0, 0.27, 0, 0);
  b.box(0.26, 0.08, 0.08, COLORS.yellow, 0, 0.14, 0);
};

export const addParasol: Prop = (b, x, y, z, turn = 0) => {
  const color = nth(
    [COLORS.red, COLORS.blue, COLORS.orange, COLORS.purple],
    Math.round(Math.abs(x + z)),
  );
  b.place(x, y, z, turn);
  b.cone(0.03, 0.03, 0.95, COLORS.white, 0, 0, 0, 5);
  b.cone(0.26, 0.26, 0.04, COLORS.white, 0, 0.32, 0, 9);
  // Alternating wedges.
  const top = new THREE.ConeGeometry(0.52, 0.24, 8);
  b.shape(top, color, 0, 1, 0);
  for (let i = 0; i < 4; i++) {
    const wedge = new THREE.ConeGeometry(0.53, 0.25, 1, 1, true, (i * Math.PI) / 2, Math.PI / 4);
    b.shape(wedge, COLORS.white, 0, 1.005, 0);
  }
  for (const [dx, dz] of [
    [0.38, 0.12],
    [-0.36, 0.16],
  ] as const) {
    b.box(0.17, 0.18, 0.17, color, dx, 0, dz);
  }
};

export const addPicnic: Prop = (b, x, y, z, turn = 0) => {
  b.place(x, y, z, turn);
  b.box(0.95, 0.05, 0.42, COLORS.wood, 0, 0.36, 0);
  for (const s of [-1, 1]) {
    b.box(0.95, 0.05, 0.16, COLORS.wood, 0, 0.2, s * 0.38);
    b.bar([s * 0.34, 0, -0.38], [s * 0.34, 0.38, 0.06], 0.05, COLORS.trunk);
    b.bar([s * 0.34, 0, 0.38], [s * 0.34, 0.38, -0.06], 0.05, COLORS.trunk);
  }
  b.ball(0.07, COLORS.red, 0.12, 0.46, 0.02, 0);
};

export const addTent: Prop = (b, x, y, z, turn = 0) => {
  const color = nth([COLORS.orange, COLORS.blue, COLORS.pink], Math.round(Math.abs(x)));
  b.place(x, y, z, turn);
  const side = new THREE.Shape().moveTo(-0.7, 0).lineTo(0.7, 0).lineTo(0, 0.95).closePath();
  b.shape(new THREE.ExtrudeGeometry(side, { depth: 1.5, bevelEnabled: false }), color, 0, 0, -0.75);
  const flap = new THREE.Shape().moveTo(-0.32, 0).lineTo(0.32, 0).lineTo(0, 0.72).closePath();
  b.shape(new THREE.ShapeGeometry(flap), COLORS.dark, 0, 0.01, 0.76);
};

export const addCampfire: Prop = (b, x, y, z) => {
  b.place(x, y, z);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    b.ball(0.1, COLORS.stone, Math.cos(a) * 0.34, 0.04, Math.sin(a) * 0.34, 0);
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI;
    b.bar(
      [Math.cos(a) * -0.24, 0.05, Math.sin(a) * -0.24],
      [Math.cos(a) * 0.24, 0.1, Math.sin(a) * 0.24],
      0.08,
      COLORS.trunk,
    );
  }
  b.cone(0.16, 0, 0.42, 0xff9248, 0, 0.08, 0, 6);
  b.cone(0.09, 0, 0.32, 0xffe14d, 0.05, 0.08, 0.06, 6);
};
