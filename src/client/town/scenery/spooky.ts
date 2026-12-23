import * as THREE from 'three';
import type { FlatPoint } from '../layoutTypes.ts';
import { HEIGHT, isRiver, PLAN } from '../plan.ts';
import type { Random } from '../random.ts';
import { inSpookyBlock, isSpookyPaved, outline, SHAPES, SPOOKY } from '../spooky.ts';
import type { Builder } from './builder.ts';
import { addBuilding } from './buildings.ts';
import { COLORS, pick } from './colors.ts';
import { covers } from './ground.ts';
import { addFence, addTree } from './plants.ts';

/** The Halloween neighborhood: the same kind of streets and houses, but nobody mows the lawn. */
export const GRIM = {
  earth: 0x6f8152,
  lawn: 0x788a56,
  patches: [0x65764c, 0x7d8d5c, 0x6d6f50] as readonly number[],
  road: 0x666378,
  marking: 0xd9c892,
  sidewalk: 0xb9afb8,
  soil: 0x6a5546,
  bark: 0x54434a,
  iron: 0x35314a,
  stones: [0xa9abb8, 0x969aa8, 0xb8b4bb] as readonly number[],
  carved: 0x5f6170,
  walls: 0x7b6b98,
  slates: 0x3d3558,
  trim: 0x574a75,
  candle: 0xffd257,
  pumpkin: 0xff8a26,
  stalk: 0x5c8a3c,
  bone: 0xf4eedd,
} as const;

const { country: OUT, block: IN } = HEIGHT;
const floor = (x: number, z: number) => (inSpookyBlock(x, z) ? IN : OUT);
const { bounds, platform, stationHouse, mansion, crypt } = SPOOKY;

/** Lanterns along the outside of the ring, and where else something shines in the dark. */
const LANTERNS: readonly FlatPoint[] = [
  ...[-28, -20.5, -14.2, -10.3, -5.5].map((x) => ({ x, z: 35.2 })),
  ...[-29, -17.5, -8].map((x) => ({ x, z: 52.85 })),
  ...[42.2, 45.8].map((z) => ({ x: -32.35, z })),
  ...[38.5, 43.7, 49.4].map((z) => ({ x: -2.6, z })),
  { x: platform.x - 4.3, z: platform.z - 0.35 },
  { x: platform.x + 4.3, z: platform.z - 0.35 },
];
export interface Glow {
  x: number;
  y: number;
  z: number;
  r: number;
}
export const GLOWS: readonly Glow[] = [
  ...LANTERNS.map(({ x, z }) => ({ x, y: 1.35, z, r: 1.5 })),
  { x: mansion.x, y: 1.1, z: mansion.z + 1.2, r: 2.2 },
  { x: mansion.x - 1.5, y: 3.3, z: mansion.z + 0.4, r: 1.7 },
  { x: crypt.x, y: 0.6, z: crypt.z + 0.7, r: 1.1 },
  { x: stationHouse.x, y: 1, z: stationHouse.z + 0.6, r: 1.8 },
];

/** Dug earth, streets, sidewalks and lawns; all flat. */
export function addSpookyGround(b: Builder, random: Random): void {
  b.world(0, 0);
  // A ragged dark stain in the green countryside.
  const middle = { x: (bounds.minX + bounds.maxX) / 2, z: (bounds.minZ + bounds.maxZ) / 2 };
  const half = { x: (bounds.maxX - bounds.minX) / 2, z: (bounds.maxZ - bounds.minZ) / 2 };
  const stain = Array.from({ length: 72 }, (_, i) => {
    const a = (i / 72) * Math.PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const square = (v: number) => Math.sign(v) * Math.abs(v) ** 0.45;
    const wild = 1 + 0.025 * Math.sin(a * 9) + 0.02 * Math.sin(a * 14 + 1);
    return { x: middle.x + square(c) * half.x * wild, z: middle.z + square(s) * half.z * wild };
  });
  b.polygon(stain, GRIM.earth, OUT - 0.008);
  let layer = 0;
  for (let i = 0; i < 46; i++) {
    const [x, z] = [
      bounds.minX + random() * (half.x * 2),
      bounds.minZ + 1 + random() * (half.z * 2),
    ];
    const r = 1 + random() * 2.2;
    const spots = Array.from({ length: 16 }, (_, k) => {
      const a = (k / 16) * Math.PI * 2;
      return { x: x + Math.cos(a) * r * 1.5, z: z + Math.sin(a) * r * 0.8 };
    });
    if (spots.some((p) => p.x < bounds.minX + 1 || p.x > bounds.maxX - 1)) continue;
    if (spots.some((p) => p.z < bounds.minZ + 1 || p.z > bounds.maxZ - 1)) continue;
    b.polygon(spots, pick(GRIM.patches, random), OUT - 0.007 + layer++ * 0.0001);
  }

  const kerbed = (kerb: FlatPoint[], garden: FlatPoint[], sunk: boolean) => {
    b.ribbon(kerb, HEIGHT.sidewalk, garden, HEIGHT.sidewalk, GRIM.sidewalk, true);
    b.ribbon(kerb, -0.02, kerb, HEIGHT.sidewalk, GRIM.sidewalk, true);
    if (sunk) b.ribbon(garden, HEIGHT.sidewalk, garden, OUT, GRIM.sidewalk, true);
  };
  const { road, gardens } = SHAPES;
  // Both edges need as many points, so the wider one is made from the narrower one.
  const pair = (from: FlatPoint[], out: number): FlatPoint[] =>
    from.map((p, i) => {
      const [a, c] = [from.at(i - 1)!, from[(i + 1) % from.length]!];
      const u = Math.hypot(p.x - a.x, p.z - a.z);
      const v = Math.hypot(c.x - p.x, c.z - p.z);
      const [tx, tz] = [(p.x - a.x) / u + (c.x - p.x) / v, (p.z - a.z) / u + (c.z - p.z) / v];
      const d = Math.hypot(tx, tz);
      return { x: p.x - (tz / d) * out, z: p.z + (tx / d) * out };
    });
  const kerb = outline(road);
  b.polygon(kerb, GRIM.road, 0);
  kerbed(kerb, pair(kerb, -PLAN.sidewalk), true);
  for (const shape of gardens) {
    const garden = outline(shape);
    kerbed(pair(garden, -PLAN.sidewalk), garden, false);
    b.polygon(garden, GRIM.lawn, IN, 0.17);
  }
  for (const { start, heading, pieces } of SPOOKY.streets) {
    let [x, z] = [start.x, start.z];
    let a = Math.atan2(heading.z, heading.x);
    for (const piece of pieces) {
      if ('line' in piece) {
        const n = Math.floor(piece.line / 1.3);
        for (let i = 0; i < n; i++) {
          const d = ((i + 0.5) / n) * piece.line;
          b.box(0.6, 0.004, 0.1, GRIM.marking, x + Math.cos(a) * d, 0.008, z + Math.sin(a) * d, -a);
        }
        x += Math.cos(a) * piece.line;
        z += Math.sin(a) * piece.line;
      } else {
        const side = Math.sign(piece.turn);
        const c = {
          x: x - Math.sin(a) * piece.radius * side,
          z: z + Math.cos(a) * piece.radius * side,
        };
        a += piece.turn;
        x = c.x + Math.sin(a) * piece.radius * side;
        z = c.z - Math.cos(a) * piece.radius * side;
      }
    }
  }
}

/** Bare, crooked, and with arms that reach out. */
function addDeadTree(b: Builder, random: Random, x: number, z: number, size: number): void {
  b.place(x, floor(x, z), z, random() * 6, size);
  const lean = 0.16;
  b.cone(0.26, 0.14, 0.32, GRIM.bark, 0, 0, 0, 6);
  b.bar([0, 0.2, 0], [lean, 1.15, 0.05], 0.18, GRIM.bark);
  b.bar([lean, 1.1, 0.05], [-0.05, 1.75, -0.05], 0.12, GRIM.bark);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + random() * 0.7;
    const from = 0.75 + i * 0.2;
    const reach = 0.6 - i * 0.05;
    const elbow = [
      0.1 + Math.cos(a) * reach * 0.6,
      from + 0.22,
      Math.sin(a) * reach * 0.6,
    ] as const;
    b.bar([0.1, from, 0], elbow, 0.08, GRIM.bark);
    b.bar(elbow, [0.1 + Math.cos(a) * reach, from + 0.6, Math.sin(a) * reach], 0.05, GRIM.bark);
    b.bar(
      elbow,
      [0.1 + Math.cos(a + 0.6) * reach * 1.15, from + 0.32, Math.sin(a + 0.6) * reach * 1.15],
      0.04,
      GRIM.bark,
    );
  }
}

function addPumpkin(b: Builder, x: number, y: number, z: number, r: number, turn = 0): void {
  b.place(x, y, z, turn);
  b.ball(r, GRIM.pumpkin, 0, r * 0.72, 0, 1, [1.1, 0.82, 1.1]);
  b.box(r * 0.22, r * 0.4, r * 0.22, GRIM.stalk, 0, r * 1.45, 0, 0.4);
}

function addGrave(b: Builder, at: FlatPoint & { y: number }, i: number): void {
  const color = GRIM.stones[i % GRIM.stones.length]!;
  b.place(at.x, at.y, at.z, ((i * 37) % 7) * 0.05 - 0.15);
  b.box(0.42, 0.05, 0.72, GRIM.soil, 0, 0, 0.42);
  b.box(0.5, 0.07, 0.2, GRIM.carved, 0, 0, 0);
  if (i % 4 === 3) {
    b.box(0.13, 0.72, 0.1, color, 0, 0.05, 0);
    b.box(0.44, 0.13, 0.1, color, 0, 0.45, 0);
    return;
  }
  const h = 0.36 + (i % 3) * 0.07;
  b.box(0.42, h, 0.13, color, 0, 0.05, 0);
  b.shape(
    new THREE.CylinderGeometry(0.21, 0.21, 0.13, 10).rotateX(Math.PI / 2),
    color,
    0,
    h + 0.05,
    0,
  );
  // A little cross, or lines that nobody can read any more.
  if (i % 2) {
    b.box(0.05, 0.22, 0.02, GRIM.carved, 0, h - 0.08, 0.065);
    b.box(0.15, 0.05, 0.02, GRIM.carved, 0, h + 0.03, 0.065);
  } else
    for (const [k, w] of [0.22, 0.26, 0.16].entries())
      b.box(w, 0.03, 0.02, GRIM.carved, 0, h - k * 0.09, 0.065);
}

/** Wrought iron with spikes; `gate` is a gap in the middle of the front. */
function addIronFence(b: Builder, x0: number, z0: number, x1: number, z1: number, y: number): void {
  const length = Math.hypot(x1 - x0, z1 - z0);
  b.place((x0 + x1) / 2, y, (z0 + z1) / 2, Math.atan2(z0 - z1, x1 - x0));
  const n = Math.max(1, Math.round(length / 0.34));
  for (let i = 0; i <= n; i++) {
    const x = (i / n - 0.5) * length;
    const post = i % 4 === 0 || i === n;
    b.box(post ? 0.08 : 0.035, post ? 0.56 : 0.44, post ? 0.08 : 0.035, GRIM.iron, x, 0, 0);
    if (post) b.gem(0.07, GRIM.iron, x, 0.57, 0);
  }
  for (const up of [0.1, 0.36]) b.box(length, 0.04, 0.04, GRIM.iron, 0, up, 0);
}

function addGraveyards(b: Builder): void {
  SPOOKY.graveyards.forEach(({ x, z, width, depth, y }, i) => {
    const [w, e] = [x - width / 2, x + width / 2];
    const [n, s] = [z - depth / 2, z + depth / 2];
    const gate = 0.55;
    if (i === 0) addIronFence(b, w, n, e, n, y);
    addIronFence(b, w, n, w, s, y);
    addIronFence(b, e, n, e, s, y);
    addIronFence(b, w, s, x - gate, s, y);
    addIronFence(b, x + gate, s, e, s, y);
    // An arch over the gate.
    b.place(x, y, s);
    for (const side of [-1, 1]) {
      b.box(0.2, 0.95, 0.2, GRIM.stones[1]!, side * gate, 0, 0);
      b.box(0.28, 0.08, 0.28, GRIM.stones[0]!, side * gate, 0.95, 0);
    }
    b.bar([-gate, 1.03, 0], [0, 1.4, 0], 0.06, GRIM.iron);
    b.bar([gate, 1.03, 0], [0, 1.4, 0], 0.06, GRIM.iron);
    b.gem(0.12, GRIM.iron, 0, 1.4, 0);
  });
  SPOOKY.graves.forEach((grave, i) => addGrave(b, grave, i));

  // The crypt, with a candle burning behind the door.
  b.place(crypt.x, crypt.y, crypt.z);
  const stone = GRIM.stones[1]!;
  b.box(1.3, 0.1, 1.1, GRIM.carved, 0, 0, 0);
  b.box(1.1, 0.95, 0.85, stone, 0, 0.1, 0);
  b.gable(1.3, 0.42, 1.05, GRIM.stones[2]!, 0, 1.05, 0);
  b.box(0.44, 0.7, 0.06, GRIM.candle, 0, 0.1, 0.42);
  for (const x of [-0.15, 0, 0.15]) b.box(0.035, 0.7, 0.05, GRIM.iron, x, 0.1, 0.46);
  for (const x of [-0.42, 0.42]) b.cone(0.09, 0.08, 0.9, GRIM.stones[2]!, x, 0.1, 0.5, 8);
}

/** Tall, crooked and full of candles. */
function addMansion(b: Builder): void {
  const { x, y, z, width: w, depth: d, height: h } = mansion;
  b.place(x, y, z);
  const { walls, slates, trim, candle } = GRIM;
  b.box(w, h, d, walls, 0, 0, 0);
  b.box(w + 0.1, 0.12, d + 0.1, trim, 0, 0, 0);
  b.box(w + 0.12, 0.1, d + 0.12, trim, 0, h * 0.52, 0);
  b.gable(w + 0.3, 1.35, d + 0.36, slates, 0, h, 0);
  // The tower, with a hat like a witch.
  const [tx, tz] = [-w / 2 + 0.1, d / 2 - 0.45];
  b.box(1.15, 3.7, 1.15, walls, tx, 0, tz);
  b.box(1.3, 0.12, 1.3, trim, tx, 2.75, tz);
  b.box(1.36, 0.12, 1.36, trim, tx, 3.7, tz);
  b.cone(1.02, 0.42, 0.75, slates, tx, 3.8, tz, 4, Math.PI / 4);
  b.cone(0.44, 0, 1.35, slates, tx, 4.5, tz, 4, Math.PI / 4);
  b.ball(0.09, candle, tx, 5.88, tz, 0);
  const glass = (gx: number, up: number, gz: number, wide = 0.38, high = 0.58) => {
    b.box(wide + 0.14, high + 0.14, 0.05, trim, gx, up - 0.07, gz);
    b.box(wide, high, 0.09, candle, gx, up, gz);
    b.box(0.04, high, 0.11, trim, gx, up, gz);
    b.box(wide, 0.04, 0.11, trim, gx, up + high * 0.5, gz);
  };
  const front = d / 2;
  glass(tx, 1.55, tz + 0.58);
  glass(tx, 2.98, tz + 0.58, 0.42, 0.5);
  glass(0.1, 1.42, front);
  glass(1.05, 1.42, front);
  glass(1.05, 0.38, front);
  // Glass on the side, one of them boarded up.
  for (const gz of [-0.5, 0.45]) {
    b.box(0.05, 0.72, 0.52, trim, w / 2, 1.35, gz);
    b.box(0.09, 0.58, 0.38, candle, w / 2, 1.42, gz);
    b.box(0.05, 0.72, 0.52, trim, w / 2, 0.31, gz);
    b.box(0.09, 0.58, 0.38, gz > 0 ? candle : slates, w / 2, 0.38, gz);
  }
  b.bar([w / 2 + 0.06, 0.4, -0.75], [w / 2 + 0.06, 0.95, -0.25], 0.09, COLORS.wood);
  b.bar([w / 2 + 0.06, 0.95, -0.75], [w / 2 + 0.06, 0.4, -0.25], 0.09, COLORS.wood);
  // The door is a mouth, with the steps for a tongue.
  b.box(0.72, 1.02, 0.08, trim, 0.1, 0, front);
  b.box(0.56, 0.9, 0.12, 0x2a2438, 0.1, 0, front);
  for (const s of [-1, 0, 1])
    b.cone(0, 0.09, 0.16, GRIM.bone, 0.1 + s * 0.18, 0.74, front + 0.05, 4);
  b.box(0.8, 0.12, 0.3, 0xa8505a, 0.1, 0, front + 0.18);
  b.box(0.6, 0.06, 0.42, 0xa8505a, 0.1, 0, front + 0.5);
  // A dormer, and a chimney that is about to fall over.
  b.box(0.6, 0.6, 0.7, walls, 0.75, h + 0.12, front - 0.35);
  b.gable(0.74, 0.4, 0.8, slates, 0.75, h + 0.72, front - 0.35);
  b.box(0.3, 0.34, 0.06, candle, 0.75, h + 0.28, front + 0.01);
  b.bar([1.15, h + 0.5, -0.4], [1.3, h + 1.7, -0.45], 0.32, 0x8a5a62);
  b.box(0.46, 0.1, 0.46, trim, 1.31, h + 1.66, -0.45);
}

function addSpookyStation(b: Builder): void {
  const { x, z, width: w, depth: d, height: h } = stationHouse;
  const { walls, slates, trim, candle } = GRIM;
  b.place(x, OUT, z);
  b.box(w, h, d, walls, 0, 0, 0);
  b.gable(w + 0.3, 0.75, d + 0.3, slates, 0, h, 0);
  for (const s of [-1, 1]) {
    b.box(0.5, 0.56, 0.05, trim, s * 1.2, 0.34, d / 2);
    b.box(0.36, 0.42, 0.09, candle, s * 1.2, 0.41, d / 2);
  }
  b.box(0.56, 0.86, 0.08, 0x2a2438, 0, 0, d / 2);
  // A pumpkin looks down from the gable where other stations have a clock.
  b.box(0.95, 0.8, 0.5, walls, 0, h, d / 2 - 0.22);
  b.gable(1.12, 0.5, 0.66, slates, 0, h + 0.8, d / 2 - 0.22);
  b.ball(0.3, GRIM.pumpkin, 0, h + 0.4, d / 2 + 0.06, 1, [1.05, 0.9, 0.4]);
  for (const s of [-1, 1]) b.box(0.09, 0.1, 0.04, candle, s * 0.12, h + 0.43, d / 2 + 0.17, 0);
  b.box(0.26, 0.06, 0.04, candle, 0, h + 0.27, d / 2 + 0.16);

  b.place(platform.x, OUT, platform.z);
  const up = platform.y - OUT;
  b.box(platform.width, up, platform.depth, GRIM.stones[1]!, 0, 0, 0);
  for (const s of [-1, 1])
    b.box(platform.width, 0.012, 0.1, GRIM.pumpkin, 0, up, s * (platform.depth / 2 - 0.12));
  for (const s of [-1, 1]) {
    // Benches made of bones.
    b.box(0.9, 0.06, 0.26, GRIM.bone, s * 2.9, up + 0.22, -0.1);
    for (const k of [-0.36, 0.36]) b.box(0.08, 0.22, 0.2, GRIM.bone, s * 2.9 + k, up, -0.1);
  }
}

function addLantern(b: Builder, { x, z }: FlatPoint): void {
  const y = covers(platform, x, z) ? platform.y : floor(x, z);
  b.place(x, y, z);
  b.cone(0.09, 0.06, 0.14, GRIM.iron, 0, 0, 0, 6);
  b.cone(0.035, 0.03, 1.4, GRIM.iron, 0, 0, 0, 5);
  b.bar([0, 1.36, 0], [0, 1.52, 0.24], 0.045, GRIM.iron);
  b.box(0.2, 0.26, 0.2, GRIM.candle, 0, 1.14, 0.26);
  b.cone(0.19, 0.03, 0.14, GRIM.iron, 0, 1.4, 0.26, 4, Math.PI / 4);
}

/** Where nothing of the neighborhood stands yet. */
class Ground {
  private readonly taken: { x: number; z: number; r: number }[] = [];
  claim(x: number, z: number, r: number): boolean {
    const { line, houses, graveyards, pumpkins } = SPOOKY;
    const free =
      !isSpookyPaved(x, z, r) &&
      !isRiver(x, z, r + 0.3) &&
      z - r > 27.4 &&
      !line.points.some((p) => Math.hypot(p.x - x, p.z - z) < r + 1) &&
      ![...houses, ...graveyards, ...pumpkins, platform, stationHouse2, mansion2].some((s) =>
        covers(s, x, z, r + 0.2),
      ) &&
      !this.taken.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + r);
    if (free) this.taken.push({ x, z, r });
    return free;
  }
}
const stationHouse2 = { ...stationHouse, turn: 0 };
/** With its tower and its steps. */
const mansion2 = { ...mansion, z: mansion.z + 0.4, width: 4.4, depth: 3.6, turn: 0 };

export function addSpooky(b: Builder, random: Random): void {
  for (const house of SPOOKY.houses) addBuilding(b, house);
  addMansion(b);
  addSpookyStation(b);
  addGraveyards(b);
  for (const lantern of LANTERNS) addLantern(b, lantern);

  // Pumpkins in rows on the soil.
  SPOOKY.pumpkins.forEach(({ x, y, z, width, depth }, k) => {
    b.place(x, y, z);
    b.box(width, 0.05, depth, GRIM.soil, 0, 0, 0);
    const n = Math.round(width / 0.85);
    for (let i = 0; i < n; i++)
      for (const row of [-1, 1]) {
        // Some room for the ones that are alive.
        if ((i + (row > 0 ? 2 : 0) + k) % 4 === 0) continue;
        const px = x + ((i + 0.5) / n - 0.5) * width + (random() - 0.5) * 0.15;
        addPumpkin(b, px, y + 0.04, z + row * depth * 0.24, 0.2 + random() * 0.12, random() * 3);
      }
  });

  const ground = new Ground();
  for (const { x, z } of LANTERNS) ground.claim(x, z, 0.3);
  // Dead trees: big ones with a place of their own, then wherever there is room.
  for (const [x, z, size] of [
    [-20.6, 40.4, 0.8],
    [-27.4, 40.4, 0.75],
    [-15, 47.9, 0.8],
    [-7.8, 44.6, 0.95],
    [-15, 40.3, 0.7],
    [-31, 54.4, 1.2],
    [-17.6, 54.3, 1.1],
    [-8, 54.4, 1.2],
    [-34.6, 36.6, 1.1],
    [-34, 51.2, 1.15],
    [-1.4, 36.6, 1.1],
    [-1, 43.8, 1.15],
    [-1.2, 50.4, 1.2],
    [-17.4, 34, 1],
    [-4.4, 33.6, 1],
    [-30.4, 33.8, 1],
  ] as const)
    if (ground.claim(x, z, 0.35)) addDeadTree(b, random, x, z, size);
  addFence(b, -2.4, 42.1, 0, 42.1, OUT, 0x8f8593);
  addFence(b, -2.4, 48.3, 0, 48.3, OUT, 0x8f8593);
  for (let i = 0; i < 1500; i++) {
    const x = bounds.minX - 6 + random() * (bounds.maxX - bounds.minX + 8);
    const z = bounds.minZ + random() * (bounds.maxZ - bounds.minZ + 9);
    const kind = random();
    const far = Math.max(bounds.minX - x, x - bounds.maxX, z - bounds.maxZ);
    if (kind < 0.2) {
      const size = 0.65 + random() * 0.65;
      // Living trees take over again further away.
      if (!ground.claim(x, z, 0.55 * size)) continue;
      if (far > 1 && random() < 0.7) addTree(b, random, x, OUT, z, size + 0.3);
      else addDeadTree(b, random, x, z, size);
    } else if (kind < 0.45) {
      if (!ground.claim(x, z, 0.16)) continue;
      // Tufts of dry grass.
      b.place(x, floor(x, z), z, random() * 6);
      for (const k of [-1, 0, 1]) b.cone(0.045, 0, 0.26, 0x9a9a5c, k * 0.07, 0, (k % 2) * 0.05, 3);
    } else if (kind < 0.53) {
      const r = 0.14 + random() * 0.12;
      if (far > 0 || !ground.claim(x, z, r)) continue;
      b.place(x, floor(x, z), z, random() * 6);
      b.ball(r, pick(GRIM.stones, random), 0, r * 0.4, 0, 0, [1.2, 0.8, 1]);
    } else if (kind < 0.57 && far < 0 && ground.claim(x, z, 0.25))
      addPumpkin(b, x, floor(x, z), z, 0.16 + random() * 0.1, random() * 3);
  }
  // The woods beyond, so that the world does not end here.
  for (let i = 0; i < 420; i++) {
    const x = -70 + random() * 90;
    const z = 40 + random() * 62;
    const inFront = z > bounds.maxZ + 8;
    if (!inFront && x > bounds.minX - 7) continue;
    if (Math.sin(x * 0.3) + Math.sin(z * 0.35) < 0 || !ground.claim(x, z, 0.8)) continue;
    addTree(b, random, x, OUT, z, 0.9 + random() * 0.7);
  }
}
