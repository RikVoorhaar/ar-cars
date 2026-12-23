import * as THREE from 'three';
import { FARM } from '../farmland.ts';
import { HEIGHT, PLAN } from '../plan.ts';
import type { Random } from '../random.ts';
import { KIND } from '../tint.ts';
import type { Builder } from './builder.ts';
import { COLORS, FLOWERS, LEAVES, nth } from './colors.ts';
import { surfaceAt } from './ground.ts';
import { addBush, addFence, addFlower, addFruitTree, addHedge } from './plants.ts';

/** Everything on the farm that stands still. */

const { country: OUT } = HEIGHT;
const BARN = 0xd9483f;
const TRIM = 0xfffaf0;
const ROOF = 0x6d5f73;
const EARTH = 0xc99c6c;
const STRAW = 0xf2cd5c;

export function addFarmGround(b: Builder, random: Random): void {
  b.world(38, 44);
  let y = OUT + 0.004;
  const patch = (x: number, z: number, w: number, d: number, color: number, corner = 0.6) => {
    const outline = [
      [w / 2 - corner, d / 2 - corner, 0],
      [-w / 2 + corner, d / 2 - corner, Math.PI / 2],
      [-w / 2 + corner, -d / 2 + corner, Math.PI],
      [w / 2 - corner, -d / 2 + corner, -Math.PI / 2],
    ].flatMap(([u, v, from]) =>
      Array.from({ length: 5 }, (_, i) => {
        const a = from! + (i / 4) * (Math.PI / 2);
        return { x: x + u! + Math.cos(a) * corner, z: z + v! + Math.sin(a) * corner };
      }),
    );
    b.polygon(outline, color, (y += 0.0005));
  };
  // Where machines turn the grass is worn; what grows there comes with the life of the farm.
  for (const f of FARM.fields)
    patch(f.x + 0.35, f.z - 0.1, f.width + 2.7, f.depth + 1.7, 0xdcb887, 0.8);
  for (const f of FARM.fields) patch(f.x, f.z, f.width + 0.1, f.depth + 0.1, 0xb98352, 0.15);
  const { barn, house, shed, coop } = FARM;
  patch(barn.x - 0.1, barn.z + 3.6, barn.width + 1, 4, EARTH, 1);
  patch(house.x + 1.7, house.z + 1.95, 5.4, 1.1, 0xead7b8, 0.4);
  patch(coop.x, coop.z + 0.7, 1.7, 1.7, EARTH, 0.5);
  patch(shed.x, shed.z + 1.15, shed.width + 0.4, 1.6, 0xd5d3cd, 0.2);
  for (let i = 0; i < 40; i++) {
    const x = barn.x + (random() - 0.5) * 6;
    const z = barn.z + 2 + random() * 3.2;
    b.box(0.22, 0.012, 0.035, STRAW, x, y + 0.001, z, random() * 3);
  }
}

export function addFarm(b: Builder, random: Random): void {
  addGate(b);
  addHouse(b);
  addBarn(b);
  addSilos(b);
  addCoop(b);
  addShed(b);
  addPump(b);
  addStall(b);
  addHives(b);
  addBales(b);
  addEdges(b, random);
}

/** A wooden arch with a big carrot and a cow for those who cannot read. */
function addGate(b: Builder): void {
  const { x, z } = FARM.gate;
  const side = PLAN.roadHalfWidth + PLAN.sidewalk + 0.42;
  b.place(x, OUT, z);
  for (const s of [-1, 1]) {
    b.cone(0.13, 0.11, 3.4, COLORS.wood, s * side, 0, 0, 7);
    b.cone(0.36, 0.3, 0.32, 0xe08a5b, s * side, 0, 0.32, 8);
    for (let i = 0; i < 5; i++)
      b.gem(
        0.13,
        nth(FLOWERS, i),
        s * side + Math.cos(i * 1.3) * 0.2,
        0.36,
        0.32 + Math.sin(i * 1.3) * 0.18,
      );
  }
  // Trucks and buses fit below it.
  b.place(x, OUT + 0.5, z);
  b.box(2 * side + 0.7, 0.16, 0.16, COLORS.wood, 0, 2.75, 0);
  b.box(2.3, 0.66, 0.1, 0xfff1d6, 0, 2.02, 0);
  b.box(2.42, 0.07, 0.13, 0x9a6a43, 0, 2.66, 0);
  b.box(2.42, 0.07, 0.13, 0x9a6a43, 0, 1.98, 0);
  // Wheat, a sun and a carrot on the sign.
  for (const s of [-0.75, -0.6, -0.45]) {
    b.box(0.035, 0.34, 0.04, 0xe0a92f, s, 2.1, 0.06);
    b.ball(0.07, 0xffcf40, s, 2.48, 0.07, 0, [0.8, 1.7, 0.5]);
  }
  b.as(KIND.lamp, () => b.ball(0.19, 0xffd23f, 0.05, 2.34, 0.07, 1, [1, 1, 0.3]));
  b.ball(0.13, 0xff8a2b, 0.75, 2.26, 0.08, 1, [0.85, 1.7, 0.5]);
  b.ball(0.1, 0x5fb54a, 0.75, 2.52, 0.08, 0, [1.2, 0.9, 0.5]);
  // A cow looks over it.
  b.ball(0.3, 0xffffff, 0, 3.12, 0.02, 1, [0.95, 1, 0.85]);
  b.ball(0.22, 0xffb3c0, 0, 2.98, 0.18, 1, [1.1, 0.7, 0.7]);
  b.ball(0.15, 0x4a3b45, 0.15, 3.25, 0.13, 0);
  for (const s of [-1, 1]) {
    b.ball(0.045, 0x2b2430, s * 0.12, 3.18, 0.27, 0);
    b.ball(0.12, s > 0 ? 0x4a3b45 : 0xffffff, s * 0.36, 3.2, 0, 0, [1.4, 0.7, 0.6]);
    b.cone(0.055, 0.02, 0.2, 0xf5e6c8, s * 0.17, 3.36, 0, 5);
    b.ball(0.03, 0xd97a90, s * 0.07, 2.99, 0.34, 0);
  }
  b.glow(0, 2.4, 0.3, 1.5, 0xffb45a);
}

function addHouse(b: Builder): void {
  const { x, z, width: w, depth: d } = FARM.house;
  b.place(x, OUT, z);
  b.box(w + 0.16, 0.16, d + 0.16, COLORS.stone, 0, 0, 0);
  b.box(w, 1.6, d, 0xfff1d6, 0, 0.1, 0);
  b.gable(w - 0.02, 1.15, d - 0.02, 0xfff1d6, 0, 1.68, 0);
  // A thatched roof that hangs over, in two slabs.
  const slope = Math.atan2(1.15, d / 2);
  for (const s of [-1, 1]) {
    const g = new THREE.BoxGeometry(w + 0.5, 0.16, Math.hypot(1.15, d / 2) + 0.35)
      .rotateX(s * slope)
      .translate(0, 1.68 + 1.15 / 2 + 0.03, (s * d) / 4 + s * 0.06);
    b.shape(g, 0xd98a4b);
  }
  b.box(w + 0.54, 0.14, 0.26, 0xb96a35, 0, 2.83, 0);
  b.box(0.34, 0.9, 0.34, 0xb8543f, w * 0.28, 2.4, -0.3);
  b.box(0.42, 0.1, 0.42, 0xe8ddd0, w * 0.28, 3.26, -0.3);
  const front = d / 2;
  b.as(KIND.plain, () => b.box(0.62, 1.05, 0.08, 0x3f9b5b, 0, 0.14, front));
  b.ball(0.045, COLORS.yellow, 0.2, 0.62, front + 0.06, 0);
  b.box(0.9, 0.1, 0.36, COLORS.stone, 0, 0, front + 0.2);
  for (const s of [-1, 1]) {
    b.box(0.66, 0.66, 0.06, TRIM, s * 1.12, 0.62, front);
    b.box(0.54, 0.54, 0.08, COLORS.glass, s * 1.12, 0.68, front);
    b.box(0.04, 0.54, 0.1, TRIM, s * 1.12, 0.68, front);
    for (const t of [-1, 1])
      b.as(KIND.plain, () =>
        b.box(0.15, 0.66, 0.05, 0x3f9b5b, s * 1.12 + t * 0.42, 0.62, front + 0.01),
      );
    b.box(0.7, 0.12, 0.16, 0x9a6a43, s * 1.12, 0.46, front + 0.07);
    for (let i = 0; i < 4; i++)
      b.gem(
        0.09,
        nth([COLORS.red, 0xffffff, COLORS.pink], i),
        s * 1.12 + (i - 1.5) * 0.16,
        0.57,
        front + 0.08,
      );
  }
  // In the gable towards the camera.
  b.box(0.06, 0.56, 0.6, TRIM, w / 2, 1.52, 0);
  b.box(0.08, 0.44, 0.48, COLORS.glass, w / 2, 1.58, 0);
  b.box(0.06, 0.6, 0.66, TRIM, w / 2, 0.6, 0.35);
  b.box(0.08, 0.48, 0.54, COLORS.glass, w / 2, 0.66, 0.35);
  b.glow(0, 1.1, front + 0.4, 1.4);
  // A bench in the sun.
  b.box(0.8, 0.06, 0.28, COLORS.wood, -1.15, 0.24, front + 0.6);
  b.box(0.8, 0.22, 0.05, COLORS.wood, -1.15, 0.34, front + 0.46);
}

/** The big barn. Its front is open, so that everybody sees the cows in winter. */
function addBarn(b: Builder): void {
  const { x, z, width: w, depth: d } = FARM.barn;
  b.place(x, OUT, z);
  const front = d / 2;
  const H = 1.95;
  b.box(w, 0.06, d, 0xd9b98a, 0, 0, 0);
  b.box(w, H, 0.12, BARN, 0, 0, -front + 0.06);
  for (const s of [-1, 1]) {
    b.box(0.12, H, d, BARN, (s * (w - 0.12)) / 2, 0, 0);
    b.box(0.16, H, 0.16, TRIM, (s * (w - 0.1)) / 2, 0, front - 0.02);
  }
  // Two posts divide the front into three stalls, with half doors that stand open.
  for (const s of [-1, 1]) b.box(0.13, H, 0.13, TRIM, (s * w) / 6, 0, front - 0.06);
  b.box(w, 0.34, 0.12, BARN, 0, H - 0.1, front - 0.06);
  b.box(w + 0.04, 0.07, 0.16, TRIM, 0, H - 0.12, front - 0.05);
  for (const s of [-1, 1]) {
    const at = s * (w / 2 + 0.36);
    b.box(0.66, 1.45, 0.07, BARN, at, 0.06, front + 0.02);
    b.box(0.7, 0.07, 0.09, TRIM, at, 0.08, front + 0.02);
    b.box(0.7, 0.07, 0.09, TRIM, at, 1.42, front + 0.02);
    b.bar([at - 0.28, 0.14, front + 0.06], [at + 0.28, 1.4, front + 0.06], 0.07, TRIM);
  }
  // A mansard roof with the ridge along x; its near half ends above the front.
  const line: [number, number][] = [
    [front + 0.12, H + 0.1],
    [front - 0.42, H + 0.95],
    [0, H + 1.45],
    [-front + 0.42, H + 0.95],
    [-front - 0.28, H + 0.1],
  ];
  const gable = new THREE.Shape(
    [
      [front - 0.05, H - 0.05] as [number, number],
      ...line.map(([u, v]): [number, number] => [u * 0.94, v - 0.06]),
      [-front + 0.05, H - 0.05] as [number, number],
    ].map(([u, v]) => new THREE.Vector2(-u, v)),
  );
  for (const s of [-1, 1])
    b.shape(
      new THREE.ExtrudeGeometry(gable, { depth: 0.12, bevelEnabled: false })
        .translate(0, 0, -0.06)
        .rotateY(Math.PI / 2),
      BARN,
      (s * (w - 0.12)) / 2,
      0,
      0,
    );
  for (let i = 1; i < line.length; i++) {
    const [u0, v0] = line[i - 1]!;
    const [u1, v1] = line[i]!;
    const g = new THREE.BoxGeometry(w + 0.5, 0.11, Math.hypot(u1 - u0, v1 - v0) + 0.06)
      .rotateX(-Math.atan2(v1 - v0, u1 - u0))
      .translate(0, (v0 + v1) / 2, (u0 + u1) / 2);
    b.shape(g, ROOF);
  }
  // A round window and a weather vane.
  b.box(0.06, 0.62, 0.62, TRIM, w / 2, H + 0.25, 0);
  b.box(0.08, 0.48, 0.48, COLORS.glass, w / 2, H + 0.32, 0);
  b.box(0.05, 0.6, 0.05, COLORS.dark, -w * 0.3, H + 1.45, 0);
  b.box(0.5, 0.05, 0.05, COLORS.dark, -w * 0.3, H + 1.9, 0);
  b.ball(0.12, COLORS.red, -w * 0.3, H + 2.12, 0, 0, [1.5, 1, 0.5]);
  // Straw inside, and hay in the rack at the back.
  b.box(w - 0.4, 0.05, d - 0.5, STRAW, 0, 0.06, 0);
  b.box(w - 0.6, 0.5, 0.3, 0x9a6a43, 0, 0.5, -front + 0.3);
  b.ball(0.3, 0xe8c04c, 0, 1, -front + 0.32, 1, [w * 1.2, 0.8, 0.9]);
  b.glow(0, 1.2, front - 0.4, 2.2, 0xffb45a, 0.1);
  for (const s of [-1, 1]) b.glow((s * w) / 3, 0.9, front, 1.3, 0xffb45a, 0.05);
}

function addSilos(b: Builder): void {
  const { x, z } = FARM.silos;
  for (const [dx, h, color] of [
    [0, 3.1, COLORS.red],
    [1.5, 2.5, COLORS.blue],
  ] as const) {
    b.place(x + dx, OUT, z + dx * 0.1);
    b.cone(0.62, 0.62, h, 0xe3e8ee, 0, 0, 0, 14);
    for (let i = 1; i < 4; i++) b.cone(0.635, 0.635, 0.05, 0xb9c3cf, 0, (h * i) / 4, 0, 14);
    b.cone(0.68, 0.1, 0.55, color, 0, h, 0, 14);
    b.ball(0.11, color, 0, h + 0.58, 0, 0);
    for (const s of [-0.12, 0.12]) b.box(0.03, h, 0.03, COLORS.metal, s + 0.3, 0, 0.58);
    for (let i = 0; i < h / 0.3; i++)
      b.box(0.24, 0.03, 0.03, COLORS.metal, 0.3, 0.15 + i * 0.3, 0.58);
  }
}

/** A house for the chickens on little legs. */
function addCoop(b: Builder): void {
  const { x, z } = FARM.coop;
  b.place(x, OUT, z);
  for (const [u, v] of [
    [-0.4, -0.25],
    [0.4, -0.25],
    [-0.4, 0.25],
    [0.4, 0.25],
  ] as const)
    b.box(0.07, 0.3, 0.07, COLORS.wood, u, 0, v);
  b.box(0.95, 0.55, 0.66, 0xffd97a, 0, 0.28, 0);
  b.gable(1.1, 0.42, 0.9, COLORS.red, 0, 0.82, 0);
  b.box(0.24, 0.3, 0.05, 0x4a3b35, 0.12, 0.34, 0.33);
  b.bar([0.12, 0.3, 0.34], [0.12, 0.02, 0.85], 0.13, COLORS.wood);
}

/** Three bays for machines; what stands in them can be tapped, so it is not drawn here. */
function addShed(b: Builder): void {
  const { x, z, width: w, depth: d } = FARM.shed;
  b.place(x, OUT, z);
  const H = 1.75;
  const WALL = 0x5fa0d8;
  b.box(w, 0.05, d, 0xd5d3cd, 0, 0, 0);
  b.box(w, H, 0.1, WALL, 0, 0, -d / 2 + 0.05);
  for (let i = 0; i <= 3; i++) {
    const at = (i / 3 - 0.5) * (w - 0.12);
    b.box(0.12, H, i % 3 ? 0.12 : d, i % 3 ? TRIM : WALL, at, 0, i % 3 ? d / 2 - 0.06 : 0);
  }
  b.box(w + 0.06, 0.26, 0.12, TRIM, 0, H - 0.06, d / 2 - 0.05);
  const roof = new THREE.BoxGeometry(w + 0.4, 0.1, d + 0.6)
    .rotateX(0.14)
    .translate(0, H + 0.3, 0.05);
  b.shape(roof, 0xf2a03d);
  for (let i = 0; i < 9; i++) {
    const rib = new THREE.BoxGeometry(0.06, 0.05, d + 0.6)
      .rotateX(0.14)
      .translate((i / 8 - 0.5) * w, H + 0.37, 0.05);
    b.shape(rib, 0xd9862a);
  }
  for (let i = 0; i < 3; i++) b.glow(((i + 0.5) / 3 - 0.5) * w, 1.1, d / 2, 1.3, 0xffd9a0, 0.05);
}

/** The tower of the wind pump; its wheel turns, so that is not drawn here. */
function addPump(b: Builder): void {
  const { x, z } = FARM.pump;
  b.place(x, OUT, z);
  const H = 3.5;
  for (const [u, v] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ] as const)
    b.bar([u * 0.5, 0, v * 0.5], [u * 0.1, H, v * 0.1], 0.07, COLORS.metal);
  for (let i = 1; i < 4; i++) {
    const r = 0.5 - (0.4 * i) / 4 + 0.02;
    const y = (H * i) / 4;
    for (const s of [-1, 1]) {
      b.box(2 * r, 0.05, 0.05, COLORS.metal, 0, y, s * r);
      b.box(0.05, 0.05, 2 * r, COLORS.metal, s * r, y, 0);
    }
  }
  b.box(0.7, 0.34, 0.4, COLORS.stone, 0, 0, 0.95);
  b.box(0.58, 0.02, 0.28, COLORS.water, 0, 0.3, 0.95);
}

/** Vegetables and flowers for sale. */
function addStall(b: Builder): void {
  const { x, z } = FARM.stall;
  b.place(x, OUT, z);
  for (const s of [-1, 1])
    for (const v of [-0.4, 0.5]) b.box(0.07, 1.5, 0.07, COLORS.wood, s, 0, v);
  b.box(2, 0.5, 0.5, 0xd9a566, 0, 0, 0.35);
  for (let i = 0; i < 8; i++) {
    const g = new THREE.BoxGeometry(0.28, 0.05, 1.3)
      .rotateX(0.26)
      .translate((i - 3.5) * 0.28, 1.6, 0.1);
    b.shape(g, i % 2 ? 0xffffff : 0x3f9b5b);
    b.box(0.28, 0.16, 0.03, i % 2 ? 0xffffff : 0x3f9b5b, (i - 3.5) * 0.28, 1.28, 0.73);
  }
  ([0xff8a2b, 0xf2445b, 0x5fb54a, 0xffd23f] as const).forEach((color, i) => {
    const at = (i - 1.5) * 0.48;
    b.box(0.42, 0.12, 0.42, 0x9a6a43, at, 0.5, 0.36);
    for (let k = 0; k < 5; k++)
      b.as(KIND.plain, () =>
        b.ball(
          0.095,
          color,
          at + ((k % 3) - 1) * 0.12,
          0.66 + (k > 2 ? 0.06 : 0),
          0.28 + (k > 2 ? 0.17 : 0),
          0,
        ),
      );
  });
  b.glow(0, 1.2, 0.8, 1.4);
}

function addHives(b: Builder): void {
  const { x, z } = FARM.hives;
  [0xffd23f, 0x7ac8ff, 0xffa3c0].forEach((color, i) => {
    b.place(x + (i - 1) * 0.95, OUT, z + (i % 2) * 0.3);
    for (const s of [-0.18, 0.18]) b.box(0.07, 0.18, 0.4, COLORS.wood, s, 0, 0);
    b.box(0.52, 0.3, 0.46, color, 0, 0.18, 0);
    b.box(0.52, 0.26, 0.46, 0xffffff, 0, 0.49, 0);
    b.box(0.6, 0.07, 0.54, 0x9a6a43, 0, 0.75, 0);
    b.box(0.24, 0.05, 0.05, 0x3a3550, 0, 0.23, 0.22);
  });
}

function addBales(b: Builder): void {
  const { barn } = FARM;
  // A stack beside the barn.
  const x = barn.x - barn.width / 2 + 0.2;
  const z = barn.z + 3.1;
  [
    [0, 0],
    [0.86, 0],
    [0.43, 0.68],
  ].forEach(([dx, y]) => {
    const g = new THREE.CylinderGeometry(0.42, 0.42, 0.8, 11)
      .rotateX(Math.PI / 2)
      .translate(0, 0.42, 0);
    b.place(x + dx!, OUT + y!, z);
    b.shape(g, STRAW);
    b.shape(
      new THREE.CylinderGeometry(0.22, 0.22, 0.83, 9).rotateX(Math.PI / 2).translate(0, 0.42, 0),
      0xd9ab3c,
    );
  });
}

function addEdges(b: Builder, random: Random): void {
  const { meadow: m, orchard, bounds } = FARM;
  const [w, e, n, s] = [m.x - m.width / 2, m.x + m.width / 2, m.z - m.depth / 2, m.z + m.depth / 2];
  // Open towards the barn.
  const gap = 0.9;
  addFence(b, w, n, m.x - gap, n, OUT);
  addFence(b, m.x + gap, n, e, n, OUT);
  for (const [x0, z0, x1, z1] of [
    [e, n, e, s],
    [e, s, w, s],
    [w, s, w, n],
  ] as const)
    addFence(b, x0, z0, x1, z1, OUT);
  // The trough in the meadow.
  b.place(e - 0.7, OUT, n + 1.2);
  b.box(0.4, 0.26, 1.2, 0x9a6a43, 0, 0, 0);
  b.box(0.28, 0.02, 1.06, 0x4fb9ea, 0, 0.22, 0);

  for (let i = 0; i < 6; i++)
    addFruitTree(
      b,
      orchard.x + (i / 5 - 0.5) * orchard.width,
      OUT,
      orchard.z + (i % 2 ? 0.45 : -0.45),
      0.95,
      nth(LEAVES, i),
      i % 3 === 2 ? 0xffc83d : 0xf2445b,
    );
  // Hedges around it, with openings to look through.
  const { minX, maxX, maxZ } = bounds;
  for (let x = 25; x < maxX - 4.5; x += 5.2) addHedge(b, x, maxZ - 0.5, x + 4.2, maxZ - 0.5, OUT);
  for (let z = 32; z < maxZ - 4.5; z += 5.2) addHedge(b, maxX - 0.5, z, maxX - 0.5, z + 4.2, OUT);
  for (let i = 0; i < 420; i++) {
    const x = minX + 0.5 + random() * (maxX - minX - 1);
    const z = bounds.minZ + 0.5 + random() * (maxZ - bounds.minZ - 1);
    const free = [-0.45, 0.45].every(
      (d) => surfaceAt(x + d, z) + surfaceAt(x, z + d) === 'grassgrass',
    );
    if (!free || !isLawn(x, z)) continue;
    if (random() < 0.12) addBush(b, random, x, OUT, z);
    else addFlower(b, x, OUT, z, nth(FLOWERS, i));
  }
}

/** Grass where nothing else of the farm is. */
function isLawn(x: number, z: number): boolean {
  const { fields, barn, house, shed, meadow, orchard, pump, stall, hives, silos, coop } = FARM;
  const inside = (
    p: { x: number; z: number; width: number; depth: number },
    margin: number,
    front = margin,
  ) =>
    Math.abs(x - p.x) < p.width / 2 + margin &&
    z > p.z - p.depth / 2 - margin &&
    z < p.z + p.depth / 2 + front;
  return (
    !fields.some((f) => inside(f, 1.8)) &&
    !inside(barn, 1, 4.2) &&
    !inside(house, 0.4, 1.6) &&
    !inside(shed, 0.4, 1.8) &&
    !inside(orchard, 0.5) &&
    !inside(meadow, 0.5) &&
    ![pump, stall, hives, silos, { ...silos, x: silos.x + 1.5 }, coop, FARM.gate].some(
      (p) => Math.hypot(p.x - x, p.z - z) < 1.7,
    )
  );
}
