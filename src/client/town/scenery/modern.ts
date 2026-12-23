import * as THREE from 'three';
import type { Building } from '../layout.ts';
import type { Builder } from './builder.ts';
import { door, pane } from './buildings.ts';
import { COLORS, FLOWERS, nth } from './colors.ts';

/** Buildings of the harbor and of the new quarter; like the others, the front is towards +z. */

/** A brick warehouse with shutters and a hoist under its gable. */
export function addWarehouse(b: Builder, building: Building): void {
  const { width: w, depth: d, height: h } = building;
  const brick = 0xc4674f;
  b.box(w, h, d, brick, 0, 0, 0);
  const side = new THREE.Shape()
    .moveTo(-w / 2, 0)
    .lineTo(w / 2, 0)
    .lineTo(0, 0.95)
    .closePath();
  const front = new THREE.ExtrudeGeometry(side, { depth: d, bevelEnabled: false });
  b.shape(front, brick, 0, h, -d / 2);
  for (const s of [-1, 1]) {
    const slope = Math.atan2(0.95, w / 2);
    const g = new THREE.BoxGeometry(Math.hypot(0.95, w / 2) + 0.14, 0.09, d + 0.2);
    b.shape(g.rotateZ(-s * slope), 0x5b6b7f, (s * w) / 4, h + 0.51, 0);
  }
  b.box(w + 0.04, 0.09, d + 0.04, COLORS.cream, 0, h * 0.5, 0);
  for (const x of [-0.85, 0.85])
    for (const y of [0.35, h * 0.5 + 0.28]) {
      pane(b, building, 0, x, y, 0.3, 0.42);
      for (const s of [-1, 1])
        b.box(0.13, 0.46, 0.08, COLORS.teal, x + s * 0.25, y - 0.02, d / 2 + 0.02);
    }
  for (const y of [0, h * 0.5 + 0.12]) b.box(0.62, 0.72, 0.08, 0x8a4a35, 0, y, d / 2);
  // The hoist lifts a crate.
  b.box(0.1, 0.1, 0.75, COLORS.trunk, 0, h + 0.55, d / 2 + 0.2);
  b.box(0.025, 1.35, 0.025, COLORS.dark, 0, h - 0.8, d / 2 + 0.5);
  b.box(0.36, 0.32, 0.32, COLORS.wood, 0, h - 1.1, d / 2 + 0.5);
  for (const s of [-1, 1] as const) {
    pane(b, building, s, -0.4, 0.4, 0.34, 0.42);
    pane(b, building, s, 0.4, 0.4, 0.34, 0.42);
    pane(b, building, s, 0, h * 0.5 + 0.3, 0.4, 0.42);
  }
}

/** The engine shed: two tracks run in through its big doors. */
export function addShed(b: Builder, building: Building): void {
  const { width: w, depth: d, height: h } = building;
  const brick = 0xd9825b;
  b.box(w, h, d - 0.1, brick, 0, 0, -0.05);
  for (const s of [-1, 1]) {
    // One roof over each track, with a skylight.
    const x = (s * w) / 4;
    const end = new THREE.Shape()
      .moveTo(-w / 4, 0)
      .lineTo(w / 4, 0)
      .lineTo(0, 0.75)
      .closePath();
    b.shape(new THREE.ExtrudeGeometry(end, { depth: d, bevelEnabled: false }), brick, x, h, -d / 2);
    for (const k of [-1, 1]) {
      const slope = Math.atan2(0.75, w / 4);
      const g = new THREE.BoxGeometry(Math.hypot(0.75, w / 4) + 0.08, 0.09, d + 0.2);
      b.shape(g.rotateZ(-k * slope), 0x4e6e8e, x + (k * w) / 8, h + 0.41, 0);
      const glass = new THREE.BoxGeometry(0.5, 0.05, d - 1).rotateZ(-k * slope);
      b.shape(glass, COLORS.glass, x + (k * w) / 8 + k * 0.03, h + 0.47, 0);
    }
    b.box(1.3, 1.6, 0.06, COLORS.dark, s * 0.875, 0, d / 2 - 0.06);
    b.box(1.5, 0.14, 0.14, COLORS.cream, s * 0.875, 1.58, d / 2);
    // The doors stand open.
    for (const k of [-1, 1])
      b.box(0.07, 1.55, 0.34, 0x2f8f83, s * 0.875 + k * (k * s > 0 ? 0.7 : 0.66), 0, d / 2 + 0.08);
    b.ball(0.17, 0xffe066, x, h + 0.3, d / 2 + 0.02, 0);
  }
  for (const z of [-1.2, 0, 1.2]) pane(b, building, 1, z, 0.5, 0.6, 0.7);
  for (const z of [-1.2, 0.3]) {
    b.cone(0.16, 0.13, 0.55, 0xb65f48, 0, h + 0.3, z, 8);
    b.cone(0.21, 0.21, 0.1, COLORS.dark, 0, h + 0.82, z, 8);
  }
}

/** An office of glass that gets smaller towards the top, with trees on its terraces. */
export function addGlasshouse(b: Builder, building: Building): void {
  const { width: w, depth: d, height: h } = building;
  const steps = [
    [w, d, 0, h * 0.42],
    [w - 0.6, d - 0.5, h * 0.42, h * 0.33],
    [w - 1.2, d - 1, h * 0.75, h * 0.25],
  ] as const;
  for (const [i, [sw, sd, y, sh]] of steps.entries()) {
    const x = -(w - sw) / 2;
    const z = -(d - sd) / 2;
    b.box(sw - 0.1, sh - 0.05, sd - 0.1, [0x9fe0f5, 0xb7ecfa, 0xcdf4ff][i]!, x, y, z);
    const floors = Math.round(sh / 0.55);
    for (let k = 1; k <= floors; k++)
      b.box(sw, 0.13, sd, COLORS.white, x, y + (k * sh) / floors - 0.13, z);
    const n = Math.round(sw / 0.6);
    for (let k = 0; k <= n; k++)
      b.box(0.06, sh, 0.05, 0x5aa9d6, x + (k / n - 0.5) * (sw - 0.08), y, z + sd / 2 - 0.02);
    for (let k = 0; k <= 3; k++)
      b.box(0.05, sh, 0.06, 0x5aa9d6, x + sw / 2 - 0.02, y, z + (k / 3 - 0.5) * (sd - 0.08));
    if (i === 2) break;
    const top = y + sh;
    b.ball(0.25, 0x6cc644, w / 2 - 0.35 - i * 0.55, top + 0.2, 0.35, 0);
    b.ball(0.22, 0x3fae5c, w / 2 - 0.4 - i * 0.55, top + 0.18, -0.35, 0);
    b.ball(0.2, 0x8ccf3f, -0.3 - i * 0.4, top + 0.16, d / 2 - 0.3 - i * 0.5, 0);
  }
  b.box(0.8, 0.5, 0.12, COLORS.dark, 0, 0.02, d / 2);
  b.box(1.1, 0.08, 0.5, COLORS.orange, 0, 0.58, d / 2 + 0.2);
}

/** A round tower wrapped in colored rings, with a garden on top. */
export function addRoundTower(b: Builder, building: Building): void {
  const { width: w, height: h } = building;
  const r = w / 2;
  b.cone(r - 0.12, r - 0.12, h - 0.05, 0xbfeeff, 0, 0, 0, 18);
  const colors = [0xff8a5c, 0xffc94d, 0x7ed3a1, 0x6fc3ff, 0xb79bf0];
  const floors = colors.length;
  for (let i = 0; i < floors; i++)
    b.cone(r, r, 0.34, colors[i]!, 0, ((i + 1) * h) / floors - 0.34, 0, 18);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    b.box(0.08, h, 0.08, COLORS.white, Math.cos(a) * (r - 0.08), 0, Math.sin(a) * (r - 0.08), -a);
  }
  b.cone(r - 0.2, r - 0.2, 0.05, COLORS.hedge, 0, h, 0, 18);
  b.ball(0.36, 0x6cc644, -0.4, h + 0.35, -0.35);
  b.ball(0.26, 0x3fae5c, 0.5, h + 0.26, -0.4, 0);
  for (let i = 0; i < 7; i++) {
    const a = 0.2 + i * 0.35;
    b.gem(0.11, nth(FLOWERS, i), Math.cos(a) * (r - 0.4), h + 0.05, Math.sin(a) * (r - 0.4));
  }
  b.box(0.7, 0.55, 0.3, COLORS.white, 0, 0, r - 0.1);
  b.box(0.5, 0.46, 0.36, COLORS.dark, 0, 0, r - 0.1);
}

/** Homes with colored balconies all over. */
export function addBalconies(b: Builder, building: Building): void {
  const { width: w, depth: d, height: h } = building;
  b.box(w, h, d, 0xfdf3e3, 0, 0, 0);
  b.box(w + 0.12, 0.12, d + 0.12, 0x59627a, 0, h, 0);
  const colors = [COLORS.pink, COLORS.yellow, COLORS.teal, COLORS.orange, COLORS.blue];
  const floors = 4;
  const high = h / floors;
  for (let f = 0; f < floors; f++) {
    for (const [i, x] of [-0.85, 0, 0.85].entries()) {
      if (f === 0 && i === 1) continue;
      pane(b, building, 0, x, f * high + 0.2, 0.5, 0.42, COLORS.white, 0x9fd6ee);
      if (f === 0 || (f + i) % 2) continue;
      b.box(0.72, 0.28, 0.3, nth(colors, f * 2 + i), x, f * high + 0.06, d / 2 + 0.16);
      b.gem(0.1, nth(FLOWERS, f + i), x - 0.18, f * high + 0.34, d / 2 + 0.2);
      b.gem(0.1, nth(FLOWERS, f + i + 2), x + 0.16, f * high + 0.34, d / 2 + 0.2);
    }
    for (const [i, z] of [-0.6, 0.55].entries()) {
      pane(b, building, 1, z, f * high + 0.2, 0.46, 0.42, COLORS.white, 0x9fd6ee);
      if (f > 0 && (f + i) % 2)
        b.box(0.3, 0.28, 0.66, nth(colors, f + i + 1), w / 2 + 0.16, f * high + 0.06, z);
    }
  }
  door(b, building, 0, COLORS.teal, 0.46, 0.6);
  // Solar panels.
  for (const x of [-0.8, 0, 0.8]) {
    const g = new THREE.BoxGeometry(0.62, 0.04, 0.8).rotateX(0.45);
    b.shape(g, 0x35558c, x, h + 0.34, 0.1);
  }
}

/** A market hall under a zigzag of glass. */
export function addMarket(b: Builder, building: Building): void {
  const { width: w, depth: d, height: h } = building;
  b.box(w, h, d, 0xffe2a6, 0, 0, 0);
  b.box(w + 0.02, 0.25, d + 0.02, COLORS.teal, 0, 0, 0);
  const n = 5;
  const wide = w / n;
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * wide;
    const saw = new THREE.Shape()
      .moveTo(-wide / 2, 0)
      .lineTo(wide / 2, 0)
      .lineTo(wide / 2, 0.55)
      .closePath();
    const g = new THREE.ExtrudeGeometry(saw, { depth: d + 0.16, bevelEnabled: false });
    b.shape(g, i % 2 ? COLORS.orange : COLORS.red, x, h, -d / 2 - 0.08);
    b.box(0.05, 0.42, d - 0.3, COLORS.glass, x + wide / 2, h + 0.06, 0);
    // Stalls in the open front.
    b.box(wide - 0.14, 0.92, 0.06, 0x9c6b46, x, 0.05, d / 2);
    b.box(wide - 0.16, 0.34, 0.3, COLORS.wood, x, 0, d / 2 + 0.12);
    for (let k = 0; k < 3; k++)
      b.ball(
        0.1,
        nth([0xf23f4b, 0xffd23f, 0x6cc644, 0xff9248, 0x9b5de5], i + (k % 2)),
        x + (k - 1) * 0.2,
        0.39,
        d / 2 + 0.14,
        0,
      );
    const awning = new THREE.BoxGeometry(wide, 0.05, 0.45).rotateX(0.35);
    b.shape(awning, i % 2 ? COLORS.white : COLORS.teal, x, 1.06, d / 2 + 0.2);
  }
  for (const z of [-0.8, 0, 0.8]) pane(b, building, 1, z, 0.4, 0.55, 0.6);
}

/** A museum under a dome, with columns in front. */
export function addMuseum(b: Builder, building: Building): void {
  const { width: w, depth: d, height: h } = building;
  b.box(w, h, d, 0xf4ecfb, 0, 0, 0);
  b.box(w + 0.16, 0.14, d + 0.16, COLORS.purple, 0, h, 0);
  b.cone(0.98, 0.98, 0.25, 0xf4ecfb, 0, h + 0.14, -0.1, 16);
  const dome = new THREE.SphereGeometry(0.95, 16, 5, 0, Math.PI * 2, 0, Math.PI / 2);
  b.shape(dome, 0x7ed3c4, 0, h + 0.39, -0.1);
  b.ball(0.13, COLORS.yellow, 0, h + 1.42, -0.1, 0);
  for (const x of [-1, -0.5, 0.5, 1])
    b.cone(0.09, 0.08, h - 0.1, COLORS.white, x, 0, d / 2 + 0.2, 7);
  b.box(w, 0.12, 0.5, 0xf4ecfb, 0, h - 0.1, d / 2 + 0.16);
  b.box(w, 0.1, 0.55, COLORS.stone, 0, 0, d / 2 + 0.2);
  b.box(0.6, 0.85, 0.06, COLORS.purple, 0, 0.05, d / 2);
  for (const z of [-0.7, 0.1, 0.8]) pane(b, building, 1, z, 0.35, 0.4, 0.6);
}

/** A little café with a giant cup on its roof. */
export function addCafe(b: Builder, building: Building): void {
  const { width: w, depth: d, height: h } = building;
  b.box(w, h, d, 0xbdeedd, 0, 0, 0);
  b.box(w + 0.16, 0.12, d + 0.16, COLORS.pink, 0, h, 0);
  pane(b, building, 0, -0.45, 0.24, 1.3, 0.55);
  door(b, building, 0.85, COLORS.pink);
  for (const s of [-1, 1] as const) pane(b, building, s, 0, 0.3, 0.7, 0.45);
  const y = h + 0.12;
  b.cone(0.5, 0.5, 0.06, COLORS.white, 0, y, 0, 14);
  b.cone(0.24, 0.4, 0.5, COLORS.white, 0, y + 0.06, 0, 14);
  b.cone(0.34, 0.34, 0.02, 0x8a5533, 0, y + 0.55, 0, 14);
  b.shape(new THREE.TorusGeometry(0.15, 0.045, 4, 9), COLORS.white, 0.42, y + 0.32, 0);
  b.ball(0.12, 0xfff3dc, -0.05, y + 0.6, 0.05, 0);
}

/** Wooden homes with grass and flowers on a sloping roof. */
export function addGreenRoof(b: Builder, building: Building): void {
  const { width: w, depth: d, height: h, look } = building;
  const wall = nth([0xffb86b, 0xf7f3ea, 0x8ecae6, 0xffd6a5, 0xe98a7b], look);
  b.box(w, h, d, wall, 0, 0, 0);
  for (let i = 1; i < 4; i++) b.box(0.03, h, d + 0.02, 0xffffff, (i / 4 - 0.5) * w, 0, 0);
  const wedge = new THREE.Shape()
    .moveTo(-d / 2 - 0.12, 0)
    .lineTo(d / 2 + 0.12, 0)
    .lineTo(-d / 2 - 0.12, 0.6)
    .closePath();
  const roof = new THREE.ExtrudeGeometry(wedge, { depth: w + 0.2, bevelEnabled: false });
  // The shape's x becomes depth, its extrusion the width.
  roof.translate(0, 0, -(w + 0.2) / 2).rotateY(-Math.PI / 2);
  b.shape(roof, 0x7fc957, 0, h, 0);
  for (let i = 0; i < 6; i++) {
    const v = ((i * 0.37) % 1) - 0.5;
    b.gem(0.09, nth(FLOWERS, i + look), (i / 5 - 0.5) * (w - 0.3), h + 0.3 - v * 0.5, v * d * 0.8);
  }
  const floors = h > 1.8 ? 2 : 1;
  for (let f = 0; f < floors; f++) {
    const y = 0.42 + f * 0.95;
    pane(b, building, 0, w * 0.22, y, 0.7, 0.48);
    if (f) pane(b, building, 0, -w * 0.25, y, 0.4, 0.48);
    for (const s of [-1, 1] as const) pane(b, building, s, 0, y, 0.6, 0.48);
  }
  door(b, building, -w * 0.25, nth([COLORS.teal, COLORS.orange, COLORS.red], look), 0.4, 0.7);
}
