import { BERTHS, JETTY_END } from '../layout.ts';
import { coastX, HEIGHT, SEA } from '../plan.ts';
import type { Builder } from './builder.ts';
import { COLORS, nth } from './colors.ts';
import { addCrane } from './harbor.ts';

/** The port on the east side: a quay with jetties, a lighthouse, a beach and an island. */

const { country: OUT } = HEIGHT;
const { quay, level: WATER, north, south } = SEA;
/** In the middle of the lane that the boats follow. */
export const ISLAND = { x: 77.8, z: 5, r: 2.7 } as const;

export function addPort(b: Builder): void {
  // Cap stones, with bollards in between the boats.
  b.place(quay - 0.12, 0, (north + south) / 2);
  b.box(0.3, 0.13, south - north, 0xe4d6bd, 0, OUT, 0);
  const pitch = BERTHS[1]! - BERTHS[0]!;
  for (const z of BERTHS)
    for (const side of [-0.8, 0.8]) {
      b.place(quay - 0.14, OUT + 0.12, z + side);
      b.cone(0.12, 0.09, 0.2, 0x4d5a70, 0, 0, 0, 6);
      b.ball(0.13, 0x4d5a70, 0, 0.22, 0, 0, [1, 0.6, 1]);
    }
  for (let i = 0; i <= BERTHS.length; i++) addJetty(b, BERTHS[0]! + (i - 0.5) * pitch, i);

  addCrane(b, 60.9, -9.2, 0xffb52e, Math.PI);
  addCrane(b, 60.9, 4.2, 0xff7f8f, Math.PI);
  addContainers(b, 60.7, -14.9);
  addContainers(b, 60.7, -2.6);
  addKiosk(b, 60.8, 8.6);
  addLighthouse(b, 63.6, south + 2.1);
  addBeach(b);
  addIsland(b);
  for (const [x, z, color] of [
    [69.6, -14.4, 0xff5a5f],
    [69.6, 17.4, 0x37c978],
    [86.6, -9, 0xff5a5f],
    [86.6, 19, 0x37c978],
  ] as const)
    addBuoy(b, x, z, color);
}

function addJetty(b: Builder, z: number, index: number): void {
  const length = JETTY_END - quay;
  b.place(quay, 0, z);
  b.box(length, 0.1, 0.8, COLORS.wood, length / 2, -0.3, 0);
  const n = 11;
  for (let i = 0; i < n; i++)
    b.box(0.03, 0.02, 0.8, COLORS.trunk, ((i + 0.5) * length) / n, -0.2, 0);
  for (const at of [1.6, length / 2 + 0.8, length - 0.2])
    for (const s of [-1, 1]) {
      b.box(0.14, 1.5, 0.14, COLORS.trunk, at, WATER - 0.1, s * 0.42);
      b.cone(0.1, 0.1, 0.05, COLORS.white, at, WATER + 1.4, s * 0.42, 6);
    }
  // A lamp at the end, and a life buoy.
  b.cone(0.04, 0.03, 1.1, COLORS.dark, length - 0.5, -0.2, 0.28, 5);
  b.ball(0.13, 0xfff3a8, length - 0.5, 0.98, 0.28, 0);
  b.glow(length - 0.5, 0.98, 0.28, 0.95, undefined, -0.2);
  b.box(0.34, 0.34, 0.06, index % 2 ? COLORS.orange : COLORS.red, 2.4, 0, 0.36);
  b.box(0.13, 0.13, 0.08, COLORS.white, 2.4, 0.105, 0.36);
}

function addContainers(b: Builder, x: number, z: number): void {
  const colors = [COLORS.red, COLORS.blue, COLORS.yellow, COLORS.teal, COLORS.purple];
  b.place(x, OUT, z);
  for (const [i, [dx, y, dz]] of (
    [
      [-0.35, 0, -1],
      [-0.35, 0, 0.75],
      [0.4, 0, -0.2],
      [-0.35, 0.62, -0.2],
    ] as const
  ).entries()) {
    b.box(0.66, 0.6, 1.6, nth(colors, i + (z > -5 ? 2 : 0)), dx, y, dz);
    for (let k = -2; k <= 2; k++) b.box(0.69, 0.5, 0.05, COLORS.white, dx, y + 0.05, dz + k * 0.33);
  }
}

/** Ice cream and fish and chips for sailors. */
function addKiosk(b: Builder, x: number, z: number): void {
  b.place(x, OUT, z);
  b.box(1.1, 1.05, 1.9, COLORS.cream, 0, 0, 0);
  b.box(0.06, 0.45, 1.4, COLORS.glass, 0.54, 0.5, 0);
  b.box(0.3, 0.07, 1.6, COLORS.wood, 0.66, 0.43, 0);
  for (let i = 0; i < 6; i++)
    b.box(0.75, 0.07, 0.33, i % 2 ? COLORS.white : COLORS.red, 0.6, 1.02, (i - 2.5) * 0.33);
  b.box(1.2, 0.1, 2.05, COLORS.blue, 0, 1.05, 0);
  // A fish on the roof.
  b.ball(0.32, COLORS.orange, 0, 1.55, 0.05, 1, [0.5, 0.7, 1.3]);
  b.box(0.1, 0.4, 0.22, COLORS.orange, 0, 1.36, -0.5);
  b.ball(0.05, COLORS.dark, 0.14, 1.62, 0.3, 0);
}

function addLighthouse(b: Builder, x: number, z: number): void {
  b.place(x, WATER, z);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    b.gem(0.62, i % 2 ? 0xa9a6b3 : 0x8f8ca0, Math.cos(a) * 1.35, 0.4, Math.sin(a) * 1.35);
  }
  b.cone(1.5, 1.25, 1.2, COLORS.stone, 0, 0, 0, 12);
  const h = 0.78;
  for (let i = 0; i < 5; i++) {
    const r = 0.82 - i * 0.075;
    b.cone(r, r - 0.075, h, i % 2 ? COLORS.white : COLORS.red, 0, 1.2 + i * h, 0, 14);
  }
  const top = 1.2 + 5 * h;
  b.cone(0.66, 0.66, 0.12, 0x4d5a70, 0, top, 0, 14);
  b.cone(0.34, 0.34, 0.6, 0xfff0a0, 0, top + 0.12, 0, 8);
  b.cone(0.52, 0, 0.5, COLORS.red, 0, top + 0.72, 0, 14);
  b.ball(0.09, COLORS.yellow, 0, top + 1.24, 0, 0);
  b.box(0.42, 0.72, 0.1, COLORS.dark, 0.5, 1.2, 0.62);
}

/** Parasols, towels and a sandcastle. */
function addBeach(b: Builder): void {
  for (const [i, z] of [19.6, 22.2, 24.8].entries()) {
    const x = coastX(z) - 0.85;
    b.place(x, OUT, z);
    b.cone(0.035, 0.03, 1.15, COLORS.white, 0, 0, 0, 5);
    b.cone(0.72, 0.06, 0.36, nth([COLORS.red, COLORS.yellow, COLORS.blue], i), 0, 1.02, 0, 8);
    b.box(0.42, 0.03, 0.95, nth([COLORS.teal, COLORS.pink, COLORS.orange], i), 0.5, 0.01, 0.75);
  }
  b.place(coastX(17.6) - 0.5, OUT, 17.9);
  b.box(0.6, 0.24, 0.6, 0xe8c98a, 0, 0, 0);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      b.cone(0.14, 0.12, 0.42, 0xe8c98a, sx * 0.3, 0, sz * 0.3, 7);
      b.cone(0.15, 0, 0.16, 0xdcb673, sx * 0.3, 0.42, sz * 0.3, 7);
    }
  b.box(0.02, 0.3, 0.02, COLORS.trunk, 0, 0.24, 0);
  b.box(0.16, 0.1, 0.02, COLORS.red, 0.08, 0.44, 0);
}

/** Two palm trees and a treasure. */
function addIsland(b: Builder): void {
  const { x, z, r } = ISLAND;
  b.place(x, WATER, z);
  b.cone(r + 0.3, r + 0.2, 0.02, COLORS.foam, 0, 0, 0, 18);
  b.cone(r, r * 0.72, 0.38, COLORS.sand, 0, 0, 0, 16);
  b.cone(r * 0.72, r * 0.3, 0.2, COLORS.sand, 0, 0.38, 0, 14);
  for (const [px, pz, h, lean] of [
    [-0.7, -0.5, 2.6, 0.5],
    [0.1, -0.9, 1.9, -0.35],
  ] as const) {
    const parts = 5;
    for (let i = 0; i < parts; i++) {
      const [a, c] = [i / parts, (i + 1) / parts];
      b.bar(
        [px + lean * a * a, 0.45 + h * a, pz],
        [px + lean * c * c, 0.45 + h * c, pz],
        0.2 - i * 0.02,
        i % 2 ? 0xb0815a : 0x9a6b47,
      );
    }
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2 + h;
      const top = 0.45 + h;
      const mid = [px + lean + Math.cos(a) * 0.62, top + 0.2, pz + Math.sin(a) * 0.62] as const;
      b.bar([px + lean, top, pz], [...mid], 0.17, k % 2 ? 0x37a457 : 0x4cbb63);
      b.bar(
        [...mid],
        [px + lean + Math.cos(a) * 1.15, top - 0.28, pz + Math.sin(a) * 1.15],
        0.12,
        k % 2 ? 0x37a457 : 0x4cbb63,
      );
    }
    for (const s of [-1, 1]) b.ball(0.12, 0x7a4d2e, px + lean + s * 0.13, 0.35 + h, pz + 0.12, 0);
  }
  // The treasure chest stands open.
  b.box(0.62, 0.3, 0.42, 0x9c5f34, 0.75, 0.5, 0.55);
  b.box(0.56, 0.05, 0.36, COLORS.yellow, 0.75, 0.78, 0.55);
  for (let i = 0; i < 5; i++)
    b.ball(0.08, COLORS.yellow, 0.55 + i * 0.1, 0.84, 0.5 + (i % 2) * 0.12, 0);
  b.box(0.62, 0.36, 0.1, 0x7e4a28, 0.75, 0.76, 0.32);
  b.gem(0.35, 0xa9a6b3, -1.5, 0.3, 0.9);
  b.gem(0.24, 0x8f8ca0, 1.6, 0.25, -0.6);
}

function addBuoy(b: Builder, x: number, z: number, color: number): void {
  b.place(x, WATER, z);
  b.cone(0.42, 0.36, 0.3, color, 0, -0.05, 0, 10);
  b.cone(0.26, 0.09, 0.7, color, 0, 0.25, 0, 8);
  b.cone(0.2, 0.16, 0.14, COLORS.white, 0, 0.5, 0, 8);
  b.ball(0.12, 0xfff0a0, 0, 1.02, 0, 0);
}
