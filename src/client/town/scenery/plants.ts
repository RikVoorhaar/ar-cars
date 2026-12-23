import type { Random } from '../random.ts';
import type { Builder } from './builder.ts';
import { COLORS, FLOWERS, LEAVES, pick } from './colors.ts';

/** A tree of about 1.9 times `size` tall. */
export function addTree(
  b: Builder,
  random: Random,
  x: number,
  y: number,
  z: number,
  size: number,
  pine = random() < 0.35,
): void {
  const turn = random() * 6;
  b.place(x, y, z, turn, size);
  if (pine) {
    b.cone(0.13, 0.1, 0.45, COLORS.trunk, 0, 0, 0, 5);
    b.cone(0.62, 0, 0.9, COLORS.pine, 0, 0.3, 0, 7);
    b.cone(0.48, 0, 0.8, COLORS.pine, 0, 0.85, 0, 7);
    b.cone(0.32, 0, 0.65, COLORS.pine, 0, 1.37, 0, 7);
    return;
  }
  const color = pick(LEAVES, random);
  b.cone(0.14, 0.1, 0.75, COLORS.trunk, 0, 0, 0, 5);
  b.ball(0.58, color, 0, 1.15, 0);
  b.ball(0.38, color, 0.34, 0.98, 0.2, 0);
  b.ball(0.38, color, -0.28, 1.45, -0.12, 0);
}

/** A round tree with apples, blossoms or lemons. */
export function addFruitTree(
  b: Builder,
  x: number,
  y: number,
  z: number,
  size: number,
  leaves: number,
  fruit: number,
): void {
  b.place(x, y, z, x, size);
  b.cone(0.13, 0.1, 0.7, COLORS.trunk, 0, 0, 0, 5);
  b.ball(0.62, leaves, 0, 1.15, 0);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const up = 0.1 + (i % 3) * 0.28;
    const r = 0.62 * Math.sqrt(1 - up * up);
    b.gem(0.09, fruit, Math.cos(a) * r, 1.1 + up * 0.62, Math.sin(a) * r);
  }
}

export function addBush(b: Builder, random: Random, x: number, y: number, z: number): void {
  const color = pick(LEAVES, random);
  b.place(x, y, z, random() * 6);
  b.ball(0.3, color, 0, 0.14, 0, 1, [1, 0.8, 1]);
  b.ball(0.22, color, 0.27, 0.1, 0.1, 0, [1, 0.8, 1]);
}

export function addFlower(
  b: Builder,
  x: number,
  y: number,
  z: number,
  color: number,
  size = 0.13,
): void {
  b.place(x, y, z).gem(size, color, 0, 0, 0);
}

/** A bed full of flowers in rows, w by d. */
export function addFlowerBed(
  b: Builder,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  random: Random,
): void {
  b.place(x, y, z);
  b.box(w, 0.09, d, COLORS.trunk, 0, 0, 0);
  const nx = Math.max(1, Math.round(w / 0.3));
  const nz = Math.max(1, Math.round(d / 0.3));
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++)
      b.gem(
        0.12,
        pick(FLOWERS, random),
        ((i + 0.5) / nx - 0.5) * w,
        0.1,
        ((j + 0.5) / nz - 0.5) * d,
      );
}

/** Between two points along x or z. */
export function addHedge(
  b: Builder,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  y: number,
  h = 0.4,
): void {
  const length = Math.hypot(x1 - x0, z1 - z0);
  b.place((x0 + x1) / 2, y, (z0 + z1) / 2, Math.atan2(z0 - z1, x1 - x0));
  b.box(length, h * 0.86, 0.3, COLORS.hedge, 0, 0, 0);
  b.box(length - 0.1, h * 0.14, 0.2, 0x63c266, 0, h * 0.86, 0);
}

export function addFence(
  b: Builder,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  y: number,
  color: number = COLORS.white,
): void {
  const length = Math.hypot(x1 - x0, z1 - z0);
  b.place((x0 + x1) / 2, y, (z0 + z1) / 2, Math.atan2(z0 - z1, x1 - x0));
  const posts = Math.max(1, Math.round(length / 0.45));
  for (let i = 0; i <= posts; i++) b.box(0.07, 0.36, 0.07, color, (i / posts - 0.5) * length, 0, 0);
  b.box(length, 0.05, 0.04, color, 0, 0.12, 0);
  b.box(length, 0.05, 0.04, color, 0, 0.25, 0);
}
