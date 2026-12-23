import * as THREE from 'three';
import { AZIMUTH, ELEVATION } from './view.ts';

/** A light in the dark, seen as a soft disc. */
export interface Glow {
  x: number;
  y: number;
  z: number;
  r: number;
  color?: number;
  /** Height of the ground that it shines on, for a pool of light below it. */
  floor?: number;
}
const CANDLE = 0xffa850;
/** Fewer corners for small ones: there are many of them. */
const detail = (r: number) => (r < 0.35 ? ([8, 3] as const) : ([14, 4] as const));

export const FACING = new THREE.Vector3(
  Math.cos(AZIMUTH) * Math.cos(ELEVATION),
  Math.sin(ELEVATION),
  Math.sin(AZIMUTH) * Math.cos(ELEVATION),
);
const RIGHT = new THREE.Vector3(0, 1, 0).cross(FACING).normalize();
const UP = FACING.clone().cross(RIGHT);
const EAST = new THREE.Vector3(1, 0, 0);
const SOUTH = new THREE.Vector3(0, 0, 1);

/** Soft discs that face the camera, which never turns, a little in front of what they shine from. */
export function glowGeometry(glows: readonly Glow[], strength = 0.42): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const color = new THREE.Color();
  const at = new THREE.Vector3();
  const disc = (
    middle: THREE.Vector3,
    r: number,
    tint: number,
    bright: number,
    right: THREE.Vector3,
    up: THREE.Vector3,
  ) => {
    const first = positions.length / 3;
    const [SIDES, RINGS] = detail(r);
    for (let k = 0; k <= RINGS; k++) {
      const light = bright * (1 - k / RINGS) ** 2;
      color.set(tint).convertLinearToSRGB().multiplyScalar(light).convertSRGBToLinear();
      for (let i = 0; i < SIDES; i++) {
        const a = (i / SIDES) * Math.PI * 2;
        at.copy(middle)
          .addScaledVector(right, (Math.cos(a) * r * k) / RINGS)
          .addScaledVector(up, (Math.sin(a) * r * k) / RINGS);
        positions.push(at.x, at.y, at.z);
        colors.push(color.r, color.g, color.b);
        if (k === RINGS) continue;
        const [p, q] = [first + k * SIDES + i, first + k * SIDES + ((i + 1) % SIDES)];
        indices.push(p, p + SIDES, q, q, p + SIDES, q + SIDES);
      }
    }
  };
  for (const { x, y, z, r, color: tint = CANDLE, floor } of glows) {
    disc(new THREE.Vector3(x, y, z).addScaledVector(FACING, r * 0.9), r, tint, strength, RIGHT, UP);
    if (floor !== undefined)
      disc(new THREE.Vector3(x, floor + 0.03, z), r * 1.5, tint, strength * 1.3, EAST, SOUTH);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  return geometry;
}

/** Light that is added to what is behind it. */
export const glowMaterial = (): THREE.MeshBasicMaterial =>
  new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
