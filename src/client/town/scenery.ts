import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PLAN, type Network } from './network.ts';
import { createRandom, type Random } from './random.ts';

/**
 * Everything that stands still, merged into one mesh with vertex colors, plus the windmill's
 * sails. The road surface is at y = 0, sidewalks and grass blocks are slightly raised.
 */
export interface Scenery {
  object: THREE.Object3D;
  update(dt: number): void;
  dispose(): void;
}

const GRASS = 0x8fd45f;
export const GROUND_COLOR = GRASS;
const COLORS = {
  grassLight: 0x9fde6e,
  grassDark: 0x83c955,
  road: 0x6d7687,
  marking: 0xffffff,
  sidewalk: 0xf3e6cf,
  trunk: 0x9a6a43,
  pine: 0x3fa368,
  water: 0x5cc8f2,
  sand: 0xf7dfa0,
  glass: 0xaee6ff,
  frame: 0xffffff,
} as const;
const LEAVES = [0x55b84d, 0x6cc644, 0x3fae5c, 0x8ccf3f] as const;
const FLOWERS = [0xff6f91, 0xffd23f, 0xffffff, 0xb388ff, 0xff9248] as const;
const WALLS = [0xfff1d6, 0xffd6a5, 0xbde4ff, 0xffc2d1, 0xd9f2b4, 0xfff3a8] as const;
const ROOFS = [0xf2545b, 0x3d8bfd, 0xff9f1c, 0x9b5de5, 0x1fb6a6] as const;

const KERB = 0.07;

function pick<T>(items: readonly T[], random: Random): T {
  return items[Math.floor(random() * items.length)]!;
}

/** Collects colored shapes for merging. */
class Builder {
  private readonly parts: THREE.BufferGeometry[] = [];

  add(source: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0): void {
    const geometry = source.index ? source.toNonIndexed() : source;
    if (geometry !== source) source.dispose();
    geometry.deleteAttribute('uv');
    geometry.translate(x, y, z);
    const count = geometry.getAttribute('position').count;
    const c = new THREE.Color(color);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) c.toArray(colors, i * 3);
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.parts.push(geometry);
  }

  box(w: number, h: number, d: number, color: number, x: number, y: number, z: number): void {
    this.add(new THREE.BoxGeometry(w, h, d), color, x, y + h / 2, z);
  }

  /** Flat shape on the ground; shape coordinates are world x and z. */
  flat(shape: THREE.Shape, color: number, y: number): void {
    this.add(
      new THREE.ShapeGeometry(shape, 10).rotateX(Math.PI / 2).scale(1, -1, 1),
      color,
      0,
      y,
      0,
    );
  }

  slab(shape: THREE.Shape, color: number, top: number, thickness: number): void {
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: thickness,
      bevelEnabled: false,
      curveSegments: 10,
    });
    this.add(g.rotateX(Math.PI / 2), color, 0, top, 0);
  }

  build(): THREE.BufferGeometry {
    const merged = mergeGeometries(this.parts);
    for (const p of this.parts) p.dispose();
    return merged;
  }
}

type Corners = [number, number, number, number];
/** Rounded rectangle; radii in the order (x0,z0), (x1,z0), (x1,z1), (x0,z1). */
function roundedRect<T extends THREE.Path>(
  path: T,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  r: Corners,
): T {
  const q = Math.PI / 2;
  path.moveTo(x0 + r[0], z0);
  path.lineTo(x1 - r[1], z0);
  path.absarc(x1 - r[1], z0 + r[1], r[1], -q, 0, false);
  path.lineTo(x1, z1 - r[2]);
  path.absarc(x1 - r[2], z1 - r[2], r[2], 0, q, false);
  path.lineTo(x0 + r[3], z1);
  path.absarc(x0 + r[3], z1 - r[3], r[3], q, 2 * q, false);
  path.lineTo(x0, z0 + r[0]);
  path.absarc(x0 + r[0], z0 + r[0], r[0], 2 * q, 3 * q, false);
  return path;
}

const {
  halfX,
  halfZ,
  crossX,
  cornerRadius,
  roadHalfWidth: road,
  sidewalk,
  junction,
  tunnelX,
  tunnelDepth,
} = PLAN;
const FILLET = junction - road;

/** The three blocks between the streets: [x0, x1, corner radii]. */
const BLOCKS: [number, number, Corners][] = [
  [-halfX + road, -crossX - road, [cornerRadius - road, FILLET, FILLET, cornerRadius - road]],
  [-crossX + road, crossX - road, [FILLET, FILLET, FILLET, FILLET]],
  [crossX + road, halfX - road, [FILLET, cornerRadius - road, cornerRadius - road, FILLET]],
];

function addStreets(b: Builder, network: Network): void {
  const outer = (grow: number): [number, number, number, number, Corners] => {
    const r = cornerRadius + road + grow;
    return [
      -halfX - road - grow,
      -halfZ - road - grow,
      halfX + road + grow,
      halfZ + road + grow,
      [r, r, r, r],
    ];
  };
  // Road surface: the loop as one plate (blocks cover its inside), and the entrance.
  b.flat(roundedRect(new THREE.Shape(), ...outer(0.01)), COLORS.road, 0);
  const west = -halfX - road;
  const mouth = road + FILLET;
  const entrance = new THREE.Shape().moveTo(tunnelX - 1, -road).lineTo(west - FILLET, -road);
  entrance.absarc(west - FILLET, -mouth, FILLET, Math.PI / 2, 0, true);
  entrance
    .lineTo(west + 0.5, -mouth)
    .lineTo(west + 0.5, mouth)
    .lineTo(west, mouth);
  entrance.absarc(west - FILLET, mouth, FILLET, 0, -Math.PI / 2, true);
  entrance.lineTo(tunnelX - 1, road);
  b.flat(entrance, COLORS.road, -0.008);

  // Sidewalk around the loop, open where the entrance joins.
  const ring = new THREE.Shape();
  const r = cornerRadius + road;
  const q = Math.PI / 2;
  const cz = halfZ - cornerRadius;
  const cx = halfX - cornerRadius;
  ring.moveTo(west - FILLET, road);
  ring.absarc(west - FILLET, mouth, FILLET, -q, 0, false);
  ring.lineTo(west, cz);
  ring.absarc(-cx, cz, r, 2 * q, q, true);
  ring.absarc(cx, cz, r, q, 0, true);
  ring.absarc(cx, -cz, r, 0, -q, true);
  ring.absarc(-cx, -cz, r, -q, -2 * q, true);
  ring.lineTo(west, -mouth);
  ring.absarc(west - FILLET, -mouth, FILLET, 0, q, false);
  const w = sidewalk;
  ring.lineTo(tunnelX, -road);
  ring.lineTo(tunnelX, -road - w);
  ring.lineTo(west - w, -road - w);
  ring.lineTo(west - w, -cz);
  ring.absarc(-cx, -cz, r + w, -2 * q, -q, false);
  ring.absarc(cx, -cz, r + w, -q, 0, false);
  ring.absarc(cx, cz, r + w, 0, q, false);
  ring.absarc(-cx, cz, r + w, q, 2 * q, false);
  ring.lineTo(west - w, road + w);
  ring.lineTo(tunnelX, road + w);
  ring.lineTo(tunnelX, road);
  b.slab(ring, COLORS.sidewalk, KERB, KERB + 0.05);

  for (const [x0, x1, radii] of BLOCKS) {
    const z = halfZ - road;
    b.slab(roundedRect(new THREE.Shape(), x0, -z, x1, z, radii), COLORS.sidewalk, KERB, KERB);
    const inner = radii.map((v) => Math.max(0.3, v - w)) as Corners;
    b.slab(
      roundedRect(new THREE.Shape(), x0 + w, -z + w, x1 - w, z - w, inner),
      COLORS.grassLight,
      KERB + 0.04,
      0.04,
    );
  }

  const paint = (x: number, z: number, tx: number, tz: number, along: number, across: number) => {
    const g = new THREE.PlaneGeometry(along, across)
      .rotateX(-Math.PI / 2)
      .rotateY(Math.atan2(-tz, tx));
    b.add(g, COLORS.marking, x, 0.012, z);
  };
  for (const line of network.centrelines) {
    // Dashes of 0.6 every 1.2, centred on the stretch.
    const n = Math.max(1, Math.floor((line.length - 1) / 12));
    const first = (line.length - 1 - (n - 1) * 12) / 2;
    for (let i = 0; i < n; i++) {
      const p = line[Math.round(first + i * 12)]!;
      paint(p.x, p.z, p.tx, p.tz, 0.6, 0.1);
    }
  }
  // Zebra crossings where the cross streets meet the loop.
  for (const x of [-crossX, crossX])
    for (const side of [-1, 1]) {
      for (let i = -2; i <= 2; i++)
        paint(x + i * 0.56, side * (halfZ - road - 0.72), 0, 1, 0.75, 0.3);
    }
}

function addTree(b: Builder, random: Random, x: number, z: number, size: number, y = 0): void {
  const turn = random() * 6;
  if (random() < 0.35) {
    b.add(
      new THREE.CylinderGeometry(0.1 * size, 0.13 * size, 0.4 * size, 5, 1, true),
      COLORS.trunk,
      x,
      y + 0.2 * size,
      z,
    );
    for (const [r, h, at] of [
      [0.62, 0.9, 0.75],
      [0.48, 0.8, 1.25],
      [0.32, 0.65, 1.7],
    ] as const) {
      b.add(
        new THREE.ConeGeometry(r * size, h * size, 7).rotateY(turn),
        COLORS.pine,
        x,
        y + at * size,
        z,
      );
    }
    return;
  }
  const color = pick(LEAVES, random);
  b.add(
    new THREE.CylinderGeometry(0.1 * size, 0.14 * size, 0.7 * size, 5, 1, true),
    COLORS.trunk,
    x,
    y + 0.35 * size,
    z,
  );
  const blob = (r: number, dx: number, dy: number, dz: number) =>
    b.add(
      new THREE.IcosahedronGeometry(r * size, 1).rotateY(turn),
      color,
      x + dx * size,
      y + dy * size,
      z + dz * size,
    );
  blob(0.58, 0, 1.15, 0);
  blob(0.38, 0.3, 0.95, 0.22);
  blob(0.36, -0.28, 1.4, -0.1);
}

function addBush(b: Builder, random: Random, x: number, z: number, y = 0): void {
  const color = pick(LEAVES, random);
  b.add(new THREE.IcosahedronGeometry(0.3, 1).scale(1, 0.8, 1), color, x, y + 0.16, z);
  b.add(
    new THREE.IcosahedronGeometry(0.22, 1).scale(1, 0.8, 1),
    color,
    x + 0.27,
    y + 0.12,
    z + 0.1,
  );
}

function addFlower(b: Builder, random: Random, x: number, z: number, y = 0): void {
  b.add(new THREE.OctahedronGeometry(0.13), pick(FLOWERS, random), x, y + 0.13, z);
}

/** A toy house. Its door looks towards +z, or towards +x when `turned`. */
function addHouse(
  b: Builder,
  x: number,
  z: number,
  w: number,
  d: number,
  h: number,
  wall: number,
  roof: number,
  turned = false,
): void {
  const y = KERB + 0.04;
  const put = (g: THREE.BufferGeometry, color: number, px: number, py: number, pz: number) => {
    g.translate(px, py, pz);
    if (turned) g.rotateY(Math.PI / 2);
    b.add(g, color, x, y, z);
  };
  const box = (bw: number, bh: number, bd: number) => new THREE.BoxGeometry(bw, bh, bd);
  put(box(w, h, d), wall, 0, h / 2, 0);
  const rise = 0.62 * Math.min(w, d);
  const gable = new THREE.Shape()
    .moveTo(-d / 2 - 0.14, 0)
    .lineTo(d / 2 + 0.14, 0)
    .lineTo(0, rise)
    .closePath();
  put(
    new THREE.ExtrudeGeometry(gable, { depth: w + 0.24, bevelEnabled: false })
      .translate(0, 0, -w / 2 - 0.12)
      .rotateY(Math.PI / 2),
    roof,
    0,
    h,
    0,
  );
  put(box(0.2, 0.5, 0.2), 0xd97757, -w * 0.28, h + rise * 0.75, -d * 0.12);
  put(box(0.36, 0.62, 0.06), roof, 0, 0.31, d / 2);
  put(new THREE.IcosahedronGeometry(0.035, 0), 0xffe066, 0.11, 0.32, d / 2 + 0.05);
  const window = (px: number, py: number, pz: number, side: boolean) => {
    put(side ? box(0.06, 0.42, 0.42) : box(0.42, 0.42, 0.06), COLORS.frame, px, py, pz);
    put(side ? box(0.08, 0.3, 0.3) : box(0.3, 0.3, 0.08), COLORS.glass, px, py, pz);
  };
  for (const s of [-1, 1]) window(s * w * 0.32, h * 0.6, d / 2, false);
  // The far side is never seen; both ends, because turned houses show the other one.
  for (const s of [-1, 1]) window((s * w) / 2, h * 0.6, 0, true);
}

function addDuck(b: Builder, x: number, z: number, y: number, size: number, turn: number): void {
  const part = (g: THREE.BufferGeometry, color: number) =>
    b.add(g.scale(size, size, size).rotateY(turn), color, x, y, z);
  part(new THREE.IcosahedronGeometry(0.22, 1).scale(1.3, 0.8, 0.9).translate(0, 0.12, 0), 0xffe14d);
  part(new THREE.IcosahedronGeometry(0.15, 1).translate(0.2, 0.36, 0), 0xffe14d);
  part(
    new THREE.ConeGeometry(0.07, 0.16, 5).rotateZ(-Math.PI / 2).translate(0.4, 0.34, 0),
    0xff8c1a,
  );
}

function addTown(b: Builder, random: Random): void {
  const y = KERB + 0.04;
  // West and east blocks: homes near the front of each plot, so that they hide little street.
  const west = -8.7;
  addHouse(b, west - 0.15, -2.2, 1.9, 1.5, 1.1, WALLS[0], ROOFS[0]);
  addHouse(b, west + 0.1, 0.55, 1.6, 1.4, 1.35, WALLS[2], ROOFS[2]);
  addHouse(b, west, 3.05, 1.8, 1.3, 1, WALLS[3], ROOFS[1]);
  const east = 8.7;
  addHouse(b, east + 0.1, -2.7, 1.7, 1.4, 1.2, WALLS[4], ROOFS[3]);
  addHouse(b, east, 2.9, 1.9, 1.4, 1.15, WALLS[1], ROOFS[4]);
  // A little shop with a striped awning.
  b.box(1.9, 1.25, 1.6, 0xfff8ec, east, y, 0.1);
  b.box(2.02, 0.14, 1.72, 0xff6f91, east, y + 1.25, 0.1);
  b.box(1.3, 0.6, 0.06, COLORS.glass, east - 0.2, y + 0.25, 0.92);
  for (let i = 0; i < 6; i++) {
    b.box(0.31, 0.07, 0.5, i % 2 ? 0xffffff : 0xff6f91, east - 0.78 + i * 0.312, y + 0.95, 1.12);
  }
  // Giant ice cream on its roof.
  b.add(new THREE.ConeGeometry(0.2, 0.55, 8).rotateX(Math.PI), 0xf2b05e, east, y + 1.66, 0.1);
  b.add(new THREE.IcosahedronGeometry(0.27, 1), 0xffa6c9, east, y + 2.03, 0.1);
  b.add(new THREE.IcosahedronGeometry(0.19, 1), 0xfffbe8, east, y + 2.33, 0.1);
  b.add(new THREE.IcosahedronGeometry(0.07, 0), 0xf2545b, east, y + 2.53, 0.1);

  // The park: a pond with ducks, a slide, trees around.
  const pond = (grow: number) =>
    new THREE.Shape().absellipse(0.2, 1.3, 1.75 + grow, 1.2 + grow, 0, Math.PI * 2, false, 0.2);
  b.flat(pond(0.22), COLORS.sand, y + 0.01);
  b.flat(pond(0), COLORS.water, y + 0.02);
  addDuck(b, 0.5, 1.2, y, 1.15, -0.5);
  addDuck(b, -0.4, 1.75, y, 0.7, -0.3);
  addDuck(b, -0.85, 1.35, y, 0.6, -0.3);
  const slideX = 0.4;
  const slideZ = -2.3;
  for (const [dx, dz] of [
    [-0.25, -0.25],
    [0.25, -0.25],
    [-0.25, 0.25],
    [0.25, 0.25],
  ] as const) {
    b.box(0.08, 1.45, 0.08, 0x3d8bfd, slideX - 0.6 + dx, y, slideZ + dz);
  }
  b.box(0.62, 0.07, 0.62, 0xffd23f, slideX - 0.6, y + 0.85, slideZ);
  b.add(
    new THREE.ConeGeometry(0.52, 0.42, 4).rotateY(Math.PI / 4),
    0xf2545b,
    slideX - 0.6,
    y + 1.64,
    slideZ,
  );
  b.add(
    new THREE.BoxGeometry(1.5, 0.06, 0.45).rotateZ(-0.6),
    0xff9248,
    slideX + 0.32,
    y + 0.46,
    slideZ,
  );
  for (const s of [-1, 1])
    b.add(
      new THREE.BoxGeometry(1.5, 0.16, 0.05).rotateZ(-0.6),
      0xffd23f,
      slideX + 0.32,
      y + 0.52,
      slideZ + s * 0.23,
    );

  for (const [x, z, s] of [
    [-2.1, -2.9, 0.95],
    [-2.2, -0.6, 0.8],
    [2.2, -3, 0.85],
    [2.3, -0.7, 0.7],
    [-2.2, 3.1, 0.7],
    [-7.35, -3.2, 0.7],
    [-10, -0.8, 0.6],
    [-7.3, 1.75, 0.55],
    [7.35, 1.6, 0.6],
    [10, -1.2, 0.65],
    [10.1, 1.7, 0.6],
  ] as const)
    addTree(b, random, x, z, s, y);
  for (const [x, z] of [
    [2.1, 3.3],
    [-7.4, 3.6],
    [-10, 1.9],
    [7.3, -3.6],
    [10, 3.4],
    [1.5, 0.1],
  ] as const) {
    addBush(b, random, x, z, y);
  }
  for (let i = 0; i < 40; i++) {
    const [x0, x1] = pick(BLOCKS, random);
    const x = x0 + 0.9 + random() * (x1 - x0 - 1.8);
    const z = (random() * 2 - 1) * (halfZ - road - 0.9);
    if (Math.hypot((x - 0.2) / 2, (z - 1.3) / 1.45) > 1) addFlower(b, random, x, z, y);
  }
}

const MILL = { x: 3, z: -10.4, y: 2.95 } as const;

function addCountryside(b: Builder, random: Random): void {
  const ground = new THREE.PlaneGeometry(240, 240).rotateX(-Math.PI / 2);
  b.add(ground, GRASS, 0, -0.05, 0);
  for (let i = 0; i < 46; i++) {
    const g = new THREE.CircleGeometry(2 + random() * 5, 48)
      .rotateX(-Math.PI / 2)
      .scale(1.5, 1, 0.8);
    b.add(
      g.rotateY(random() * 3),
      random() < 0.5 ? COLORS.grassLight : COLORS.grassDark,
      (random() - 0.5) * 84,
      -0.045 + i * 0.0004,
      (random() - 0.5) * 84,
    );
  }

  // The hill with the tunnel. The mouth is a wall with a dark opening in front of the mound.
  const mound = new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(
    4,
    3.5,
    4.2,
  );
  const middle = tunnelX - 4.5;
  b.add(mound, COLORS.grassDark, middle, -0.05, 0);
  const wall = new THREE.Shape().moveTo(2.25, -0.05).lineTo(2.25, 1.5);
  wall.absarc(0, 1.0, 2.3, 0.22, Math.PI - 0.22, false);
  wall.lineTo(-2.25, -0.05).lineTo(-1.6, -0.05).lineTo(-1.6, 0.75);
  wall.absarc(0, 0.75, 1.6, Math.PI, 0, true);
  wall.lineTo(1.6, -0.05);
  const arch = (shape: THREE.Shape, depth: number) =>
    new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 14 }).rotateY(
      Math.PI / 2,
    );
  b.add(arch(wall, 0.45), 0xd9a77a, tunnelX - 0.45, 0, 0);
  const rim = new THREE.Shape().moveTo(-1.72, 0).lineTo(-1.72, 0.75);
  rim.absarc(0, 0.75, 1.72, Math.PI, 0, true);
  rim.lineTo(1.72, 0).lineTo(1.5, 0).lineTo(1.5, 0.75);
  rim.absarc(0, 0.75, 1.5, 0, Math.PI, false);
  rim.lineTo(-1.5, 0);
  b.add(arch(rim, 0.6), 0xfff1d6, tunnelX - 0.45, 0, 0);
  // A dark curtain fills the opening; cars wait behind it, under a grassy barrel.
  const opening = new THREE.Shape().moveTo(-1.5, 0).lineTo(-1.5, 0.75);
  opening.absarc(0, 0.75, 1.5, Math.PI, 0, true);
  opening.lineTo(1.5, 0);
  b.add(new THREE.ShapeGeometry(opening, 14).rotateY(Math.PI / 2), 0x3a3550, tunnelX - 0.4, 0, 0);
  const barrel = new THREE.Shape().moveTo(2.15, -0.05).lineTo(2.15, 0.6);
  barrel.absarc(0, 0.75, 2.15, 0, Math.PI, false);
  barrel.lineTo(-2.15, -0.05);
  b.add(arch(barrel, 3.6), COLORS.grassDark, tunnelX - 4.05, 0, 0);
  addTree(b, random, middle - 0.6, -1.4, 0.9, 3);
  addTree(b, random, middle + 0.2, 1.6, 0.75, 2.9);

  // The windmill, without sails.
  b.add(new THREE.CylinderGeometry(0.62, 1.05, 2.8, 8), 0xfff6e5, MILL.x, 1.35, MILL.z);
  b.add(new THREE.CylinderGeometry(1.0, 1.1, 0.5, 8), 0xf2545b, MILL.x, 0.2, MILL.z);
  b.add(new THREE.ConeGeometry(0.82, 0.8, 8), 0x3d8bfd, MILL.x, 3.15, MILL.z);
  b.box(0.45, 0.8, 0.1, 0x9b5de5, MILL.x, 0, MILL.z + 1.03);

  // Woods and flowers. Low growth in front of the town, so that nothing hides the streets.
  const edge = road + sidewalk;
  for (let i = 0; i < 900; i++) {
    const x = (random() - 0.5) * 84;
    const z = (random() - 0.5) * 84;
    const gapX = Math.abs(x) - halfX - edge;
    const gapZ = Math.abs(z) - halfZ - edge;
    const gap = Math.max(gapX, gapZ);
    if (gap < 0.5) continue;
    if (x < 0 && Math.abs(z) < 2.6) continue;
    if (Math.hypot(x - middle, z) < 5 || Math.hypot(x - MILL.x, z - MILL.z) < 2.4) continue;
    const front = x > halfX || z > halfZ;
    const clump = Math.sin(x * 0.35 + 1) + Math.sin(z * 0.4 - x * 0.12);
    const kind = random();
    if (kind < 0.4) addFlower(b, random, x, z);
    else if (kind < 0.5) addBush(b, random, x, z);
    else if (clump > 0.1 && gap > (front ? 3.2 : 1.1))
      addTree(b, random, x, z, 0.8 + random() * 0.6);
  }
}

function windmillSails(): THREE.BufferGeometry {
  const b = new Builder();
  for (let i = 0; i < 4; i++) {
    const turn = (i * Math.PI) / 2;
    b.add(new THREE.BoxGeometry(0.08, 1.9, 0.06).translate(0, 0.95, 0).rotateZ(turn), COLORS.trunk);
    b.add(
      new THREE.BoxGeometry(0.42, 1.4, 0.03).translate(0.22, 1.15, 0).rotateZ(turn),
      i % 2 ? 0xffd23f : 0xff6f91,
    );
  }
  b.add(new THREE.IcosahedronGeometry(0.16, 1), 0xffffff, 0, 0, 0.05);
  return b.build();
}

export function createScenery(network: Network): Scenery {
  const random = createRandom(20);
  const b = new Builder();
  addCountryside(b, random);
  addStreets(b, network);
  addTown(b, random);

  const material = new THREE.MeshLambertMaterial({
    vertexColors: true,
    flatShading: true,
    side: THREE.DoubleSide,
  });
  const still = new THREE.Mesh(b.build(), material);
  still.castShadow = true;
  still.receiveShadow = true;
  still.matrixAutoUpdate = false;

  const sails = new THREE.Mesh(windmillSails(), material);
  sails.castShadow = true;
  sails.position.set(MILL.x + 0.35, MILL.y - 0.1, MILL.z + 0.95);
  sails.rotation.y = 0.35;

  const object = new THREE.Group();
  object.add(still, sails);
  return {
    object,
    update(dt) {
      sails.rotation.z -= dt * 0.7;
    },
    dispose() {
      still.geometry.dispose();
      sails.geometry.dispose();
      material.dispose();
    },
  };
}

/** Whether a spot on the ground is asphalt or sidewalk, where no flowers grow. */
export function isPaved(x: number, z: number): boolean {
  const edge = road + sidewalk;
  if (x < -halfX && x > tunnelX - tunnelDepth && Math.abs(z) < edge) return true;
  if (Math.abs(x) > halfX + edge || Math.abs(z) > halfZ + edge) return false;
  return !BLOCKS.some(
    ([x0, x1]) => x > x0 + sidewalk && x < x1 - sidewalk && Math.abs(z) < halfZ - road - sidewalk,
  );
}
