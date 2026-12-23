import * as THREE from 'three';
import type { Building } from '../layout.ts';
import { KIND } from '../tint.ts';
import type { Builder } from './builder.ts';

const WALL = 0xfffaf0;
const TRIM = 0x2fae8a;
const GOLD = 0xffc83d;
const STONE = 0xd9c7b0;
const GLASS = 0xffd98a;

/** An onion: wide just above its foot, then hollow up to a sharp point. `r` is its widest. */
function onion(b: Builder, r: number, color: number, x: number, y: number, z: number): number {
  const profile: [number, number][] = [
    [0.68, 0],
    [0.92, 0.24],
    [1, 0.56],
    [0.93, 0.88],
    [0.68, 1.22],
    [0.38, 1.52],
    [0.17, 1.8],
    [0.05, 2.2],
  ];
  const points = profile.map(([w, h]) => new THREE.Vector2(w * r, h * r));
  // Too steep for snow, so the gold always shines.
  b.as(KIND.clear, () => b.shape(new THREE.LatheGeometry(points, 12), color, x, y, z));
  return y + 2.15 * r;
}

/** Three bars, the lowest one slanted. */
function cross(b: Builder, x: number, y: number, z: number, size: number): void {
  b.ball(0.09 * size, GOLD, x, y + 0.04 * size, z, 0);
  // Turned a quarter of the way to the camera, which sees it from between the front and the side.
  const c = Math.SQRT1_2;
  const bar = (width: number, high: number, slant = 0) =>
    b.bar(
      [x - c * width * size, y + (high + slant) * size, z + c * width * size],
      [x + c * width * size, y + (high - slant) * size, z - c * width * size],
      0.05 * size,
      GOLD,
    );
  b.bar([x, y, z], [x, y + 0.72 * size, z], 0.055 * size, GOLD);
  bar(0.1, 0.62);
  bar(0.2, 0.48);
  bar(0.12, 0.25, 0.05);
}

/** A white church with a big golden onion dome and four small ones in all colors. */
export function addOrthodox(b: Builder, { width: w, depth: d, height: h }: Building): void {
  const wall = 1.9;
  const half = w / 2;
  const front = d / 2;
  /** A window with a round top, facing +z or +x. */
  const arch = (
    side: 'z' | 'x',
    at: number,
    y: number,
    out: number,
    width: number,
    high: number,
    color = GLASS,
    off = 0,
  ) => {
    for (const [grow, up] of [
      [0.055, 0.012],
      [0, 0.026],
    ] as const) {
      const r = width / 2 + grow;
      const s = new THREE.Shape()
        .moveTo(-r, -grow)
        .lineTo(r, -grow)
        .lineTo(r, high - width / 2)
        .absarc(0, high - width / 2, r, 0, Math.PI)
        .closePath();
      const g = new THREE.ShapeGeometry(s, 4);
      const place = () =>
        side === 'z'
          ? b.shape(g, grow ? TRIM : color, at, y, out + up)
          : b.shape(g.rotateY(Math.PI / 2), grow ? TRIM : color, out + up, y, at + off);
      if (grow || color !== GLASS) place();
      else b.as(KIND.bulb, place);
    }
  };

  b.box(w + 0.3, 0.12, d + 0.3, STONE, 0, 0, 0);
  b.box(w, wall, d, WALL, 0, 0.1, 0);
  b.box(w + 0.08, 0.09, d + 0.08, TRIM, 0, wall * 0.52, 0);
  // Round gables all along the top of the walls, in place of a straight edge.
  const gable = (side: 'z' | 'x', at: number) => {
    const r = w / 6;
    for (const [size, color, thick] of [
      [r, TRIM, 0.1],
      [r * 0.76, WALL, 0.14],
    ] as const) {
      const half = new THREE.Shape().absarc(0, 0, size, 0, Math.PI).closePath();
      const g = new THREE.ExtrudeGeometry(half, {
        depth: thick,
        bevelEnabled: false,
        curveSegments: 8,
      }).translate(0, 0, -thick / 2);
      if (side === 'z') b.shape(g, color, at, wall + 0.1, front - 0.03);
      else b.shape(g.rotateY(Math.PI / 2), color, w / 2 - 0.03, wall + 0.1, at);
    }
  };
  for (const k of [-1, 0, 1]) {
    gable('z', (k * w) / 3);
    gable('x', (k * d) / 3);
  }
  // A low green roof that the towers stand on.
  const roof = new THREE.CylinderGeometry(0.62, Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4);
  b.shape(roof.scale(w - 0.1, 0.5, d - 0.1), TRIM, 0, wall + 0.35, 0);

  // Windows below, the door in the middle of the front with a little roof over it.
  for (const k of [-1, 1]) arch('z', (k * w) / 3, 1.15, front, 0.3, 0.62);
  for (const k of [-1, 0, 1]) {
    arch('x', (k * d) / 3, 1.15, half, 0.3, 0.62);
    arch('x', (k * d) / 3, 0.32, half, 0.24, 0.42);
  }
  for (const k of [-1, 1]) arch('z', (k * w) / 3, 0.32, front, 0.24, 0.42);
  b.box(1, 0.95, 0.42, WALL, 0, 0.1, front + 0.18);
  b.gable(1.2, 0.42, 0.62, TRIM, 0, 1.05, front + 0.18);
  arch('z', 0, 0.12, front + 0.39, 0.5, 0.78, 0xb9563f);
  b.box(1.3, 0.1, 0.5, STONE, 0, 0, front + 0.6);
  arch('z', 0, 1.62, front, 0.26, 0.4);

  /** A round tower with narrow windows, and its dome. */
  const tower = (x: number, z: number, r: number, foot: number, top: number, color: number) => {
    b.cone(r, r, top - foot, WALL, x, foot, z, 12);
    b.cone(r * 1.14, r * 1.14, 0.1, TRIM, x, top - 0.12, z, 12);
    b.as(KIND.bulb, () => {
      for (const a of [-0.5, 0, 0.5, 1, 1.5].map((k) => (k * Math.PI) / 2 / 1.01)) {
        const [sx, sz] = [Math.cos(a), Math.sin(a)];
        b.box(
          0.05,
          (top - foot) * 0.48,
          r * 0.3,
          GLASS,
          x + sx * r * 0.965,
          foot + (top - foot) * 0.24,
          z + sz * r * 0.965,
          -a,
        );
      }
    });
    const tip = onion(b, r * 1.32, color, x, top - 0.03, z);
    cross(b, x, tip, z, r * 1.5);
  };
  const out = w * 0.31;
  tower(-out, -out, 0.34, wall + 0.4, h * 0.6, 0x3d8bfd);
  tower(out, -out, 0.34, wall + 0.4, h * 0.6, 0xf2545b);
  tower(-out, out, 0.34, wall + 0.4, h * 0.6, 0x3ddc84);
  tower(out, out, 0.34, wall + 0.4, h * 0.6, 0x9b5de5);
  tower(0, 0, 0.62, wall + 0.6, h * 0.63, GOLD);
  b.glow(0, h * 0.55, 0.7, 1.3);
  b.glow(0, 0.95, front + 0.7, 0.7, undefined, 0.1);
}
