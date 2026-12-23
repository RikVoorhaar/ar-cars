import * as THREE from 'three';
import type { SpookyTown } from '../spooky.ts';
import { AZIMUTH, ELEVATION } from '../view.ts';
import { GLOWS } from '../scenery/spooky.ts';
import { smoothstep } from './common.ts';

/** What is left of the light in the middle of the neighborhood: a violet evening. */
const EVENING = [0.74, 0.68, 0.88] as const;
const FADE = 4.5;

/**
 * It is always evening here. The camera never turns, so instead of other lights one sheet is enough
 * that darkens whatever was drawn behind it. Lanterns and candles shine on top of that.
 */
export function createDusk({ bounds }: SpookyTown): {
  object: THREE.Object3D;
  update(time: number): void;
  dispose(): void;
} {
  const { minX, maxX, minZ, maxZ } = bounds;
  const [w, d] = [maxX - minX, maxZ - minZ];
  const sheet = new THREE.PlaneGeometry(w, d, 28, 22)
    .rotateX(-Math.PI / 2)
    .translate((minX + maxX) / 2, 0, (minZ + maxZ) / 2);
  const position = sheet.getAttribute('position');
  const colors = new Float32Array(position.count * 3);
  const color = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    const [x, z] = [position.getX(i), position.getZ(i)];
    const dark =
      smoothstep(Math.min(x - minX, maxX - x) / FADE) *
      smoothstep(Math.min(z - minZ, maxZ - z) / FADE);
    const [r, g, b] = EVENING.map((v) => 1 - (1 - v) * dark) as [number, number, number];
    color.setRGB(r, g, b, THREE.SRGBColorSpace).toArray(colors, i * 3);
  }
  sheet.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const shade = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    blending: THREE.MultiplyBlending,
    premultipliedAlpha: true,
    depthTest: false,
    depthWrite: false,
  });
  const dark = new THREE.Mesh(sheet, shade);
  dark.renderOrder = 1;

  // Soft discs that face the camera, a little in front of what they shine from.
  const SIDES = 16;
  const spots: number[] = [];
  const tints: number[] = [];
  const indices: number[] = [];
  const facing = new THREE.Vector3(
    Math.cos(AZIMUTH) * Math.cos(ELEVATION),
    Math.sin(ELEVATION),
    Math.sin(AZIMUTH) * Math.cos(ELEVATION),
  );
  const right = new THREE.Vector3(0, 1, 0).cross(facing).normalize();
  const up = facing.clone().cross(right);
  const at = new THREE.Vector3();
  const RINGS = 5;
  for (const { x, y, z, r } of GLOWS) {
    const middle = new THREE.Vector3(x, y, z).addScaledVector(facing, r * 0.9);
    const first = spots.length / 3;
    for (let k = 0; k <= RINGS; k++) {
      const light = 0.42 * (1 - k / RINGS) ** 2;
      color.setRGB(light, light * 0.66, light * 0.3, THREE.SRGBColorSpace);
      for (let i = 0; i < SIDES; i++) {
        const a = (i / SIDES) * Math.PI * 2;
        at.copy(middle)
          .addScaledVector(right, (Math.cos(a) * r * k) / RINGS)
          .addScaledVector(up, (Math.sin(a) * r * k) / RINGS);
        spots.push(...at.toArray());
        tints.push(color.r, color.g, color.b);
        if (k === RINGS) continue;
        const [p, q] = [first + k * SIDES + i, first + k * SIDES + ((i + 1) % SIDES)];
        indices.push(p, p + SIDES, q, q, p + SIDES, q + SIDES);
      }
    }
  }
  const discs = new THREE.BufferGeometry();
  discs.setAttribute('position', new THREE.Float32BufferAttribute(spots, 3));
  discs.setAttribute('color', new THREE.Float32BufferAttribute(tints, 3));
  discs.setIndex(indices);
  const shine = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const lights = new THREE.Mesh(discs, shine);
  lights.renderOrder = 2;

  const object = new THREE.Group();
  object.add(dark, lights);
  return {
    object,
    update(time) {
      shine.opacity = 0.85 + Math.sin(time * 7) * 0.06 + Math.sin(time * 11.3) * 0.06;
    },
    dispose() {
      for (const item of [sheet, shade, discs, shine]) item.dispose();
    },
  };
}
