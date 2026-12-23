import * as THREE from 'three';
import { Hop, PALETTE } from './common.ts';
import { sculpt, type Sculpt } from './sculpt.ts';
import { Fun, type Zoo, leap } from './zooCreature.ts';
import * as kinds from './zooKinds.ts';
import type { Enclosure, Spot, ZooPlan } from './zooPlan.ts';
import { playZoo } from './zooSounds.ts';

const PATH = 0xffe9c4;
const EDGE = 0xeccf9d;
const LAWN = 0x9bdc6c;

/** A flat shape on the ground from its outline. */
function flat(s: Sculpt, outline: readonly Spot[], color: number, y: number): void {
  const shape = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z)));
  s.add(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), color, 0, y, 0);
}

/** A flat winding strip along a line; `closed` joins its ends. */
function strip(
  s: Sculpt,
  line: readonly Spot[],
  width: number,
  color: number,
  y: number,
  closed: boolean,
): void {
  const curve = new THREE.CatmullRomCurve3(
    line.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    closed,
    'centripetal',
  );
  const n = line.length * 2;
  const positions: number[] = [];
  const index: number[] = [];
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  for (let i = 0; i <= n; i++) {
    curve.getPoint(i / n, p);
    curve.getTangent(i / n, t).normalize();
    const w = width / 2;
    positions.push(p.x - t.z * w, 0, p.z + t.x * w, p.x + t.z * w, 0, p.z - t.x * w);
    const a = i * 2;
    if (i < n) index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const normals = positions.map((_, i) => (i % 3 === 1 ? 1 : 0));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute(
    'uv',
    new THREE.Float32BufferAttribute(new Float32Array((positions.length / 3) * 2), 2),
  );
  geometry.setIndex(index);
  s.add(geometry, color, 0, y, 0);
}

/** Walks along an outline and calls back about every `every`. */
function along(
  outline: readonly Spot[],
  every: number,
  put: (x: number, z: number, i: number, heading: number) => void,
): void {
  let count = 0;
  for (let i = 0; i < outline.length; i++) {
    const [ax, az] = outline[i]!;
    const [bx, bz] = outline[(i + 1) % outline.length]!;
    const length = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.round(length / every));
    for (let k = 0; k < n; k++)
      put(
        ax + ((bx - ax) * k) / n,
        az + ((bz - az) * k) / n,
        count++,
        Math.atan2(-(bz - az), bx - ax),
      );
  }
}

function border(s: Sculpt, room: Enclosure): void {
  const { outline } = room;
  const next = (i: number) => outline[(i + 1) % outline.length]!;
  if (room.border === 'hedge') {
    outline.forEach(([x, z], i) => {
      const [bx, bz] = next(i);
      const dx = bx - x;
      const dz = bz - z;
      s.add(
        new THREE.CylinderGeometry(0.15, 0.15, Math.hypot(dx, dz) + 0.05, 6, 1, true),
        i % 2 ? 0x4aa84e : 0x54b556,
        (x + bx) / 2,
        0.13,
        (z + bz) / 2,
        [0, Math.atan2(-dz, dx), Math.PI / 2],
      );
    });
    along(outline, 1.7, (x, z, i) =>
      s.dot(0.06, [0xff8fb3, 0xffffff, 0xffd23f][i % 3]!, x, 0.28, z),
    );
  } else if (room.border === 'fence') {
    outline.forEach(([x, z], i) => {
      const [bx, bz] = next(i);
      for (const y of [0.16, 0.3])
        s.add(
          new THREE.CylinderGeometry(0.025, 0.025, Math.hypot(bx - x, bz - z), 4, 1, true),
          0xc98d56,
          (x + bx) / 2,
          y,
          (z + bz) / 2,
          [0, Math.atan2(-(bz - z), bx - x), Math.PI / 2],
        );
    });
    along(outline, 0.95, (x, z) => s.tube(0.05, 0.055, 0.38, 0xa86c3e, x, 0.19, z, undefined, 4));
  } else if (room.border === 'rocks') {
    const tones = room.color ? [room.color, 0xffffff, 0xc7e6f5] : [0xb9b2ad, 0xcbc5bf, 0xa69f9b];
    along(outline, 0.66, (x, z, i) =>
      s.ball(
        0.225 + ((i * 7) % 4) * 0.027,
        tones[i % 3]!,
        x,
        0.07,
        z,
        [1.25, 1 + ((i * 3) % 5) * 0.09, 1.1],
        5,
      ),
    );
  } else
    along(outline, 0.34, (x, z, i) => {
      const h = 0.3 + ((i * 5) % 4) * 0.022;
      s.tube(0.115, 0.12, h, i % 2 ? 0xb07a4a : 0x9c683d, x, h / 2, z, undefined, 5, true);
      s.disc(0.115, 0xe9c491, x, h, z, undefined, 5);
    });
}

const trees = {
  /** Flat-topped, from the savanna. */
  acacia: (s: Sculpt, x: number, z: number, k: number) =>
    s
      .bar([x, 0, z], [x + 0.1 * k, 1.2 * k, z], 0.07 * k, 0x9a6a42, 5)
      .bar([x + 0.06 * k, 0.8 * k, z], [x - 0.3 * k, 1.3 * k, z + 0.1], 0.045 * k, 0x9a6a42, 4)
      .ball(0.62 * k, 0x8fbf45, x + 0.12 * k, 1.38 * k, z, [1, 0.3, 0.9], 8)
      .ball(0.42 * k, 0xa5cf55, x - 0.3 * k, 1.32 * k, z + 0.1, [1, 0.32, 0.9], 6),
  palm: (s: Sculpt, x: number, z: number, k: number) => {
    s.bar([x, 0, z], [x + 0.08, 0.7 * k, z], 0.07, 0xb98a58, 5).bar(
      [x + 0.08, 0.7 * k, z],
      [x + 0.22, 1.35 * k, z],
      0.055,
      0xb98a58,
      5,
    );
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      s.add(
        new THREE.ConeGeometry(0.15, 0.75 * k, 4, 1, true)
          .translate(0, 0.36 * k, 0)
          .scale(1, 1, 0.25)
          .rotateX(Math.PI / 2 + 0.3)
          .rotateY(a),
        i % 2 ? 0x46b04e : 0x5cc45a,
        x + 0.22,
        1.36 * k,
        z,
      );
    }
    return s.ball(0.06, 0x8a5a36, x + 0.16, 1.29 * k, z + 0.07, undefined, 5);
  },
  round: (s: Sculpt, x: number, z: number, k: number) =>
    s
      .tube(0.07, 0.1, 0.5 * k, 0x9a6a42, x, 0.25 * k, z, undefined, 5, true)
      .ball(0.42 * k, 0x4fae52, x, 0.82 * k, z, [1, 1, 1], 8)
      .ball(0.28 * k, 0x66c25f, x + 0.2 * k, 1.05 * k, z + 0.12, undefined, 5),
  fir: (s: Sculpt, x: number, z: number, k: number) =>
    s
      .tube(0.06, 0.08, 0.25, 0x8a5a36, x, 0.12, z, undefined, 5, true)
      .cone(0.4 * k, 0.7 * k, 0x3c9a5f, x, 0.5 * k, z, undefined, 7)
      .cone(0.3 * k, 0.6 * k, 0x49ac6c, x, 0.9 * k, z, undefined, 8),
  /** Bare rocks with snow on them. */
  peak: (s: Sculpt, x: number, z: number, k: number) =>
    s
      .cone(0.6 * k, 1.1 * k, 0xa9b0ba, x, 0.5 * k, z, undefined, 6)
      .cone(0.27 * k, 0.45 * k, 0xffffff, x, 0.86 * k, z, undefined, 6)
      .cone(0.4 * k, 0.65 * k, 0xbfc5cd, x + 0.5 * k, 0.3 * k, z + 0.08, undefined, 6),
  snowy: (s: Sculpt, x: number, z: number, k: number) =>
    s
      .tube(0.06, 0.08, 0.25, 0x8a5a36, x, 0.12, z, undefined, 5, true)
      .cone(0.4 * k, 0.7 * k, 0x3c9a5f, x, 0.5 * k, z, undefined, 7)
      .cone(0.3 * k, 0.6 * k, 0xf6fcff, x, 0.92 * k, z, undefined, 8),
  bamboo: (s: Sculpt, x: number, z: number, k: number) => {
    for (let i = 0; i < 4; i++) {
      const h = (1.05 + ((i * 3) % 4) * 0.18) * k;
      const bx = x + (i % 2) * 0.16 - 0.08;
      const bz = z + i * 0.11 - 0.16;
      s.tube(0.03, 0.035, h, i % 2 ? 0x8fcf58 : 0x79bd49, bx, h / 2, bz, undefined, 5, true);
      for (const t of [0.6, 0.8, 1])
        s.dot(0.13, 0x58b84c, bx + (i % 2 ? 0.08 : -0.08), h * t, bz, [1.1, 0.3, 0.6]);
    }
    return s;
  },
  bush: (s: Sculpt, x: number, z: number, k: number) =>
    s
      .ball(0.24 * k, 0x4fae52, x, 0.12 * k, z, [1.15, 0.9, 1], 6)
      .ball(0.17 * k, 0x68c663, x + 0.2 * k, 0.1 * k, z + 0.07, undefined, 5),
  cactus: (s: Sculpt, x: number, z: number, k: number) => {
    s.tube(0.09, 0.1, 0.7 * k, 0x4fae6a, x, 0.35 * k, z, undefined, 7)
      .ball(0.09, 0x4fae6a, x, 0.7 * k, z, undefined, 5)
      .bar([x, 0.3 * k, z], [x + 0.22, 0.34 * k, z], 0.055, 0x4fae6a, 5)
      .bar([x + 0.22, 0.32 * k, z], [x + 0.22, 0.56 * k, z], 0.055, 0x4fae6a, 5)
      .bar([x, 0.42 * k, z], [x - 0.2, 0.46 * k, z], 0.05, 0x4fae6a, 5)
      .bar([x - 0.2, 0.44 * k, z], [x - 0.2, 0.62 * k, z], 0.05, 0x4fae6a, 5);
    return s.dot(0.07, 0xff7fb0, x, 0.8 * k, z);
  },
} as const;
type Tree = keyof typeof trees;

/** Plants by room, as shares of its half width and depth; the tall ones at the back. */
const PLANTS: Partial<
  Record<Enclosure['id'], readonly (readonly [Tree, number, number, number])[]>
> = {
  elephants: [
    ['palm', -0.82, -0.72, 1.25],
    ['bush', 0.75, -0.78, 1],
    ['round', 0.3, -0.76, 1.1],
  ],
  savanna: [
    ['acacia', -0.35, -0.72, 1.45],
    ['acacia', 0.85, -0.75, 1.1],
    ['bush', -0.12, 0.82, 0.7],
  ],
  bear: [
    ['fir', -0.68, -0.72, 1.4],
    ['fir', 0.0, -0.8, 1.15],
    ['fir', 0.62, -0.76, 1.5],
  ],
  monkeys: [
    ['palm', -0.3, -0.8, 1.2],
    ['bush', 0.45, -0.75, 1.2],
    ['bush', 0.72, 0.76, 0.8],
    ['bush', -0.72, 0.76, 0.8],
  ],
  gorilla: [
    ['round', -0.64, -0.74, 1.35],
    ['palm', 0.6, -0.76, 1.15],
    ['bush', 0, -0.82, 1.1],
  ],
  lions: [['acacia', 0.55, -0.66, 1.2]],
  crocodile: [
    ['palm', -0.72, -0.84, 0.9],
    ['bush', 0.72, -0.84, 0.8],
  ],
  rhino: [
    ['acacia', -0.62, -0.78, 1.05],
    ['bush', 0.7, -0.8, 0.9],
  ],
  hippos: [
    ['bush', -0.82, -0.82, 0.9],
    ['palm', 0.82, -0.84, 0.95],
  ],
  tiger: [
    ['palm', -0.62, -0.72, 1.1],
    ['round', 0.62, -0.76, 1],
    ['bush', 0.05, -0.8, 1],
  ],
  desert: [
    ['cactus', -0.8, -0.68, 1.15],
    ['cactus', 0.12, -0.78, 0.85],
    ['palm', -0.42, -0.78, 1],
  ],
  kangaroo: [
    ['round', -0.66, -0.7, 0.95],
    ['bush', 0.65, -0.76, 0.9],
  ],
  panda: [
    ['bamboo', -0.5, -0.62, 1.1],
    ['bamboo', 0.35, -0.72, 0.95],
  ],
  jungle: [
    ['palm', -0.6, -0.62, 1.05],
    ['bush', 0.72, 0.0, 0.9],
    ['bush', -0.72, 0.0, 0.8],
    ['round', 0.7, -0.7, 0.9],
  ],
  highland: [
    ['fir', -0.8, -0.74, 1.4],
    ['peak', 0.05, -0.74, 0.75],
    ['fir', 0.78, -0.76, 1.2],
  ],
  muskOx: [
    ['peak', -0.55, -0.72, 1],
    ['snowy', 0.35, -0.78, 1.1],
    ['snowy', 0.72, -0.72, 1.4],
  ],
  moose: [
    ['fir', -0.7, -0.74, 1.5],
    ['round', 0.05, -0.8, 1.05],
    ['fir', 0.7, -0.76, 1.25],
  ],
  sloth: [
    ['palm', -0.66, -0.74, 1.2],
    ['bush', -0.2, -0.8, 1.2],
    ['bush', 0.72, 0.3, 0.9],
  ],
  redPanda: [
    ['bamboo', -0.6, -0.7, 1.1],
    ['round', 0.1, -0.78, 1.15],
    ['bamboo', 0.62, -0.7, 0.95],
  ],
  alpacas: [
    ['peak', -0.3, -0.74, 0.85],
    ['cactus', 0.7, -0.72, 0.9],
  ],
  capybaras: [
    ['palm', 0.1, -0.84, 0.95],
    ['bush', 0.8, -0.82, 0.9],
  ],
  anteater: [
    ['acacia', -0.55, -0.76, 1.05],
    ['bush', 0.68, -0.8, 0.8],
  ],
  bigEars: [
    ['round', -0.55, -0.68, 1.15],
    ['palm', 0.55, -0.72, 1.05],
  ],
  otter: [['bush', -0.75, -0.84, 0.8]],
  boars: [
    ['round', -0.66, -0.76, 1.1],
    ['fir', 0.0, -0.82, 1],
  ],
  lemurs: [
    ['palm', -0.6, -0.7, 1.1],
    ['round', 0.55, -0.74, 0.95],
  ],
  porcupine: [
    ['bush', -0.55, -0.74, 1],
    ['fir', 0.5, -0.74, 0.95],
  ],
  armadillo: [
    ['cactus', -0.6, -0.68, 1],
    ['cactus', 0.55, -0.74, 0.8],
  ],
  koala: [['bush', -0.6, -0.76, 0.8]],
  reindeer: [
    ['snowy', -0.7, -0.72, 1.25],
    ['snowy', -0.2, -0.78, 0.95],
    ['snowy', 0.72, -0.74, 1.15],
  ],
  fennecs: [
    ['cactus', 0.6, -0.76, 0.85],
    ['palm', -0.6, -0.78, 0.8],
  ],
  raccoon: [['round', 0.5, -0.72, 0.95]],
};

/** A rock for the lions and what else belongs to one enclosure only. */
function eastern(plan: ZooPlan, floors: Sculpt, low: Sculpt): void {
  const n = plan.near;
  // A rock for the lions, ice for the polar bear, mud for the rhino, lily pads for the hippos.
  const { lions, polar, rhino, hippos, seaLion } = plan.rooms;
  low
    .ball(0.5, 0xd8c3a0, lions.x + n * 0.05, 0.05, lions.z - lions.hd * 0.76, [1.3, 0.75, 0.6], 7)
    .ball(0.3, 0xc4ad88, lions.x - n * 0.75, 0.05, lions.z - lions.hd * 0.8, [1.2, 0.8, 0.7], 6)
    .ball(0.5, 0xffffff, polar.x - n * 0.65, 0.05, polar.z - polar.hd * 0.74, [1.1, 1.3, 0.7], 6)
    .ball(0.42, 0xdff3fd, polar.x + n * 0.1, 0.05, polar.z - polar.hd * 0.8, [1.2, 1.7, 0.6], 6)
    .ball(0.36, 0xffffff, polar.x + n * 0.8, 0.05, polar.z - polar.hd * 0.76, [1.1, 1.1, 0.7], 6);
  floors
    .disc(0.62, 0xb58a5c, rhino.x + n * 0.75, 0.042, rhino.z + rhino.hd * 0.52, [1.1, 1, 0.75], 14)
    .disc(0.2, 0x57c163, hippos.x - n * 1.15, 0.058, hippos.z - 0.85, undefined, 9)
    .disc(0.16, 0x57c163, hippos.x - n * 0.75, 0.058, hippos.z - 1.1, undefined, 9)
    .dot(0.07, 0xff9ec0, hippos.x - n * 1.15, 0.1, hippos.z - 0.85);
  low.ball(0.3, 0x9aa6b2, seaLion.x - n * 0.8, 0.05, seaLion.z - 1.2, [1.2, 0.8, 0.9], 6);
}

/** Mud for the boars, an ant hill, snow, melons and the bank of a stream. */
function western(plan: ZooPlan, floors: Sculpt, low: Sculpt): void {
  const { boars, anteater, muskOx, walrus, reindeer, capybaras, otter, porcupine } = plan.rooms;
  floors
    .disc(0.7, 0x9c7449, boars.x - 0.5, 0.042, boars.z + 0.5, [1.35, 1, 1], 14)
    .disc(0.4, 0x9c7449, boars.x + 0.9, 0.043, boars.z + 0.1, [1.2, 1, 0.8], 12)
    .disc(0.7, 0xffffff, muskOx.x - 0.5, 0.042, muskOx.z + 0.6, [1.2, 1, 0.8], 12)
    .disc(0.5, 0xd9ecf6, reindeer.x + 0.6, 0.042, reindeer.z + 0.7, [1.3, 1, 0.7], 12);
  low
    .cone(0.3, 0.55, 0xb0703f, anteater.x + 1.1, 0.26, anteater.z - 0.95, undefined, 7)
    .cone(0.2, 0.36, 0xc4824c, anteater.x + 0.82, 0.17, anteater.z - 0.8, undefined, 7)
    .ball(0.55, 0xffffff, walrus.x - 1.0, 0.05, walrus.z - 1.55, [1.1, 1.3, 0.6], 6)
    .ball(0.45, 0xdff3fd, walrus.x - 0.1, 0.05, walrus.z - 1.65, [1.2, 1.6, 0.5], 6)
    .ball(0.42, 0xffffff, walrus.x + 0.95, 0.05, walrus.z - 1.55, [1.2, 1.1, 0.7], 6)
    .ball(0.24, 0x9aa6b2, otter.x + 1.15, 0.04, otter.z - 1.35, [1.2, 0.9, 1], 6)
    .ball(0.16, 0xb4bec8, otter.x + 0.8, 0.04, otter.z - 1.5, undefined, 6)
    .bar(
      [porcupine.x - 0.7, 0.1, porcupine.z + 1.3],
      [porcupine.x + 0.1, 0.1, porcupine.z + 1.4],
      0.09,
      0x9c683d,
      6,
    );
  for (let i = 0; i < 9; i++)
    low.dot(
      0.025,
      0x3a2b24,
      anteater.x + 0.5 + ((i * 5) % 7) * 0.1,
      0.05,
      anteater.z - 0.6 + i * 0.09,
    );
  // Oranges bob on the bath.
  const { x, z } = capybaras.pool!;
  for (const [dx, dz] of [
    [-0.75, -0.7],
    [0.55, -0.95],
    [0.95, 0.35],
    [-0.5, 1.0],
    [0.45, 1.05],
  ] as const)
    low.ball(0.09, 0xff9a26, x + dx, 0.09, z + dz, undefined, 6);
}

function grounds(zoo: Zoo): void {
  const { plan, root, world } = zoo;
  const { stage } = world;
  const { width: w, depth: d, near: n } = plan;
  const floors = sculpt();
  const X = w / 2;
  const Z = d / 2;
  flat(
    floors,
    [
      [-X, -Z],
      [X, -Z],
      [X, Z],
      [-X, Z],
    ],
    LAWN,
    0.012,
  );
  const east = plan.half === 'east';
  strip(floors, plan.promenade, 1.12, EDGE, 0.018, plan.closed);
  if (east) strip(floors, plan.entrance, 1.5, EDGE, 0.02, false);
  strip(floors, plan.promenade, 0.98, PATH, 0.026, plan.closed);
  if (east) strip(floors, plan.entrance, 1.36, PATH, 0.028, false);

  const borders = sculpt();
  const plants = sculpt();
  /** Too low for a shadow that anyone would miss. */
  const low = sculpt();
  for (const room of Object.values(plan.rooms)) {
    flat(floors, room.outline, room.floor, 0.034);
    border(borders, room);
    if (room.pool) {
      const { x, z, rx, rz, ice } = room.pool;
      floors
        .disc(1, ice ? 0xffffff : PALETTE.sand, x, 0.04, z, [rx + 0.13, 1, rz + 0.13], 22)
        .disc(1, ice ? 0x4fc0ee : 0x4fb9eb, x, 0.046, z, [rx, 1, rz], 22)
        .disc(1, 0x74d6f8, x, 0.052, z, [rx * 0.78, 1, rz * 0.76], 18);
    }
    for (const [kind, sx, sz, size] of PLANTS[room.id] ?? [])
      trees[kind](
        kind === 'bush' ? low : plants,
        room.x + n * sx * room.hw,
        room.z + sz * room.hd,
        size,
      );
  }

  if (east) eastern(plan, floors, low);
  else western(plan, floors, low);
  if (!plan.closed) {
    // Shrubs where the way around used to be, between the two bridges.
    const side = (east ? -1 : 1) * n;
    for (let i = 0; i < (east ? 5 : 0); i++)
      trees[i % 2 ? 'round' : 'bush'](
        i % 2 ? plants : low,
        side * (X - 0.72),
        -1.5 + i * 0.75,
        0.8,
      );
  }

  // A hedge around everything, with the gate left open; lower on the side of the camera.
  const hedge = (ax: number, az: number, bx: number, bz: number) => {
    const length = Math.hypot(bx - ax, bz - az);
    borders.box(length, 0.34, 0.22, 0x48a24f, (ax + bx) / 2, 0.17, (az + bz) / 2, [
      0,
      Math.atan2(-(bz - az), bx - ax),
      0,
    ]);
    borders.box(length + 0.02, 0.08, 0.26, 0x5cbb5b, (ax + bx) / 2, 0.36, (az + bz) / 2, [
      0,
      Math.atan2(-(bz - az), bx - ax),
      0,
    ]);
  };
  const e = 0.14;
  hedge(-X + e, -Z + e, X - e, -Z + e);
  hedge(-X + e, -Z + e, -X + e, Z - e);
  hedge(X - e, -Z + e, X - e, Z - e);
  if (east) {
    hedge(-X + e, Z - e, -1.35, Z - e);
    hedge(1.35, Z - e, X - e, Z - e);
  } else hedge(-X + e, Z - e, X - e, Z - e);

  // Flower beds in front, and benches between them.
  const petals = [0xff6f91, 0xffd23f, 0xffffff, 0xb388ff, 0xff9248];
  for (let i = 0; i < 18; i++) {
    const side = i % 2 ? 1 : -1;
    const x = side * (2.0 + ((i >> 1) / 9) * (X - 2.6));
    const z = Z - 0.42 - ((i * 7) % 3) * 0.09;
    low.dot(0.075, petals[(i * 3) % 5]!, x, 0.2, z, [1, 0.6, 1]);
  }
  stage.part(floors, { parent: root }).fix();
  stage.part(borders, { parent: root }).fix();
  stage.part(plants, { parent: root, shadow: true }).fix();
  stage.part(low, { parent: root }).fix();
}

/** Two giraffes hold up an arch with a lion, an elephant and a parrot on it. */
function gate(zoo: Zoo): void {
  const { plan, root, world } = zoo;
  const { stage } = world;
  const z = plan.depth / 2 - 0.2;
  const [x] = plan.place(0, 8.3);
  const fur = 0xffc93c;
  const spot = 0xb8692e;
  const HIGH = 1.85;
  const posts = sculpt();
  for (const side of [-1, 1]) {
    const px = side * 1.12;
    posts
      .box(0.42, 0.32, 0.42, PALETTE.red, px, 0.16, 0)
      .box(0.48, 0.07, 0.48, PALETTE.yellow, px, 0.35, 0)
      .tube(0.12, 0.17, HIGH - 0.3, fur, px, HIGH / 2 + 0.15, 0, undefined, 8, true)
      // The head looks inwards.
      .ball(0.2, fur, px - side * 0.03, HIGH + 0.12, 0, [1.1, 0.95, 0.9], 8)
      .ball(0.14, 0xffe5a3, px - side * 0.24, HIGH + 0.05, 0, [1.1, 0.75, 0.9], 7);
    for (const k of [-1, 1])
      posts
        .bar(
          [px + side * 0.05, HIGH + 0.25, k * 0.07],
          [px + side * 0.07, HIGH + 0.47, k * 0.09],
          0.028,
          fur,
          4,
        )
        .dot(0.055, 0x6b3d1e, px + side * 0.07, HIGH + 0.49, k * 0.09)
        .dot(0.05, 0x2b2430, px - side * 0.12, HIGH + 0.19, k * 0.15, [0.8, 1.2, 0.8])
        .ball(0.08, fur, px + side * 0.08, HIGH + 0.2, k * 0.2, [0.5, 0.6, 1.3], 5);
    for (let i = 0; i < 5; i++) {
      const a = i * 2.2 + 0.7;
      posts.dot(
        0.1,
        spot,
        px + Math.sin(a) * (0.155 - i * 0.009),
        0.56 + i * 0.25,
        Math.cos(a) * (0.155 - i * 0.009),
        [0.6, 1.1, 0.6],
      );
    }
  }
  stage.part(posts, { parent: root, shadow: true }).at(x, 0, z).fix();

  // The arch bounces when it is tapped.
  const arch = stage
    .part(
      sculpt()
        .add(new THREE.TorusGeometry(1.0, 0.09, 6, 16, Math.PI), PALETTE.green, 0, 0, 0)
        .add(new THREE.TorusGeometry(0.84, 0.05, 5, 16, Math.PI), PALETTE.yellow, 0, 0, 0),
      { parent: root, shadow: true },
    )
    .at(x, 1.22, z);
  const lion = sculpt().attach(kinds.mane(), 0, 0, 0).attach(kinds.cat('lion').head, 0, 0, 0);
  const elephant = sculpt().attach(kinds.elephant(true).head, 0, 0, 0);
  for (let i = 0; i < 3; i++)
    elephant.tube(
      0.1 - i * 0.02,
      0.08 - i * 0.02,
      0.17,
      0xb3c3da,
      0,
      -0.1 - i * 0.13,
      0.46 + i * i * 0.03,
      [-0.15 - i * 0.2, 0, 0],
      6,
      true,
    );
  const faces = [
    stage.part(lion, { parent: arch }).at(0, 1.22, 0.02),
    stage.part(elephant, { parent: arch }).at(-0.82, 0.78, 0.05).scale(0.62),
    stage.part(kinds.parrot(0xf2413f, 0x3d8bfd), { parent: arch }).at(0.72, 0.78, 0),
  ];
  const hop = new Hop(1.7);
  const fun = new Fun(1.2);
  let turn = 0;
  zoo.tappable('gate', arch, 0.8, 1.0, () => {
    leap(hop);
    fun.start();
    const calls = ['gate', 'roar', 'trumpet', 'squawk'] as const;
    playZoo(calls[turn++ % 4]!, 'gate', 2);
  });
  zoo.updates.push((dt, time) => {
    hop.update(dt);
    fun.update(dt);
    arch.sy = hop.stretch;
    arch.y = 1.22 + hop.y * 0.5;
    for (let i = 0; i < 3; i++) {
      const face = faces[i]!;
      face.rz = Math.sin(time * 1.6 + i) * 0.07 + Math.sin(time * 19 + i) * 0.3 * fun.level;
      face.ry = 0.35;
    }
  });
}

export function createGrounds(zoo: Zoo): void {
  grounds(zoo);
  if (zoo.plan.half === 'east') gate(zoo);
}
