import * as THREE from 'three';
import { HARBOR, HEIGHT, RIVER, riverX } from '../plan.ts';
import type { Builder } from './builder.ts';
import { COLORS, nth } from './colors.ts';

/** The harbor basin: quay walls, moored boats, cranes and a lighthouse. The river stays free. */

const { country: OUT } = HEIGHT;
const WATER = RIVER.level;

export function addHarbor(b: Builder): void {
  const { maxX, minZ, maxZ } = HARBOR;
  // Cap stones, with bollards and tires along the walls.
  const west = (z: number) => riverX(z) + RIVER.bank;
  const stone = 0xe4d6bd;
  for (const [x0, x1, z] of [
    [west(maxZ), maxX + 0.25, maxZ + 0.12],
    [west(minZ), maxX + 0.25, minZ + 0.1],
  ] as const) {
    b.place((x0 + x1) / 2, 0, z);
    b.box(x1 - x0, 0.12, 0.24, stone, 0, OUT, 0);
    const n = Math.floor((x1 - x0) / 2);
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5 - n / 2) * 2;
      b.cone(0.1, 0.07, 0.16, 0x4d5a70, x, OUT + 0.1, 0, 6);
      b.ball(0.1, 0x4d5a70, x, OUT + 0.28, 0, 0, [1, 0.6, 1]);
      if (z < -30)
        b.shape(new THREE.TorusGeometry(0.17, 0.07, 4, 8), COLORS.dark, x + 1, -0.6, 0.18);
    }
  }
  b.place(maxX + 0.12, 0, (minZ + maxZ) / 2);
  b.box(0.24, 0.12, maxZ - minZ + 0.2, stone, 0, OUT, 0);

  addSailboat(b, 12.4, -32.3, 0.06, 0xf2545b, 0xffffff);
  addTrawler(b, 16.1, -32.35, Math.PI + 0.03, 0x2f9e8f);
  addSailboat(b, 19.5, -32.3, 0.02, 0x3d8bfd, 0xffe08a);
  addHouseboat(b, 23.2, -32.1);
  addTrawler(b, 13.4, -27.6, 0.05, 0xff9248);
  addRowboat(b, 16.6, -27.3, 0.3, COLORS.yellow);
  addRowboat(b, 17.7, -27.4, -0.2, COLORS.pink);
  addJetty(b, 21.2, maxZ, 3.2);
  addSailboat(b, 22.6, -28.2, Math.PI / 2, 0xffffff, 0xff9eb5);

  addCrane(b, 26.85, -30.2, 0xffb52e, -0.35);
  addCargo(b, 26.95, -27.4);
  addLighthouse(b, 2.9, -31.2);
}

/** A hull pointing along x, with its deck `h` above the water. */
export function hull(
  b: Builder,
  length: number,
  w: number,
  h: number,
  color: number,
  deck: number,
): void {
  const outline = (scale: number) => {
    const l = (length / 2) * scale;
    const half = (w / 2) * scale;
    return new THREE.Shape()
      .moveTo(-l, -half * 0.75)
      .lineTo(l * 0.35, -half)
      .quadraticCurveTo(l * 0.8, -half * 0.7, l, 0)
      .quadraticCurveTo(l * 0.8, half * 0.7, l * 0.35, half)
      .lineTo(-l, half * 0.75)
      .closePath();
  };
  const slab = (scale: number, thick: number, y: number, c: number) =>
    b.shape(
      new THREE.ExtrudeGeometry(outline(scale), {
        depth: thick,
        bevelEnabled: false,
        curveSegments: 3,
      }).rotateX(-Math.PI / 2),
      c,
      0,
      y,
      0,
    );
  slab(1, h, 0, color);
  slab(1.05, 0.07, h - 0.07, COLORS.white);
  slab(0.86, 0.02, h, deck);
}

function addSailboat(
  b: Builder,
  x: number,
  z: number,
  turn: number,
  color: number,
  sail: number,
): void {
  b.place(x, WATER, z, turn);
  hull(b, 2.5, 0.8, 0.42, color, COLORS.wood);
  b.box(0.7, 0.2, 0.42, COLORS.white, -0.15, 0.42, 0);
  b.box(0.5, 0.1, 0.44, COLORS.glass, -0.15, 0.47, 0);
  b.cone(0.035, 0.025, 2.5, COLORS.trunk, 0.25, 0.42, 0, 5);
  b.bar([0.25, 0.95, 0], [-0.95, 0.9, 0], 0.045, COLORS.trunk);
  const main = new THREE.Shape().moveTo(0.2, 1).lineTo(-0.85, 0.98).lineTo(0.2, 2.75).closePath();
  b.shape(new THREE.ShapeGeometry(main), sail, 0, 0, 0.02);
  const jib = new THREE.Shape().moveTo(0.32, 0.85).lineTo(1.12, 0.55).lineTo(0.3, 2.5).closePath();
  b.shape(new THREE.ShapeGeometry(jib), COLORS.white, 0, 0, 0.02);
  b.box(0.26, 0.13, 0.02, COLORS.orange, 0.12, 2.8, 0);
}

function addTrawler(b: Builder, x: number, z: number, turn: number, color: number): void {
  b.place(x, WATER, z, turn);
  hull(b, 2.6, 1, 0.55, color, COLORS.wood);
  b.box(0.7, 0.62, 0.62, COLORS.cream, 0.35, 0.55, 0);
  b.box(0.72, 0.2, 0.64, COLORS.glass, 0.35, 0.83, 0);
  b.box(0.86, 0.08, 0.76, COLORS.red, 0.35, 1.17, 0);
  b.cone(0.03, 0.025, 1.3, COLORS.metal, -0.15, 0.55, 0, 5);
  b.bar([-0.15, 1.75, 0], [-1.15, 1.1, 0], 0.04, COLORS.metal);
  b.box(0.32, 0.22, 0.3, 0x6fc3ff, -0.75, 0.55, 0.14);
  b.box(0.3, 0.2, 0.28, COLORS.orange, -0.72, 0.55, -0.2);
  for (const s of [-1, 1]) b.ball(0.11, COLORS.orange, -0.4, 0.42, s * 0.52, 0);
}

function addHouseboat(b: Builder, x: number, z: number): void {
  b.place(x, WATER, z);
  b.box(3.4, 0.45, 1.15, 0x4d6a8c, 0, 0, 0);
  b.box(2.7, 0.75, 0.9, 0xffd6a5, -0.15, 0.45, -0.05);
  b.box(2.9, 0.09, 1.05, COLORS.teal, -0.15, 1.2, -0.05);
  for (const at of [-1.05, -0.35, 0.75]) {
    b.box(0.46, 0.4, 0.05, COLORS.white, at, 0.66, 0.4);
    b.box(0.36, 0.3, 0.08, COLORS.glass, at, 0.71, 0.4);
  }
  b.box(0.32, 0.58, 0.06, COLORS.red, 0.2, 0.47, 0.4);
  b.cone(0.07, 0.07, 0.4, COLORS.dark, -1.1, 1.28, -0.2, 6);
  for (let i = 0; i < 4; i++)
    b.gem(0.13, nth([COLORS.pink, COLORS.yellow], i), 0.2 + i * 0.25, 1.3, 0.2);
  b.ball(0.16, 0x55b84d, 1.45, 0.6, 0.2, 0);
}

function addRowboat(b: Builder, x: number, z: number, turn: number, color: number): void {
  b.place(x, WATER, z, turn + Math.PI / 2, 0.6);
  hull(b, 2, 0.85, 0.35, color, COLORS.trunk);
  for (const at of [-0.45, 0.15]) b.box(0.16, 0.05, 0.68, COLORS.wood, at, 0.38, 0);
}

function addJetty(b: Builder, x: number, z: number, length: number): void {
  b.place(x, 0, z);
  b.box(0.62, 0.08, length, COLORS.wood, 0, -0.42, -length / 2);
  for (let i = 0; i < 7; i++)
    b.box(0.62, 0.02, 0.03, COLORS.trunk, 0, -0.33, (-(i + 0.5) * length) / 7);
  for (const at of [-0.7, -length + 0.2])
    for (const s of [-1, 1]) b.box(0.11, 1.3, 0.11, COLORS.trunk, s * 0.32, WATER - 0.1, at);
}

/** A harbor crane on four legs, with a crate over the water. */
export function addCrane(b: Builder, x: number, z: number, color: number, turn: number): void {
  b.place(x, OUT, z);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      b.bar([sx * 0.42, 0, sz * 0.62], [sx * 0.3, 1.9, sz * 0.4], 0.12, color);
  for (const s of [-1, 1]) {
    b.box(0.09, 0.09, 1.1, color, s * 0.37, 0.8, 0);
    b.box(0.76, 0.09, 0.09, color, 0, 0.8, s * 0.55);
  }
  b.cone(0.5, 0.5, 0.16, 0x4d5a70, 0, 1.88, 0, 10);
  b.place(x, OUT, z, turn);
  b.box(0.95, 0.66, 0.8, color, 0.12, 2.04, 0);
  b.box(0.42, 0.42, 0.84, COLORS.glass, -0.22, 2.18, 0);
  b.box(1.05, 0.09, 0.9, COLORS.white, 0.12, 2.7, 0);
  b.box(0.36, 0.5, 0.66, 0x4d5a70, 0.7, 2.1, 0);
  // The jib reaches out over the basin.
  for (const s of [-1, 1]) b.bar([-0.2, 2.6, s * 0.24], [-3, 4.2, s * 0.05], 0.08, color);
  for (let i = 0; i < 6; i++) {
    const t = (i + 0.5) / 6;
    const w = 0.24 - 0.19 * t;
    b.box(0.06, 0.06, 2 * w, color, -0.2 - 2.8 * t, 2.57 + 1.6 * t, 0);
  }
  b.bar([0.2, 2.75, 0], [0, 3.7, 0], 0.08, color);
  b.bar([0, 3.7, 0], [-2.9, 4.2, 0], 0.03, COLORS.dark);
  b.box(0.025, 2.6, 0.025, COLORS.dark, -3, 1.6, 0);
  b.box(0.7, 0.44, 0.44, COLORS.blue, -3, 1.16, 0);
  b.box(0.72, 0.05, 0.46, COLORS.white, -3, 1.36, 0);
}

function addCargo(b: Builder, x: number, z: number): void {
  b.place(x, OUT, z);
  const crate = (y: number, dz: number, color: number) => {
    b.box(0.6, 0.55, 1.25, color, -0.2, y, dz);
    b.box(0.62, 0.05, 1.27, COLORS.white, -0.2, y + 0.25, dz);
  };
  crate(0, -0.5, COLORS.red);
  crate(0, 0.85, COLORS.teal);
  crate(0.55, -0.1, COLORS.yellow);
}

function addLighthouse(b: Builder, x: number, z: number): void {
  b.place(x, OUT, z);
  b.cone(0.95, 0.85, 0.22, COLORS.stone, 0, 0, 0, 12);
  for (let i = 0; i < 5; i++) {
    const r = 0.62 - i * 0.06;
    b.cone(r, r - 0.06, 0.55, i % 2 ? COLORS.white : COLORS.red, 0, 0.2 + i * 0.55, 0, 12);
  }
  b.cone(0.5, 0.5, 0.1, 0x4d5a70, 0, 2.95, 0, 12);
  b.cone(0.26, 0.26, 0.42, 0xfff0a0, 0, 3.05, 0, 8);
  b.cone(0.38, 0, 0.36, COLORS.red, 0, 3.47, 0, 12);
  b.ball(0.07, COLORS.yellow, 0, 3.86, 0, 0);
  b.box(0.3, 0.5, 0.2, COLORS.dark, 0, 0.2, 0.55);
}
