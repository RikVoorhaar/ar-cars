import * as THREE from 'three';
import { HEIGHT, PLAN } from '../plan.ts';
import type { Random } from '../random.ts';
import { SITE } from '../site.ts';
import type { Builder } from './builder.ts';
import { COLORS, nth } from './colors.ts';
import { surfaceAt } from './ground.ts';
import { addFloodlight } from './props.ts';

/** Everything on the construction site that stands still. */

const { country: OUT } = HEIGHT;
const SAND = 0xe6c491;
const DIRT = 0xc99c6c;
const CONCRETE = 0xd5d3cd;
const HAZARD = [0xff8a3c, 0xffffff] as const;

export function addSiteGround(b: Builder, random: Random): void {
  const { minX, maxX, minZ, maxZ } = SITE.bounds;
  b.world(36, -66);
  const r = 2.5;
  const outline = [
    [maxX - r, minZ + r, -Math.PI / 2],
    [maxX - r, maxZ - r, 0],
    [minX + r, maxZ - r, Math.PI / 2],
    [minX + r, minZ + r, Math.PI],
  ].flatMap(([x, z, from]) =>
    Array.from({ length: 6 }, (_, i) => {
      const a = from! + (i / 5) * (Math.PI / 2);
      return { x: x! + Math.cos(a) * r, z: z! + Math.sin(a) * r };
    }),
  );
  b.polygon(outline, SAND, OUT + 0.004);
  // Darker patches where it was dug, and tracks of heavy wheels.
  let y = OUT + 0.006;
  const flat = (x: number, z: number, w: number, d: number, color: number, turn = 0) =>
    b.box(w, 0.002, d, color, x, (y += 0.0002), z, turn);
  const patch = (x: number, z: number, w: number, d: number, color: number) => {
    const g = new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2).scale(w, 1, d);
    b.shape(g, color, x, (y += 0.0004), z);
  };
  const { pile, heap, haul, dozer, digger } = SITE;
  patch(pile.x, pile.z, 2.4, 2, DIRT);
  patch(heap.x, heap.z + 0.3, 1.5, 1.2, DIRT);
  patch(digger.x, digger.z, 1.6, 1.6, 0xdab583);
  patch(28.6, dozer.z, 4.2, 1.1, 0xdab583);
  patch(29.4, -71, 2.6, 1.7, 0xdab583);
  for (const s of [-0.38, 0.38])
    flat(haul.x + s, (haul.from + haul.to) / 2 - 0.4, 0.24, haul.to - haul.from + 3, 0xcfa877);
  for (const { x, z, width, depth } of SITE.rollers) flat(x, z, width, depth, 0x59606e);
  for (let i = 0; i < 46; i++) {
    const x = minX + 2 + random() * (maxX - minX - 4);
    const z = minZ + 2 + random() * (maxZ - minZ - 4);
    if (surfaceAt(x, z) !== 'grass') continue;
    b.gem(0.05 + random() * 0.07, [0xb9a58a, 0xd2bfa1, DIRT][i % 3]!, x, OUT + 0.03, z);
  }
}

export function addSite(b: Builder, random: Random): void {
  addFences(b);
  addGate(b);
  for (const [x, z] of [
    [SITE.pit.x - 5, SITE.pit.z - 7.4],
    [SITE.pit.x + 5, SITE.pit.z + 1],
    [SITE.yard.x - 4.4, SITE.yard.z + 7],
    [SITE.yard.x + 4.4, SITE.yard.z - 7.2],
    [SITE.bins.x + 1.6, SITE.bins.z],
  ] as const)
    addFloodlight(b, x, OUT, z);
  addHouse(b);
  addPlant(b);
  addBays(b, random);
  addHuts(b);
  addBins(b);
  addSmallThings(b, random);
}

/** Boards in orange and white along the edge, with a gap for the street. */
function addFences(b: Builder): void {
  const { minX, maxX, minZ, maxZ } = SITE.bounds;
  const { x: gate } = SITE.gate;
  const run = (x0: number, z0: number, x1: number, z1: number) => {
    const length = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.round(length / 1.5);
    const turn = Math.atan2(-(z1 - z0), x1 - x0);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      b.place(x0 + (x1 - x0) * t, OUT, z0 + (z1 - z0) * t, turn);
      const w = length / n - 0.12;
      for (const s of [-1, 1]) b.box(0.07, 0.62, 0.07, COLORS.metal, s * (w / 2 - 0.1), 0, 0);
      b.box(w, 0.2, 0.05, nth(HAZARD, i), 0, 0.4, 0);
      b.box(w, 0.09, 0.05, nth(HAZARD, i + 1), 0, 0.17, 0);
    }
  };
  const [west, east, north, south] = [minX + 0.5, maxX - 0.5, minZ + 0.4, maxZ - 0.5];
  const half = PLAN.roadHalfWidth + PLAN.sidewalk + 0.5;
  run(west, south, gate - half, south);
  run(gate + half, south, east, south);
  run(west, north, west, south);
  run(west, north, east, north);
  run(east, north, east, south);
}

/** A sign over the street, with a digger's bucket for those who cannot read. */
function addGate(b: Builder): void {
  const { x, z } = SITE.gate;
  b.place(x, 0, z);
  const side = PLAN.roadHalfWidth + PLAN.sidewalk + 0.36;
  for (const s of [-1, 1]) {
    b.box(0.5, 0.3, 0.5, CONCRETE, s * side, OUT, 0);
    for (let i = 0; i < 6; i++)
      b.box(0.2, 0.5, 0.2, i % 2 ? 0x2f2c3f : COLORS.yellow, s * side, 0.2 + i * 0.5, 0);
    b.ball(0.16, COLORS.orange, s * side, 3.3, 0, 1);
  }
  b.box(2 * side + 0.2, 0.62, 0.14, COLORS.yellow, 0, 2.55, 0);
  for (let i = 0; i < 9; i++) b.box(0.22, 0.1, 0.17, 0x2f2c3f, (i - 4) * 0.46, 2.6, 0);
  // A hard hat and a shovel.
  b.cone(0.62, 0.62, 0.08, COLORS.orange, 0, 3.17, 0, 14);
  b.ball(0.48, COLORS.orange, 0, 3.24, 0, 1, [1, 0.85, 1]);
  b.box(0.12, 0.44, 0.98, 0xffa35c, 0, 3.22, 0);
}

/** Floors on columns, with some of the walls in, and a scaffold. */
function addHouse(b: Builder): void {
  const { x, z, width: w, depth: d } = SITE.house;
  b.place(x, OUT, z);
  const FLOOR = 1.05;
  for (let i = 0; i <= 3; i++) {
    const wide = i === 3 ? w * 0.55 : w;
    const at = i === 3 ? (wide - w) / 2 : 0;
    b.box(wide, 0.12, d, 0xe9e4da, at, i * FLOOR, 0);
    if (i === 3) break;
    for (const u of [-1, -0.33, 0.33, 1])
      for (const v of [-1, 1]) {
        if (i === 2 && u > 0.2) continue;
        b.box(
          0.14,
          FLOOR - 0.12,
          0.14,
          0xcbc6bb,
          u * (w / 2 - 0.12),
          i * FLOOR + 0.12,
          v * (d / 2 - 0.12),
        );
      }
  }
  const wall = (u: number, floor: number, width: number, high: number, color: number) =>
    b.box(width, high, 0.12, color, u, floor * FLOOR + 0.12, d / 2 - 0.12);
  const brick = 0xe07a55;
  wall(-1.42, 0, 1.1, FLOOR - 0.12, brick);
  wall(1.42, 0, 1.1, 0.5, brick);
  wall(-1.42, 1, 1.1, 0.62, brick);
  b.box(0.12, FLOOR - 0.12, d - 0.5, brick, w / 2 - 0.12, 0.12, 0);
  b.box(0.12, 0.4, d - 0.5, brick, w / 2 - 0.12, FLOOR + 0.12, 0);
  b.box(0.5, 0.32, 0.36, brick, 0.9, 2 * FLOOR + 0.12, 0.4);
  // Iron that sticks out of the columns.
  for (const u of [-1, -0.33])
    for (const v of [-1, 1])
      b.box(
        0.04,
        0.4,
        0.04,
        COLORS.trunk,
        u * (w / 2 - 0.12),
        3 * FLOOR + 0.12,
        v * (d / 2 - 0.12),
      );
  // The scaffold in front of the left half, with planks and a ladder.
  const front = d / 2 + 0.38;
  for (const u of [-w / 2, -w / 4, 0])
    for (const v of [front - 0.24, front + 0.24]) b.box(0.05, 2.9, 0.05, COLORS.metal, u, 0, v);
  for (const y of [1, 2]) {
    b.box(w / 2 + 0.1, 0.06, 0.56, COLORS.wood, -w / 4, y, front);
    b.box(w / 2 + 0.1, 0.05, 0.05, COLORS.yellow, -w / 4, y + 0.45, front + 0.26);
  }
  for (const s of [-0.13, 0.13])
    b.bar([0.25 + s, 0, front + 0.35], [0.1 + s, 2.2, front - 0.05], 0.045, COLORS.orange);
  for (let i = 1; i < 8; i++)
    b.box(0.26, 0.035, 0.035, COLORS.orange, 0.25 - i * 0.018, i * 0.27, front + 0.35 - i * 0.05);
}

/** Makes concrete: a silo, a hopper and a chute for the mixer. */
function addPlant(b: Builder): void {
  const { x, z } = SITE.plant;
  b.place(x, OUT, z);
  for (const u of [-0.62, 0.62])
    for (const v of [-0.62, 0.62]) b.box(0.14, 1.5, 0.14, COLORS.metal, -0.75 + u, 0, v);
  b.cone(0.35, 0.95, 0.7, 0xf2f3f7, -0.75, 1, 0, 14);
  b.cone(0.95, 0.95, 2.1, 0xf2f3f7, -0.75, 1.7, 0, 14);
  for (const y of [1.95, 3.35]) b.cone(0.98, 0.98, 0.16, COLORS.blue, -0.75, y, 0, 14);
  b.cone(0.98, 0.15, 0.5, 0xf2f3f7, -0.75, 3.8, 0, 14);
  b.ball(0.12, COLORS.red, -0.75, 4.38, 0, 0);
  b.box(1.5, 1, 1.3, COLORS.yellow, 0.95, 0.9, -0.1);
  for (const u of [0.35, 1.55])
    for (const v of [-0.6, 0.4]) b.box(0.12, 0.95, 0.12, COLORS.metal, u, 0, v);
  b.box(0.7, 0.42, 0.06, COLORS.glass, 0.95, 1.25, 0.56);
  b.box(1.65, 0.1, 1.45, COLORS.white, 0.95, 1.9, -0.1);
  b.bar([-0.1, 2.6, 0.2], [0.9, 2, 0.2], 0.2, COLORS.metal);
  b.bar([0.95, 1, 0.3], [0.95, 0.72, 1], 0.24, COLORS.metal);
}

/** Heaps of sand, gravel and stones between concrete walls. */
function addBays(b: Builder, random: Random): void {
  const { x, z, width: w, depth: d } = SITE.bays;
  b.place(x, OUT, z);
  const n = 3;
  b.box(w, 0.85, 0.2, CONCRETE, 0, 0, -d / 2 + 0.1);
  for (let i = 0; i <= n; i++) b.box(0.2, 0.7, d, CONCRETE, (i / n - 0.5) * (w - 0.2), 0, 0);
  const colors = [0xf7d98f, 0xa9adb8, 0xb8765a];
  for (let i = 0; i < n; i++) {
    const at = ((i + 0.5) / n - 0.5) * w;
    b.cone(0.95, 0.1, 0.95, colors[i]!, at, 0, -0.1, 9);
    for (let k = 0; k < 7; k++) {
      const a = random() * Math.PI * 2;
      b.gem(0.12, colors[i]!, at + Math.cos(a) * 0.8, 0.08, Math.sin(a) * 0.75 + 0.15);
    }
  }
}

/** Two offices on top of each other, with stairs. */
function addHuts(b: Builder): void {
  const { x, z, width: w, depth: d } = SITE.huts;
  const hut = (dx: number, y: number, color: number, door: number) => {
    b.place(x + dx, OUT + y, z);
    b.box(w - 0.6, 1.05, d, color, 0, 0.06, 0);
    b.box(w - 0.5, 0.08, d + 0.1, COLORS.white, 0, 1.1, 0);
    for (const s of [-1, 1]) {
      b.box(0.1, 1.05, 0.06, COLORS.white, s * (w / 2 - 0.35), 0.06, d / 2);
      b.box(0.78, 0.44, 0.05, COLORS.white, s * 1.05, 0.42, d / 2);
      b.box(0.68, 0.34, 0.08, COLORS.glass, s * 1.05, 0.47, d / 2);
    }
    b.box(0.42, 0.8, 0.08, door, 0, 0.08, d / 2);
  };
  hut(-0.3, 0, COLORS.blue, COLORS.yellow);
  hut(0.3, 1.18, COLORS.orange, COLORS.teal);
  b.place(x, OUT, z);
  b.box(1.2, 0.06, 0.6, COLORS.metal, 0.3, 1.16, d / 2 + 0.3);
  for (let i = 0; i < 7; i++)
    b.box(0.26, 0.05, 0.55, COLORS.metal, 1.05 + i * 0.22, 1.02 - i * 0.155, d / 2 + 0.3);
}

/** Containers in the colors of what goes in, for the garbage trucks. */
function addBins(b: Builder): void {
  const { x, z } = SITE.bins;
  [COLORS.teal, COLORS.blue, COLORS.orange].forEach((color, i) => {
    b.place(x + (i - 1) * 1.55, OUT, z);
    b.box(1.25, 0.8, 1, color, 0, 0.1, 0);
    b.box(1.35, 0.1, 1.1, COLORS.white, 0, 0.86, 0);
    b.box(0.7, 0.26, 0.05, COLORS.dark, 0, 0.56, 0.5);
    for (const s of [-1, 1]) b.box(0.16, 0.14, 0.9, COLORS.dark, s * 0.45, 0, 0);
    b.ball(0.16, nth([COLORS.yellow, COLORS.white, COLORS.pink], i), 0.2, 1.02, 0.1, 0);
  });
  // Bales of paper and cans.
  for (const [dx, dz, y, color] of [
    [0, 0, 0, 0xd9b27c],
    [0.75, 0.1, 0, 0x8fd0f0],
    [0.35, 0.05, 0.55, 0xf5a3b7],
  ] as const) {
    b.place(53.6 + dx, OUT, -57.6 + dz);
    b.box(0.66, 0.54, 0.62, color, 0, y, 0);
    for (const s of [-0.15, 0.15]) b.box(0.05, 0.56, 0.64, COLORS.white, s, y, 0);
  }
}

function addSmallThings(b: Builder, random: Random): void {
  const cone = (x: number, z: number) => {
    b.place(x, OUT, z);
    b.box(0.3, 0.04, 0.3, COLORS.orange, 0, 0, 0);
    b.cone(0.13, 0.03, 0.4, COLORS.orange, 0, 0.03, 0, 7);
    b.cone(0.1, 0.075, 0.1, COLORS.white, 0, 0.17, 0, 7);
  };
  const { rollers, trench } = SITE;
  for (const s of [-1, 1])
    for (const at of [-4, 0, 4]) cone(rollers[0]!.x + at, rollers[0]!.z + s * 1.1);
  for (const at of [-5, -1.7, 1.7, 5]) cone(rollers[1]!.x + 1.2, rollers[1]!.z + at);
  // The trench, lined with boards and with pipes along its bottom.
  b.place(trench.x, OUT, trench.z);
  b.box(trench.width, 0.02, trench.depth, 0x7a5638, 0, 0, 0);
  for (const s of [-1, 1])
    b.box(trench.width, 0.14, 0.09, COLORS.wood, 0, 0, (s * trench.depth) / 2);
  for (let i = 0; i < 9; i++)
    b.gem(
      0.26,
      DIRT,
      (i / 8 - 0.5) * trench.width,
      0.05,
      -trench.depth / 2 - 0.35 + random() * 0.1,
    );
  // Rings of concrete, bags, planks and barrels.
  for (const [x, z] of [
    [16.8, -72],
    [16.9, -70.3],
    [17, -58.6],
  ] as const) {
    b.place(x, OUT, z);
    for (const y of [0, 0.36]) {
      b.cone(0.62, 0.62, 0.32, CONCRETE, 0, y, 0, 14);
      b.cone(0.45, 0.45, 0.02, 0x6b6660, 0, y + 0.315, 0, 14);
    }
  }
  b.place(16.8, OUT, -65.5);
  for (let i = 0; i < 4; i++)
    b.box(0.9, 0.1, 3, i % 2 ? COLORS.wood : 0xdda56b, 0, i * 0.13, 0, i * 0.04);
  for (const [x, z, color] of [
    [26.2, -51.8, COLORS.blue],
    [26.9, -52.1, COLORS.red],
    [27.4, -51.6, COLORS.teal],
    [16.6, -76.4, COLORS.red],
    [17.3, -76.9, COLORS.blue],
  ] as const) {
    b.place(x, OUT, z);
    b.cone(0.24, 0.24, 0.6, color, 0, 0, 0, 10);
    for (const y of [0.17, 0.38]) b.cone(0.26, 0.26, 0.04, COLORS.white, 0, y, 0, 10);
  }
  for (const [x, z] of [
    [31.5, -52],
    [44.5, -51.9],
  ] as const) {
    b.place(x, OUT, z);
    b.box(1.1, 0.1, 0.8, COLORS.wood, 0, 0, 0);
    for (let i = 0; i < 6; i++)
      b.box(
        0.46,
        0.17,
        0.32,
        i % 2 ? 0xf3ead9 : 0xe4d6bd,
        i % 2 ? 0.26 : -0.26,
        0.1 + (i >> 1) * 0.17,
        0,
      );
  }
  // Floodlights.
  for (const [x, z] of [
    [33.2, -58.8],
    [47.2, -73.2],
    [18, -78.2],
    [55.6, -76.6],
  ] as const) {
    b.place(x, OUT, z);
    b.box(0.5, 0.12, 0.5, CONCRETE, 0, 0, 0);
    b.cone(0.06, 0.05, 2.7, COLORS.metal, 0, 0.1, 0, 6);
    b.box(0.95, 0.4, 0.14, COLORS.dark, 0, 2.7, 0, Math.PI / 4);
    b.box(0.85, 0.3, 0.17, 0xfff3b0, 0, 2.75, 0, Math.PI / 4);
  }
}
