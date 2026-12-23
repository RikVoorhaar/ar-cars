import * as THREE from 'three';
import type { Building, BuildingStyle } from '../layout.ts';
import type { Builder } from './builder.ts';
import { COLORS, FLOWERS, nth, ROOFS, WALLS } from './colors.ts';
import {
  addBalconies,
  addCafe,
  addGlasshouse,
  addGreenRoof,
  addMarket,
  addMuseum,
  addRoundTower,
  addShed,
  addWarehouse,
} from './modern.ts';
import { addOrthodox } from './orthodox.ts';
import { KIND } from '../tint.ts';

/**
 * Every building is drawn around its own middle with the front towards +z. The far side and,
 * for turned buildings, the right-hand side are never seen.
 */
export function addBuilding(b: Builder, building: Building): void {
  const { x, y, z, turn, style } = building;
  b.place(x, y, z, turn);
  if (style === 'house') addHouse(b, building);
  else if (style === 'canal') addCanalHouse(b, building);
  else if (style === 'tower') addTower(b, building);
  else if (style === 'fire') addFireStation(b, building);
  else if (style === 'school') addSchool(b, building);
  else if (style === 'station') addStation(b, building);
  else if (style === 'petrol') addPetrolKiosk(b, building);
  else if (style === 'boathouse') addBoathouse(b, building);
  else if (style === 'castle') addCastle(b, building);
  else if (style === 'church') addChurch(b, building);
  else if (style === 'orthodox') addOrthodox(b, building);
  else if (style === 'warehouse') addWarehouse(b, building);
  else if (style === 'shed') addShed(b, building);
  else if (style === 'glasshouse') addGlasshouse(b, building);
  else if (style === 'roundtower') addRoundTower(b, building);
  else if (style === 'balconies') addBalconies(b, building);
  else if (style === 'market') addMarket(b, building);
  else if (style === 'museum') addMuseum(b, building);
  else if (style === 'cafe') addCafe(b, building);
  else if (style === 'greenroof') addGreenRoof(b, building);
  else addShop(b, building);
}

/** A window or door in the front (`side` 0) or in an end (-1 or 1), `at` along that wall. */
export function pane(
  b: Builder,
  { width, depth }: Building,
  side: -1 | 0 | 1,
  at: number,
  y: number,
  w: number,
  h: number,
  frame: number = COLORS.white,
  fill: number = COLORS.glass,
): void {
  const flat = (size: number, high: number, thick: number, up: number, color: number) =>
    side === 0
      ? b.box(size, high, thick, color, at, up, depth / 2)
      : b.box(thick, high, size, color, (side * width) / 2, up, at);
  flat(w + 0.12, h + 0.12, 0.06, y - 0.06, frame);
  flat(w, h, 0.09, y, fill);
}

export function door(
  b: Builder,
  building: Building,
  x: number,
  color: number,
  w = 0.36,
  h = 0.62,
): void {
  const front = building.depth / 2;
  b.box(w, h, 0.07, color, x, 0, front);
  b.ball(0.035, 0xffe066, x + w * 0.3, h * 0.5, front + 0.05, 0);
  b.box(w + 0.16, 0.06, 0.22, COLORS.stone, x, 0, front + 0.11);
}

function addHouse(b: Builder, building: Building): void {
  const { width: w, depth: d, height: h, look } = building;
  const wall = nth(WALLS, look);
  const roof = nth(ROOFS, look);
  b.box(w, h, d, wall, 0, 0, 0);
  const rise = 0.62 * Math.min(w, d);
  if (look % 3 === 2) {
    // A pointed roof with four sides.
    const g = new THREE.CylinderGeometry(0, Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4);
    b.shape(g.scale(w + 0.34, rise * 1.15, d + 0.34), roof, 0, h + rise * 0.575, 0);
  } else {
    b.gable(w + 0.24, rise, d + 0.3, roof, 0, h, 0);
  }
  b.box(0.2, 0.5, 0.2, 0xd97757, -w * 0.28, h + rise * 0.55, -d * 0.12);
  b.box(0.26, 0.07, 0.26, COLORS.cream, -w * 0.28, h + rise * 0.55 + 0.5, -d * 0.12);
  const doorX = look % 2 ? -w * 0.25 : 0;
  door(b, building, doorX, nth(ROOFS, look + 2));
  if (look % 2) {
    // A porch, and one wide window next to it.
    b.box(0.62, 0.07, 0.42, roof, doorX, 0.76, d / 2 + 0.2);
    for (const s of [-1, 1])
      b.box(0.06, 0.76, 0.06, COLORS.white, doorX + s * 0.25, 0, d / 2 + 0.36);
    pane(b, building, 0, w * 0.22, h * 0.36, 0.6, 0.38);
  } else {
    for (const s of [-1, 1]) {
      pane(b, building, 0, s * w * 0.33, h * 0.38, 0.32, 0.36);
      // A window box with flowers.
      b.box(0.42, 0.08, 0.12, 0xb9724a, s * w * 0.33, h * 0.38 - 0.13, d / 2 + 0.08);
      for (let i = -1; i <= 1; i++)
        b.gem(
          0.06,
          nth(FLOWERS, look + i + 1),
          s * w * 0.33 + i * 0.13,
          h * 0.38 - 0.05,
          d / 2 + 0.09,
        );
    }
  }
  for (const s of [-1, 1] as const) pane(b, building, s, 0, h * 0.42, 0.36, 0.36);
}

/** A narrow house with a stepped or bell-shaped front, as on a canal. */
function addCanalHouse(b: Builder, building: Building): void {
  const { width: w, depth: d, height: h, look } = building;
  const wall = nth(
    [0xf2845c, 0xffd166, 0x7cc6fe, 0xff9eb5, 0x9ad576, 0xb79bf0, 0xf7f1e3, 0xe8554e],
    look,
  );
  b.box(w, h, d, wall, 0, 0, 0);
  // The ridge runs from front to back.
  const roof = new THREE.Shape()
    .moveTo(-w / 2, 0)
    .lineTo(w / 2, 0)
    .lineTo(0, 0.72)
    .closePath();
  b.shape(
    new THREE.ExtrudeGeometry(roof, { depth: d - 0.1, bevelEnabled: false }),
    0xc2554d,
    0,
    h,
    -d / 2,
  );
  const front = d / 2 - 0.06;
  if (look % 2) {
    for (let i = 0; i < 4; i++) {
      b.box(w * (1 - i * 0.25), 0.24, 0.14, wall, 0, h + i * 0.23, front);
      b.box(w * (1 - i * 0.25) + 0.05, 0.05, 0.18, COLORS.white, 0, h + 0.2 + i * 0.23, front);
    }
  } else {
    const bell = new THREE.Shape()
      .moveTo(-w / 2, 0)
      .lineTo(w / 2, 0)
      .quadraticCurveTo(w * 0.22, 0.12, w * 0.24, 0.6)
      .absarc(0, 0.6, w * 0.24, 0, Math.PI, false)
      .quadraticCurveTo(-w * 0.22, 0.12, -w / 2, 0);
    b.shape(
      new THREE.ExtrudeGeometry(bell, { depth: 0.14, bevelEnabled: false, curveSegments: 6 }),
      wall,
      0,
      h,
      front - 0.07,
    );
    b.box(w * 0.34, 0.07, 0.2, COLORS.white, 0, h + 0.92, front);
  }
  b.box(w + 0.06, 0.06, 0.1, COLORS.white, 0, h - 0.02, d / 2);
  pane(b, building, 0, 0, h + 0.22, 0.24, 0.3);
  door(b, building, -w * 0.24, nth([0x1b7f5c, 0x3d8bfd, 0xd7263d, 0x5f4bb6, 0xffffff], look), 0.34);
  pane(b, building, 0, w * 0.2, 0.24, 0.42, 0.4);
  const upper = h * 0.58;
  for (const s of [-1, 0, 1]) pane(b, building, 0, s * w * 0.3, upper, 0.24, 0.42);
  for (const s of [-1, 1] as const) pane(b, building, s, 0, upper, 0.26, 0.4);
}

interface ShopLook {
  wall: number;
  trim: number;
  stripe: number;
}
const SHOPS: Partial<Record<BuildingStyle, ShopLook>> = {
  bakery: { wall: 0xfff0d2, trim: 0xc97b3d, stripe: 0xff9f45 },
  toys: { wall: 0xbfe6ff, trim: 0x3d8bfd, stripe: 0xffd23f },
  icecream: { wall: 0xfff8ec, trim: 0xff6f91, stripe: 0xff6f91 },
  fruit: { wall: 0xe4f7c5, trim: 0x3fae5c, stripe: 0x55b84d },
  flowers: { wall: 0xffe1ec, trim: 0x9b5de5, stripe: 0xb388ff },
  books: { wall: 0xffe9a8, trim: 0x1fb6a6, stripe: 0x1fb6a6 },
  garage: { wall: 0xdfe7f2, trim: 0xf2545b, stripe: 0xf2545b },
};

function addShop(b: Builder, building: Building): void {
  const { width: w, depth: d, height: h, style } = building;
  const { wall, trim, stripe } = SHOPS[style]!;
  b.box(w, h, d, wall, 0, 0, 0);
  b.box(w + 0.14, 0.15, d + 0.14, trim, 0, h, 0);
  b.box(w - 0.12, 0.02, d - 0.12, COLORS.cream, 0, h + 0.145, 0);
  if (style === 'garage') {
    // Two roll-up doors, one of them half open.
    for (const s of [-1, 1]) {
      const x = s * w * 0.24;
      b.box(1.05, 0.95, 0.05, COLORS.dark, x, 0, d / 2);
      const open = s > 0 ? 0.5 : 0;
      for (let i = 0; i < 5; i++) {
        const y = 0.02 + i * 0.19;
        if (y >= open) b.box(1.05, 0.17, 0.09, i % 2 ? 0xf7f9fc : 0xe8eef6, x, y, d / 2);
      }
    }
  } else {
    pane(b, building, 0, -w * 0.13, 0.26, w * 0.52, 0.52);
    door(b, building, w * 0.33, trim);
    const n = 6;
    const wide = (w + 0.04) / n;
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * wide;
      const color = i % 2 ? COLORS.white : stripe;
      const g = new THREE.BoxGeometry(wide, 0.06, 0.52).rotateX(0.32);
      b.shape(g, color, x, h - 0.3, d / 2 + 0.24);
      b.box(wide, 0.12, 0.05, color, x, h - 0.5, d / 2 + 0.47);
    }
  }
  for (const s of [-1, 1] as const) pane(b, building, s, 0.05, h * 0.36, 0.5, 0.42);
  addShopSign(b, building, h + 0.16);
}

/** Something giant on the roof, for those who can't read yet. */
function addShopSign(b: Builder, { style, look }: Building, y: number): void {
  if (style === 'icecream') {
    b.cone(0, 0.27, 0.62, 0xf2b05e, 0, y - 0.04, 0, 9);
    b.ball(0.32, look ? 0xffa6c9 : 0x9fe3c1, 0, y + 0.7, 0);
    b.ball(0.24, 0xfffbe8, 0, y + 1.05, 0);
    b.ball(0.09, COLORS.red, 0, y + 1.32, 0, 0);
  } else if (style === 'bakery') {
    // A pretzel would be a knot of triangles; a loaf and a cupcake are friendlier.
    b.ball(0.4, 0xe09a4f, -0.45, y + 0.2, 0, 1, [1.35, 0.8, 0.8]);
    for (let i = -1; i <= 1; i++)
      b.box(0.07, 0.04, 0.4, 0xffe0ad, -0.45 + i * 0.26, y + 0.5, 0, 0.4);
    b.cone(0.22, 0.3, 0.32, COLORS.pink, 0.55, y, 0, 9);
    b.ball(0.33, 0xfff3f7, 0.55, y + 0.4, 0, 1, [1, 0.75, 1]);
    b.ball(0.18, 0xffc2d8, 0.55, y + 0.66, 0, 0);
    b.ball(0.08, COLORS.red, 0.55, y + 0.86, 0, 0);
  } else if (style === 'toys') {
    // Building blocks and a teddy bear.
    b.box(0.4, 0.4, 0.4, COLORS.red, -0.72, y, 0.1, 0.3);
    b.box(0.4, 0.4, 0.4, COLORS.yellow, -0.62, y + 0.4, 0.05, -0.2);
    const fur = 0xc98d57;
    b.ball(0.33, fur, 0.25, y + 0.28, 0, 1, [1, 1.05, 0.85]);
    b.ball(0.27, fur, 0.25, y + 0.8, 0.03);
    for (const s of [-1, 1]) {
      b.ball(0.1, fur, 0.25 + s * 0.2, y + 1.02, 0, 0);
      b.ball(0.12, fur, 0.25 + s * 0.22, y + 0.12, 0.26, 0);
      b.ball(0.11, fur, 0.25 + s * 0.33, y + 0.42, 0.08, 0);
      b.ball(0.035, COLORS.dark, 0.25 + s * 0.1, y + 0.86, 0.27, 0);
    }
    b.ball(0.11, 0xf6dfb6, 0.25, y + 0.74, 0.24, 0);
    b.ball(0.04, COLORS.dark, 0.25, y + 0.78, 0.34, 0);
  } else if (style === 'fruit') {
    b.ball(0.38, 0xf23f4b, -0.45, y + 0.34, 0, 1, [1, 0.92, 1]);
    b.bar([-0.45, y + 0.62, 0], [-0.38, y + 0.86, 0], 0.06, COLORS.trunk);
    b.ball(0.13, COLORS.hedge, -0.25, y + 0.82, 0, 0, [1.3, 0.4, 0.7]);
    b.ball(0.33, 0xff9f1c, 0.4, y + 0.3, 0.05);
    b.ball(0.09, COLORS.hedge, 0.4, y + 0.62, 0.05, 0, [1, 0.5, 1]);
  } else if (style === 'flowers') {
    for (const [x, color, size] of [
      [-0.5, 0xff6f91, 0.9],
      [0.35, 0xffd23f, 1.15],
    ] as const) {
      b.box(0.09, 0.5 * size, 0.09, COLORS.hedge, x, y, 0);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        b.ball(
          0.16 * size,
          color,
          x + Math.cos(a) * 0.24 * size,
          y + 0.72 * size + Math.sin(a) * 0.24 * size,
          0,
          0,
          [1, 1, 0.6],
        );
      }
      b.ball(0.15 * size, color === 0xffd23f ? 0xff9248 : 0xffd23f, x, y + 0.72 * size, 0.06, 0);
    }
  } else if (style === 'books') {
    const stack = [COLORS.red, COLORS.blue, COLORS.yellow] as const;
    stack.forEach((color, i) => {
      b.box(0.95 - i * 0.1, 0.17, 0.66, color, 0.02 * i, y + i * 0.2, 0, i * 0.25);
      b.box(
        0.88 - i * 0.1,
        0.11,
        0.68,
        COLORS.cream,
        0.02 * i + 0.04,
        y + 0.03 + i * 0.2,
        0,
        i * 0.25,
      );
    });
  } else {
    // The garage: a giant wheel.
    const ring = (outer: number, depth: number, color: number, z: number) =>
      b.shape(
        new THREE.CylinderGeometry(outer, outer, depth, 14).rotateX(Math.PI / 2),
        color,
        0,
        y + 0.55,
        z,
      );
    ring(0.55, 0.3, 0x3f4658, 0);
    ring(0.32, 0.36, 0xf4f6fa, 0);
    ring(0.11, 0.42, COLORS.red, 0);
    for (const s of [-1, 1]) b.box(0.16, 0.2, 0.4, COLORS.metal, s * 0.4, y, 0);
  }
}

/** Outline of a tower with rounded corners. */
function rounded(w: number, d: number, r: number, height: number): THREE.BufferGeometry {
  const x = w / 2 - r;
  const z = d / 2 - r;
  const q = Math.PI / 2;
  const shape = new THREE.Shape()
    .absarc(x, z, r, 0, q, false)
    .absarc(-x, z, r, q, 2 * q, false)
    .absarc(-x, -z, r, 2 * q, 3 * q, false)
    .absarc(x, -z, r, 3 * q, 4 * q, false);
  return new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: false,
    curveSegments: 3,
  }).rotateX(-Math.PI / 2);
}

function addTower(b: Builder, building: Building): void {
  const { width: w, depth: d, height: h, look } = building;
  const [wall, glass, accent] = nth(
    [
      [0xff8fa3, 0xd6f3ff, 0xffffff],
      [0x6fc3ff, 0xeafaff, 0xffd23f],
      [0xffc94d, 0xd6f3ff, 0xf2545b],
      [0x8fd6b0, 0xe6fbff, 0xffffff],
      [0xb79bf0, 0xe3f6ff, 0xff9248],
      [0xffa66b, 0xd6f3ff, 0x1fb6a6],
    ] as const,
    look,
  );
  const r = look % 2 ? 0.95 : 0.45;
  b.shape(rounded(w + 0.2, d + 0.2, r, 0.12), COLORS.sidewalk, 0, 0, 0);
  // The core is glass; the walls are bands around it.
  b.shape(rounded(w - 0.14, d - 0.14, r - 0.07, h - 0.1), glass, 0, 0, 0);
  const floors = Math.round(h / 0.74);
  const floor = h / floors;
  for (let i = 0; i < floors; i++) {
    const last = i === floors - 1;
    const color = look === 3 && i % 2 ? 0xf6fbe9 : wall;
    b.shape(rounded(w, d, r, last ? 0.3 : 0.38), color, 0, (i + 1) * floor - 0.3, 0);
  }
  // Posts divide the glass into windows.
  if (look % 2 === 0) {
    for (const s of [-0.5, 0, 0.5]) {
      b.box(0.12, h - 0.3, 0.06, wall, s * (w - 0.7), 0, d / 2 - 0.05);
      b.box(0.06, h - 0.3, 0.12, wall, w / 2 - 0.05, 0, s * (d - 0.7));
    }
  }
  b.box(0.7, 0.55, 0.1, accent, 0, 0, d / 2);
  b.box(0.5, 0.46, 0.13, COLORS.dark, 0, 0, d / 2);
  if (look === 0) {
    // A roof garden.
    b.shape(rounded(w - 0.4, d - 0.4, 0.3, 0.06), COLORS.hedge, 0, h, 0);
    b.ball(0.32, 0x6cc644, -0.6, h + 0.3, -0.4, 1);
    b.ball(0.26, 0x55b84d, 0.65, h + 0.24, -0.45, 1);
    b.ball(0.2, 0x8ccf3f, 0.75, h + 0.2, 0.4, 0);
    for (let i = 0; i < 5; i++) b.gem(0.12, nth(FLOWERS, i), -0.7 + i * 0.3, h + 0.06, 0.62);
  } else if (look === 1) {
    b.cone(0.7, 0.55, 0.4, accent, 0, h, 0, 14);
    b.cone(0.09, 0.05, 1, COLORS.white, 0, h + 0.4, 0, 6);
    b.ball(0.13, COLORS.red, 0, h + 1.45, 0, 1);
  } else if (look === 2) {
    // A water tank.
    b.cone(0.5, 0.5, 0.55, 0xc98d57, -0.35, h + 0.2, -0.2, 12);
    b.cone(0.58, 0, 0.36, accent, -0.35, h + 0.75, -0.2, 12);
    b.box(0.6, 0.3, 0.5, COLORS.cream, 0.7, h, 0.4);
  } else if (look === 3) {
    // The tallest one ends in a dome with a star.
    b.shape(
      new THREE.SphereGeometry(0.85, 14, 5, 0, Math.PI * 2, 0, Math.PI / 2),
      0xffd23f,
      0,
      h,
      0,
    );
    b.cone(0.05, 0.05, 0.4, COLORS.white, 0, h + 0.8, 0, 5);
    addStar(b, 0, h + 1.42, 0, 0.34);
  } else if (look === 4) {
    // Steps, like a cake.
    b.shape(rounded(w - 0.7, d - 0.7, 0.35, 0.45), accent, 0, h, 0);
    b.shape(rounded(w - 1.3, d - 1.2, 0.3, 0.4), wall, 0, h + 0.45, 0);
    b.box(0.05, 0.8, 0.05, COLORS.white, 0, h + 0.85, 0);
    b.box(0.5, 0.3, 0.04, COLORS.red, 0.26, h + 1.33, 0);
  } else {
    b.box(1.5, 0.36, 0.12, accent, 0, h, d / 2 - 0.3);
    for (let i = 0; i < 4; i++) b.ball(0.09, 0xfff3a8, -0.54 + i * 0.36, h + 0.18, d / 2 - 0.22, 0);
    b.cone(0.4, 0.4, 0.4, COLORS.metal, -0.4, h, -0.4, 10);
  }
}

function addStar(b: Builder, x: number, y: number, z: number, size: number): void {
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? size * 0.48 : size;
    if (i) star.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else star.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  star.closePath();
  b.shape(
    new THREE.ExtrudeGeometry(star, { depth: 0.14, bevelEnabled: false })
      .translate(0, 0, -0.07)
      .rotateY(Math.PI / 4),
    0xffd23f,
    x,
    y,
    z,
  );
}

function addFireStation(b: Builder, building: Building): void {
  const { width: w, depth: d, height: h } = building;
  b.box(w, h, d, 0xe8443f, 0, 0, 0);
  b.box(w + 0.16, 0.16, d + 0.16, COLORS.white, 0, h, 0);
  b.box(w + 0.02, 0.12, d + 0.02, COLORS.white, 0, 1.22, 0);
  for (const s of [-1, 1]) {
    const x = s * 0.68;
    b.box(1.14, 1.06, 0.06, COLORS.white, x, 0, d / 2);
    for (let i = 0; i < 4; i++) {
      b.box(0.98, 0.21, 0.1, i === 2 ? COLORS.glass : 0xffd9d4, x, 0.03 + i * 0.24, d / 2);
    }
  }
  for (const s of [-1, 1] as const) {
    pane(b, building, s, -0.6, 0.5, 0.4, 0.4);
    pane(b, building, s, 0.5, 0.5, 0.4, 0.4);
  }
  // A star, a bell and the tower where the hoses dry.
  addStar(b, 0, h - 0.22, d / 2 + 0.08, 0.2);
  b.box(0.95, 1.5, 0.95, 0xe8443f, -w / 2 + 0.55, h, -d / 2 + 0.6);
  b.box(0.98, 0.4, 0.98, COLORS.glass, -w / 2 + 0.55, h + 0.85, -d / 2 + 0.6);
  const roof = new THREE.ConeGeometry(0.85, 0.55, 4).rotateY(Math.PI / 4);
  b.shape(roof, COLORS.white, -w / 2 + 0.55, h + 1.77, -d / 2 + 0.6);
  b.cone(0.24, 0.12, 0.3, 0xffc93c, 0.75, h + 0.4, 0.2, 10);
  for (const s of [-1, 1]) b.box(0.06, 0.8, 0.06, COLORS.metal, 0.75 + s * 0.32, h + 0.1, 0.2);
  b.box(0.7, 0.06, 0.08, COLORS.metal, 0.75, h + 0.86, 0.2);
}

function addSchool(b: Builder, building: Building): void {
  const { width: w, depth: d, height: h } = building;
  const wall = 0xffd76e;
  b.box(w, h, d, wall, 0, 0, 0);
  b.gable(w + 0.24, 0.75, d + 0.3, COLORS.red, 0, h, 0);
  for (const x of [-2.1, -1.35, 1.35, 2.1]) {
    pane(b, building, 0, x, 0.28, 0.46, 0.42);
    pane(b, building, 0, x, 1.02, 0.46, 0.42);
  }
  for (const s of [-1, 1] as const) {
    pane(b, building, s, -0.4, 0.5, 0.42, 0.6);
    pane(b, building, s, 0.45, 0.5, 0.42, 0.6);
  }
  // The entrance with a clock above it.
  b.box(1.35, h + 0.55, 0.5, 0xffe9a8, 0, 0, d / 2);
  b.gable(1.6, 0.45, 0.75, COLORS.blue, 0, h + 0.55, d / 2);
  const front = d / 2 + 0.26;
  b.box(0.8, 0.8, 0.05, COLORS.blue, 0, 0, front);
  b.box(0.04, 0.8, 0.07, COLORS.white, 0, 0, front);
  addClock(b, 0, h + 0.02, front, 0.34);
  b.box(1.2, 0.1, 0.5, COLORS.stone, 0, 0, front + 0.2);
  b.box(0.06, 1.1, 0.06, COLORS.white, 0, h + 0.9, d / 2);
  b.box(0.62, 0.36, 0.04, COLORS.teal, 0.33, h + 1.62, d / 2);
}

/** A round clock on a front, at three o'clock: time for a snack. */
function addClock(b: Builder, x: number, y: number, z: number, r: number): void {
  const disc = (radius: number, depth: number, color: number) =>
    b.shape(
      new THREE.CylinderGeometry(radius, radius, depth, 16).rotateX(Math.PI / 2),
      color,
      x,
      y,
      z,
    );
  disc(r, 0.08, COLORS.blue);
  disc(r * 0.82, 0.12, COLORS.white);
  b.box(0.05, r * 0.62, 0.15, COLORS.dark, x, y, z);
  b.box(r * 0.46, 0.05, 0.15, COLORS.dark, x + r * 0.22, y - 0.025, z);
}

function addStation(b: Builder, building: Building): void {
  const { width: w, depth: d, height: h } = building;
  b.box(w, h, d, 0xffb38a, 0, 0, 0);
  b.box(w + 0.02, 0.24, d + 0.02, 0xb65f48, 0, 0, 0);
  b.gable(w + 0.24, 0.6, d + 0.3, 0x2f8f83, 0, h, 0);
  door(b, building, -0.42, COLORS.teal, 0.42, 0.72);
  door(b, building, 0.42, COLORS.teal, 0.42, 0.72);
  for (const x of [-1.85, -1.2, 1.2, 1.85]) pane(b, building, 0, x, 0.42, 0.38, 0.48);
  for (const s of [-1, 1] as const) pane(b, building, s, 0, 0.42, 0.4, 0.48);
  // The middle sticks out above the roof with a big clock.
  b.box(1.25, 0.85, d + 0.06, 0xffc9a8, 0, h, 0);
  b.gable(1.5, 0.45, d + 0.36, 0x2f8f83, 0, h + 0.85, 0);
  addClock(b, 0, h + 0.44, d / 2 + 0.05, 0.32);
}

function addPetrolKiosk(b: Builder, building: Building): void {
  const { width: w, depth: d, height: h } = building;
  b.box(w, h, d, 0xf3f8ff, 0, 0, 0);
  b.box(w + 0.14, 0.16, d + 0.14, COLORS.teal, 0, h, 0);
  door(b, building, -w * 0.26, COLORS.teal);
  pane(b, building, 0, w * 0.2, 0.3, 0.6, 0.44);
  for (const s of [-1, 1] as const) pane(b, building, s, 0, 0.32, 0.7, 0.42);
  // A roof over the pumps, on its right.
  const x = w / 2 + 1.75;
  b.box(3.1, 0.06, 1.9, 0xc4cbd8, x, 0, 0.05);
  for (const s of [-1, 1]) b.box(0.12, 1.35, 0.12, COLORS.white, x + s * 1.25, 0, -0.55);
  b.box(3, 0.16, 1.7, COLORS.white, x, 1.35, -0.05);
  b.box(3.04, 0.09, 1.74, COLORS.teal, x, 1.39, -0.05);
  for (const s of [-1, 1]) {
    const px = x + s * 0.62;
    b.box(0.36, 0.72, 0.26, s < 0 ? COLORS.red : COLORS.yellow, px, 0.06, 0.1);
    b.box(0.24, 0.18, 0.3, COLORS.white, px, 0.5, 0.1);
    b.ball(0.17, COLORS.white, px, 0.9, 0.1, 0);
    b.bar([px + 0.18, 0.55, 0.1], [px + 0.3, 0.2, 0.16], 0.05, COLORS.dark);
    b.bar([px + 0.3, 0.2, 0.16], [px + 0.24, 0.62, 0.2], 0.05, COLORS.dark);
  }
}

function addBoathouse(b: Builder, building: Building): void {
  const { width: w, depth: d, height: h } = building;
  b.box(w, h, d, 0x3d8bfd, 0, 0, 0);
  for (let i = 0; i < 4; i++) b.box(w + 0.02, 0.03, d + 0.02, 0x7fb3ff, 0, 0.2 + i * 0.22, 0);
  b.gable(w + 0.24, 0.55, d + 0.3, COLORS.white, 0, h, 0);
  b.box(0.9, 0.78, 0.07, COLORS.cream, 0, 0, d / 2);
  b.box(0.04, 0.78, 0.1, 0x3d8bfd, 0, 0, d / 2);
  pane(b, building, -1, 0, 0.35, 0.3, 0.3);
}

/** A neo-Gothic brick church: a slender tower with a tall spire, a high nave, transepts, an apse. */
function addChurch(b: Builder, { width: w, depth: d, height: h }: Building): void {
  const brick = 0xc4694c;
  const stone = 0xf6e3c4;
  const slate = 0x5d6f91;
  const gold = 0xffc83d;
  const glass = [0x55b8ff, 0xffd23f, 0xff6f91, 0x6fdc8c] as const;

  /** A pointed window with a stone frame, facing +z or +x. */
  const arch = (
    side: 'z' | 'x',
    at: number,
    y: number,
    out: number,
    width: number,
    high: number,
    color: number,
  ) => {
    for (const [grow, up] of [
      [0.05, 0.012],
      [0, 0.024],
    ] as const) {
      const half = width / 2 + grow;
      const shoulder = high - width * 0.85;
      const s = new THREE.Shape()
        .moveTo(-half, -grow)
        .lineTo(half, -grow)
        .lineTo(half, shoulder)
        .quadraticCurveTo(half, shoulder + width * 0.55, 0, high + grow * 1.5)
        .quadraticCurveTo(-half, shoulder + width * 0.55, -half, shoulder)
        .closePath();
      const g = new THREE.ShapeGeometry(s, 3);
      const draw = () =>
        side === 'z'
          ? b.shape(g, grow ? stone : color, at, y, out + up)
          : b.shape(g.rotateY(Math.PI / 2), grow ? stone : color, out + up, y, at);
      // Stained glass shines in its own colors at night.
      if (!grow && color !== COLORS.wood) b.as(KIND.bulb, draw);
      else draw();
    }
  };
  const disc = (side: 'z' | 'x', r: number, color: number, x: number, y: number, z: number) => {
    const g = new THREE.CircleGeometry(r, 14);
    b.shape(side === 'z' ? g : g.rotateY(Math.PI / 2), color, x, y, z);
  };

  // Nave and side aisles.
  const west = -w / 2 + 1;
  const east = w / 2 - 0.68;
  const middle = (west + east) / 2;
  const long = east - west;
  b.box(long, 0.85, 2.3, brick, middle, 0, 0);
  b.gable(long + 0.06, 0.95, 2.44, slate, middle, 0.85, 0);
  b.box(long, 1.65, 1.3, brick, middle, 0, 0);
  b.box(long + 0.03, 0.07, 1.36, stone, middle, 1.6, 0);
  b.gable(long + 0.08, 1.05, 1.46, slate, middle, 1.66, 0);
  // The apse at the end.
  b.cone(0.67, 0.67, 1.45, brick, east, 0, 0, 10);
  b.cone(0.71, 0.71, 0.07, stone, east, 1.42, 0, 10);
  b.cone(0.74, 0, 0.95, slate, east, 1.49, 0, 10);
  b.ball(0.05, gold, east, 2.44, 0, 0);

  // Transepts, with a door and a round window towards the camera.
  const cross = 1;
  const span = 1.3;
  b.box(span, 1.65, d, brick, cross, 0, 0);
  const roof = new THREE.Shape()
    .moveTo(-span / 2 - 0.07, 0)
    .lineTo(span / 2 + 0.07, 0)
    .lineTo(0, 1.05)
    .closePath();
  b.shape(
    new THREE.ExtrudeGeometry(roof, { depth: d - 0.12, bevelEnabled: false }).translate(
      0,
      0,
      -d / 2 + 0.06,
    ),
    slate,
    cross,
    1.66,
    0,
  );
  const front = new THREE.Shape()
    .moveTo(-span / 2, 0)
    .lineTo(span / 2, 0)
    .lineTo(0, 0.98)
    .closePath();
  b.shape(
    new THREE.ExtrudeGeometry(front, { depth: 0.08, bevelEnabled: false }),
    brick,
    cross,
    1.65,
    d / 2 - 0.08,
  );
  disc('z', 0.31, stone, cross, 1.52, d / 2 + 0.012);
  b.as(KIND.bulb, () => disc('z', 0.25, glass[0], cross, 1.52, d / 2 + 0.022));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const [x, y] = [cross + Math.cos(a) * 0.15, 1.52 + Math.sin(a) * 0.15];
    b.as(KIND.bulb, () => disc('z', 0.075, nth(glass, i + 1), x, y, d / 2 + 0.032));
  }
  arch('z', cross, 0, d / 2, 0.52, 0.95, COLORS.wood);
  b.box(0.8, 0.06, 0.24, stone, cross, 0, d / 2 + 0.05);
  for (const s of [-1, 1]) {
    b.box(0.16, 1.75, 0.16, brick, cross + (s * span) / 2, 0, d / 2 - 0.08);
    b.cone(0.13, 0, 0.4, slate, cross + (s * span) / 2, 1.75, d / 2 - 0.08, 4);
  }
  arch('x', 1.12, 0.6, cross + span / 2, 0.24, 0.8, glass[1]);
  // A little turret where the roofs meet.
  b.cone(0.13, 0.13, 0.35, stone, cross, 2.6, 0, 6);
  b.cone(0.19, 0, 0.75, slate, cross, 2.95, 0, 6);

  // Windows between buttresses.
  [-1.62, -0.95, -0.28].forEach((x, i) => {
    arch('z', x, 0.2, 1.15, 0.26, 0.55, nth(glass, i));
    arch('z', x, 1.2, 0.65, 0.2, 0.36, nth(glass, i + 2));
    b.box(0.1, 0.8, 0.14, stone, x + 0.33, 0, 1.17);
  });
  arch('z', 2.05, 0.2, 1.15, 0.26, 0.55, glass[3]);
  arch('x', 0, 0.45, east + 0.64, 0.26, 0.8, glass[2]);

  // The tower: a brick shaft, an open belfry for the bell, and the spire.
  const t = -w / 2 + 0.6;
  const shaft = 2.4;
  const belfry = 3.4;
  b.box(1.06, shaft, 1.06, brick, t, 0, 0);
  for (const x of [-1, 1])
    for (const z of [-1, 1]) {
      b.box(0.24, 1.9, 0.24, brick, t + x * 0.48, 0, z * 0.48);
      b.cone(0.17, 0, 0.3, stone, t + x * 0.48, 1.9, z * 0.48, 4);
      // The post in front of the bell, as seen by the camera, is the thinnest.
      const post = x + z === 2 ? 0.07 : 0.15;
      b.box(post, belfry - shaft, post, brick, t + x * 0.43, shaft, z * 0.43);
      b.cone(0.12, 0, 0.5, slate, t + x * 0.42, belfry + 0.1, z * 0.42, 4);
    }
  for (const y of [0.75, 1.5]) b.box(1.1, 0.06, 1.1, stone, t, y, 0);
  b.box(1.16, 0.09, 1.16, stone, t, shaft - 0.04, 0);
  b.box(1.08, 0.11, 1.08, stone, t, belfry, 0);
  arch('z', t, 0, 0.53, 0.42, 0.7, COLORS.wood);
  arch('z', t, 0.92, 0.53, 0.2, 0.48, glass[0]);
  disc('z', 0.27, gold, t, 1.98, 0.545);
  disc('z', 0.22, COLORS.white, t, 1.98, 0.555);
  b.box(0.035, 0.17, 0.02, COLORS.dark, t, 1.98, 0.555);
  b.box(0.13, 0.035, 0.02, COLORS.dark, t + 0.05, 1.965, 0.555);
  b.cone(0.52, 0, h - 0.2 - belfry - 0.11, slate, t, belfry + 0.11, 0, 8);
  // A golden cross on top.
  b.box(0.05, 0.42, 0.05, gold, t, h - 0.42, 0);
  b.box(0.24, 0.05, 0.05, gold, t, h - 0.19, 0);
}

function addCastle(b: Builder, building: Building): void {
  const { width: w, depth: d, height: h } = building;
  const stone = 0xe9dcf5;
  const x = w / 2 - 0.55;
  const z = d / 2 - 0.55;
  const battlements = (
    from: readonly [number, number],
    to: readonly [number, number],
    y: number,
  ) => {
    const n = Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / 0.42);
    for (let i = 0; i <= n; i += 2)
      b.box(
        0.3,
        0.22,
        0.3,
        stone,
        from[0] + ((to[0] - from[0]) * i) / n,
        y,
        from[1] + ((to[1] - from[1]) * i) / n,
      );
  };
  // Walls between four round towers, around a keep.
  const wall = h * 0.62;
  for (const s of [-1, 1]) {
    b.box(2 * x, wall, 0.4, stone, 0, 0, s * z);
    b.box(0.4, wall, 2 * z, stone, s * x, 0, 0);
    battlements([-x + 0.8, s * z], [x - 0.8, s * z], wall);
    battlements([s * x, -z + 0.8], [s * x, z - 0.8], wall);
  }
  b.box(2 * x, 0.1, 2 * z, 0xcdb9e2, 0, 0, 0);
  b.box(1.9, h, 1.5, 0xf4ecfb, 0, 0, -0.4);
  battlements([-0.8, 0.22], [0.8, 0.22], h);
  battlements([0.82, -0.98], [0.82, 0.1], h);
  b.cone(0.5, 0.5, 1.3, stone, -0.2, h, -0.5, 12);
  b.cone(0.68, 0, 1.1, COLORS.pink, -0.2, h + 1.3, -0.5, 12);
  b.box(0.05, 0.6, 0.05, COLORS.white, -0.2, h + 2.3, -0.5);
  b.box(0.45, 0.26, 0.04, COLORS.yellow, 0.05, h + 2.62, -0.5);
  for (const at of [-0.5, 0.5]) b.box(0.26, 0.5, 0.06, COLORS.glass, at, h * 0.66, 0.36);
  for (const [sx, sz, roof] of [
    [-1, -1, COLORS.blue],
    [1, -1, COLORS.purple],
    [1, 1, COLORS.blue],
    [-1, 1, COLORS.purple],
  ] as const) {
    b.cone(0.62, 0.55, h, stone, sx * x, 0, sz * z, 12);
    b.cone(0.68, 0.68, 0.18, 0xf4ecfb, sx * x, h, sz * z, 12);
    b.cone(0.76, 0, 1.15, roof, sx * x, h + 0.18, sz * z, 12);
    b.ball(0.09, COLORS.yellow, sx * x, h + 1.36, sz * z, 0);
    b.box(0.18, 0.36, 0.06, COLORS.dark, sx * x, h * 0.55, sz * z + 0.56);
  }
  // The gate with its drawbridge.
  b.box(1.5, wall + 0.45, 0.6, 0xf4ecfb, 0, 0, z);
  battlements([-0.6, z], [0.6, z], wall + 0.45);
  const gate = new THREE.Shape().moveTo(-0.42, 0).lineTo(-0.42, 0.55);
  gate.absarc(0, 0.55, 0.42, Math.PI, 0, true);
  gate.lineTo(0.42, 0);
  b.shape(new THREE.ShapeGeometry(gate, 8), COLORS.dark, 0, 0, z + 0.31);
  b.box(0.95, 0.07, 1.1, COLORS.wood, 0, 0, z + 0.85);
  for (const s of [-1, 1])
    b.bar([s * 0.44, 1.1, z + 0.3], [s * 0.44, 0.08, z + 1.3], 0.04, COLORS.metal);
}
