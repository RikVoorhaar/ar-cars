import * as THREE from 'three';
import { LAYOUT, PLATFORM } from '../layout.ts';
import { HEIGHT, NODES, PLAN, QUAY_Z, RIVER, riverX } from '../plan.ts';
import type { Random } from '../random.ts';
import type { Builder } from './builder.ts';
import { COLORS, FLOWERS, nth } from './colors.ts';
import { addBench, addBin } from './props.ts';
import { addTree } from './plants.ts';

/** The hill in the west that both the road and the railway disappear into. */
export const HILL = { x: -34.6, z: PLAN.tunnelZ, width: 4.9, depth: 6.1, height: 4.4 } as const;
/** Its western shoulder, over the S-train. */
const SHOULDER = { x: -38.7, z: PLAN.tunnelZ, width: 3.7, depth: 4.7, height: 3.5 } as const;
/** The metro dives into this one in the new quarter. */
export const METRO_HILL = { x: 38.9, z: -13, width: 4.2, depth: 3.1, height: 3.3 } as const;
/** Where the railway and the S-train enter the hill. */
const RAIL_PORTALS = [PLAN.tunnelZ + 6.7, PLAN.tunnelZ - 6.7] as const;
const S_PORTALS = [PLAN.tunnelZ + 5.7, PLAN.tunnelZ - 5.9] as const;
const MILL = { x: -35.6, z: 3.4, turn: 0.75 } as const;

export function hillHeight(x: number, z: number): number {
  return Math.max(
    ...[HILL, SHOULDER, METRO_HILL].map((h) => {
      const d = ((x - h.x) / h.width) ** 2 + ((z - h.z) / h.depth) ** 2;
      return d >= 1 ? 0 : h.height * Math.sqrt(1 - d);
    }),
  );
}

/** An arch-shaped wall, `r` wide on each side and straight up to `y`. */
function arch(r: number, y: number, thick: number, depth: number): THREE.BufferGeometry {
  const outer = r + thick;
  const s = new THREE.Shape().moveTo(-outer, -0.06).lineTo(-outer, y);
  s.absarc(0, y, outer, Math.PI, 0, true);
  s.lineTo(outer, -0.06).lineTo(r, -0.06).lineTo(r, y);
  s.absarc(0, y, r, 0, Math.PI, false);
  s.lineTo(-r, -0.06);
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 12 });
}
function filledArch(r: number, y: number): THREE.Shape {
  const s = new THREE.Shape().moveTo(-r, -0.05).lineTo(-r, y);
  s.absarc(0, y, r, Math.PI, 0, true);
  return s.lineTo(r, -0.05);
}

/** The mouth is a stone arch around a dark curtain, in front of a grassy barrel. */
export function addTunnel(b: Builder, r: number, y: number, barrel: number): void {
  b.shape(arch(r + 0.1, y, 0.6, 0.45), 0xd9a77a, 0, 0, -0.45);
  b.shape(arch(r - 0.1, y, 0.22, 0.6), COLORS.cream, 0, 0, -0.45);
  b.shape(new THREE.ShapeGeometry(filledArch(r, y), 12), COLORS.dark, 0, 0, -0.4);
  b.shape(
    new THREE.ExtrudeGeometry(filledArch(r + 0.55, y), {
      depth: barrel,
      bevelEnabled: false,
      curveSegments: 10,
    }),
    COLORS.grassDark,
    0,
    0,
    -0.45 - barrel,
  );
}

export function addHill(b: Builder, random: Random): void {
  b.place(HILL.x, HEIGHT.country, HILL.z);
  const mound = new THREE.SphereGeometry(1, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  b.shape(mound.scale(HILL.width, HILL.height, HILL.depth), COLORS.grassDark);
  const shoulder = new THREE.SphereGeometry(1, 18, 7, 0, Math.PI * 2, 0, Math.PI / 2);
  b.place(SHOULDER.x, HEIGHT.country, SHOULDER.z).shape(
    shoulder.scale(SHOULDER.width, SHOULDER.height, SHOULDER.depth),
    COLORS.grassDark,
  );
  // Lower hills behind it.
  for (const [x, z, r, h] of [
    [-44.6, 6.5, 4.4, 2.4],
    [-45.5, 0.5, 3.8, 1.7],
  ] as const) {
    const low = new THREE.SphereGeometry(1, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    b.place(x, HEIGHT.country, z).shape(low.scale(r, h, r * 1.1), COLORS.hill);
  }
  b.place(PLAN.tunnelX, 0, PLAN.tunnelZ, Math.PI / 2);
  addTunnel(b, 1.6, 0.75, 2.4);
  const railX = LAYOUT.railway[0]!.x;
  b.place(railX, 0, RAIL_PORTALS[0]);
  addTunnel(b, 0.95, 1.05, 1.8);
  b.place(railX, 0, RAIL_PORTALS[1], Math.PI);
  addTunnel(b, 0.95, 1.05, 1.8);
  const outerX = LAYOUT.rails.sTrain.points[0]!.x;
  b.place(outerX, 0, S_PORTALS[0]);
  addTunnel(b, 0.95, 1.05, 1.8);
  b.place(outerX, 0, S_PORTALS[1], Math.PI);
  addTunnel(b, 0.95, 1.05, 1.8);

  for (const [x, z, size] of [
    [-32.4, 7.9, 0.7],
    [-33.3, 9.6, 0.6],
    [-31.6, 1.6, 0.65],
    [-36.6, 6.9, 0.8],
    [-33.6, 1, 0.7],
  ] as const) {
    addTree(b, random, x, hillHeight(x, z) - 0.15, z, size);
  }
  for (let i = 0; i < 26; i++) {
    const x = HILL.x + (random() - 0.35) * 8;
    const z = HILL.z + (random() - 0.4) * 12;
    const y = hillHeight(x, z);
    if (y > 1.2 && x < PLAN.tunnelX - 0.5)
      b.place(x, y - 0.06, z).gem(0.14, nth(FLOWERS, i), 0, 0, 0);
  }
}

/** Without its sails, which turn. */
export function addWindmill(b: Builder): void {
  const y = hillHeight(MILL.x, MILL.z) - 0.3;
  b.place(MILL.x, y, MILL.z, MILL.turn);
  b.cone(1.12, 1, 0.55, COLORS.red, 0, 0, 0, 10);
  b.cone(1, 0.62, 2.5, COLORS.cream, 0, 0.5, 0, 10);
  b.cone(0.8, 0, 0.85, COLORS.blue, 0, 3, 0, 10);
  b.box(0.48, 0.85, 0.2, COLORS.purple, 0, 0, 1.02);
  b.box(0.34, 0.36, 0.1, COLORS.white, 0, 1.45, 0.86);
  b.box(0.24, 0.26, 0.14, COLORS.glass, 0, 1.5, 0.86);
}
export const SAILS = {
  x: MILL.x + Math.sin(MILL.turn) * 0.95,
  y: hillHeight(MILL.x, MILL.z) + 2.5,
  z: MILL.z + Math.cos(MILL.turn) * 0.95,
  turn: MILL.turn,
} as const;
export function addSails(b: Builder): void {
  b.place(0, 0, 0);
  for (let i = 0; i < 4; i++) {
    const turn = (i * Math.PI) / 2;
    b.shape(
      new THREE.BoxGeometry(0.09, 2.2, 0.06).translate(0, 1.1, 0).rotateZ(turn),
      COLORS.trunk,
    );
    b.shape(
      new THREE.BoxGeometry(0.46, 1.6, 0.03).translate(0.25, 1.35, 0).rotateZ(turn),
      i % 2 ? COLORS.yellow : COLORS.pink,
    );
  }
  b.ball(0.18, COLORS.white, 0, 0, 0.05);
}

/** Half the length of a bridge; its ends rest on the banks. */
const SPAN = RIVER.bank + 0.35;

export function addBridges(b: Builder): void {
  const edge = PLAN.roadHalfWidth + PLAN.sidewalk;
  for (const z of [...[4, 6, 7].map((node) => NODES[node]!.z), QUAY_Z]) {
    b.place(riverX(z), 0, z);
    for (const s of [-1, 1]) {
      // The side of the deck and a parapet on top of it.
      b.box(2 * SPAN, 0.32, 0.16, 0xe8b98a, 0, -0.24, s * (edge + 0.06));
      b.box(2 * SPAN, 0.07, 0.2, COLORS.cream, 0, 0.42, s * (edge + 0.06));
      for (let i = -4; i <= 4; i++) {
        const end = Math.abs(i) === 4;
        const w = end ? 0.24 : 0.1;
        b.box(
          w,
          end ? 0.62 : 0.36,
          w,
          COLORS.cream,
          (i / 4) * (SPAN - 0.1),
          0.07,
          s * (edge + 0.06),
        );
        if (end) b.ball(0.13, COLORS.yellow, (i / 4) * (SPAN - 0.1), 0.78, s * (edge + 0.06), 0);
      }
      b.box(2 * SPAN, 0.02, 0.5, COLORS.sidewalk, 0, HEIGHT.sidewalk - 0.03, s * (edge - 0.27));
    }
    // Underneath.
    b.box(2 * SPAN, 0.02, 2 * edge, COLORS.stone, 0, -0.24, 0);
  }

  // Railway bridges, ready for the rails.
  for (const z of [-46.8, -44, 22.9, 25.9]) {
    b.place(riverX(z), 0, z);
    const top = HEIGHT.country;
    b.box(2 * SPAN, 0.2, 1.9, 0xb9724a, 0, top - 0.21, 0);
    for (const s of [-1, 1]) {
      b.box(2 * SPAN, 0.09, 0.09, COLORS.red, 0, top - 0.02, s * 0.93);
      b.box(2 * SPAN, 0.09, 0.09, COLORS.red, 0, top + 0.42, s * 0.93);
      const n = 6;
      const step = (2 * SPAN - 0.1) / n;
      for (let i = 0; i <= n; i++) {
        const x = (i - n / 2) * step;
        b.box(0.08, 0.44, 0.08, COLORS.red, x, top, s * 0.93);
        if (i < n) {
          const up = i % 2 ? 1 : 0;
          b.bar(
            [x, top + 0.04 + up * 0.4, s * 0.93],
            [x + step, top + 0.44 - up * 0.4, s * 0.93],
            0.055,
            COLORS.red,
          );
        }
      }
    }
  }

  // A wooden footbridge, arched high enough for a boat.
  const z = 0.6;
  b.place(riverX(z), 0, z);
  const n = 14;
  const half = RIVER.bank + 0.5;
  const at = (i: number) => {
    const u = (i / n) * 2 - 1;
    return [u * half, HEIGHT.block + 0.75 * (1 - u * u)] as const;
  };
  for (let i = 0; i < n; i++) {
    const [x0, y0] = at(i);
    const [x1, y1] = at(i + 1);
    const slope = Math.atan2(y1 - y0, x1 - x0);
    b.shape(
      new THREE.BoxGeometry(Math.hypot(x1 - x0, y1 - y0) * 0.9, 0.07, 1.05).rotateZ(slope),
      i % 2 ? 0xe0a870 : COLORS.wood,
      (x0 + x1) / 2,
      (y0 + y1) / 2,
      0,
    );
    for (const s of [-1, 1]) {
      b.bar([x0, y0 + 0.38, s * 0.5], [x1, y1 + 0.38, s * 0.5], 0.07, COLORS.red);
      if (i % 2 === 0) b.box(0.06, 0.4, 0.06, COLORS.red, x0, y0, s * 0.5);
    }
  }
}

export function addPlatform(b: Builder): void {
  const { x, z, width, depth, y } = PLATFORM;
  b.place(x, HEIGHT.country, z);
  const h = y - HEIGHT.country;
  b.box(width, h, depth, COLORS.stone, 0, 0, 0);
  b.box(width, 0.012, 0.12, COLORS.white, 0, h, depth / 2 - 0.14);
  for (const s of [-1, 1]) {
    // A light roof on two posts at each end.
    const px = s * 2.75;
    for (const dx of [-0.55, 0.55]) b.box(0.07, 1.05, 0.07, 0x2f8f83, px + dx, h, -0.1);
    b.box(1.7, 0.08, 0.85, 0x3fb3a4, px, h + 1.05, -0.05);
    b.box(1.72, 0.05, 0.12, COLORS.white, px, h + 1.03, 0.36);
  }
  b.place(x, 0, z);
  addBench(b, x - 1.3, y, z - 0.25);
  addBench(b, x + 1.3, y, z - 0.25);
  addBin(b, x + 0.5, y, z - 0.3);
}

/** A little pier by the boathouse. */
export function addPier(b: Builder): void {
  const z = 12.6;
  const bank = riverX(z) - RIVER.bank;
  b.place(bank, 0, z);
  b.box(1.3, 0.07, 0.8, COLORS.wood, -0.2, HEIGHT.block - 0.04, 0);
  for (let i = 0; i < 4; i++)
    b.box(0.03, 0.02, 0.8, COLORS.trunk, -0.7 + i * 0.32, HEIGHT.block + 0.03, 0);
  for (const s of [-1, 1]) b.box(0.1, 1.5, 0.1, COLORS.trunk, 0.4, -1.2, s * 0.36);
}
