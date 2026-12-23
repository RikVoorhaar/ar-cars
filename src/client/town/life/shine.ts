import * as THREE from 'three';
import { glowGeometry } from '../glow.ts';
import type { World } from './common.ts';
import { sculpt, type Sculpt } from './sculpt.ts';
import type { Part } from './stage.ts';

/** Shapes made of light, only for parts of the glowing stage. */
const WHITE = 0xffe2a0;
const RED = 0xff3a2e;

const light = (geometry: THREE.BufferGeometry, facing = false): Sculpt => {
  const s = sculpt();
  if (!geometry.getAttribute('normal'))
    geometry.setAttribute(
      'normal',
      new THREE.BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 3), 3),
    );
  geometry.userData.facing = facing;
  s.parts.push(geometry);
  return s;
};

/** A soft disc that faces the camera, however its part turns. */
export const halo = (r: number, color = 0xffa850, strength = 0.5): Sculpt =>
  light(glowGeometry([{ x: 0, y: 0, z: 0, r, color }], strength), true);

/** Many small discs around one point, for fireworks. They shrink and turn with their part. */
export function sparks(points: readonly THREE.Vector3[], r: number, colors: readonly number[]) {
  return light(
    glowGeometry(
      points.map(({ x, y, z }, i) => ({ x, y, z, r, color: colors[i % colors.length] })),
      1,
    ),
  );
}

/** A beam on the ground from the origin towards +z, `width` wide where it ends. */
export function beam(
  length: number,
  from: number,
  width: number,
  color = WHITE,
  strength = 0.7,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const c = new THREE.Color(color);
  const STEPS = 5;
  for (let i = 0; i <= STEPS; i++) {
    const t = i / STEPS;
    const half = (from + (width - from) * t) / 2;
    const bright = strength * (1 - t) ** 1.4 * Math.min(1, 0.35 + t * 4);
    for (const side of [-1, 0, 1]) {
      positions.push(side * half, 0, t * length);
      const b = side ? 0 : bright;
      colors.push(c.r * b, c.g * b, c.b * b);
    }
    const at = i * 3;
    if (i < STEPS)
      for (const k of [0, 1])
        indices.push(at + k, at + k + 1, at + k + 3, at + k + 1, at + k + 4, at + k + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  return g;
}
export const torch = (): Sculpt => light(beam(1.5, 0.15, 0.95, WHITE, 0.75));
export const beacon = (length: number): Sculpt => light(beam(length, 0.35, 3.2, 0xfff0c0, 0.6));

export interface Lamps {
  /** Where the nose is, along its z. */
  front: number;
  width?: number;
  /** Height of the lamps, and of the light on the ground. */
  y?: number;
  low?: number;
  reach?: number;
}
/** Headlights: a beam on the ground and a bright spot on each side. */
export function headlights(world: World, parent: Part, lamps: Lamps): void {
  const { front, width = 0.8, y = 0.5, low = 0.02, reach = 3 } = lamps;
  world.glow.part(light(beam(reach, width * 0.7, width * 2)), { parent }).at(0, low, front);
  for (const side of [-1, 1])
    world.glow.part(halo(0.26, WHITE, 0.75), { parent }).at(side * width * 0.3, y, front + 0.05);
}
/** Two red lights; `back` is where the tail is, along its z. */
export function tailLights(world: World, parent: Part, back: number, width = 0.8, y = 0.5): void {
  for (const side of [-1, 1])
    world.glow.part(halo(0.2, RED, 0.8), { parent }).at(side * width * 0.32, y, back - 0.03);
}
/** A lamp somewhere, for whatever has no headlights. */
export const lantern = (world: World, parent: Part | null, r = 0.5, color?: number): Part =>
  world.glow.part(halo(r, color), { parent });
