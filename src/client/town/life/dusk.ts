import * as THREE from 'three';
import type { SpookyTown } from '../spooky.ts';
import { glowGeometry, glowMaterial } from '../glow.ts';
import type { Mood } from '../mood.ts';
import { GLOWS } from '../scenery/spooky.ts';
import { smoothstep } from './common.ts';

/** What is left of the light in the middle of the neighborhood: a violet evening. */
const EVENING = [0.74, 0.68, 0.88] as const;
const FADE = 4.5;

/**
 * It is always evening here, also by day. The camera never turns, so instead of other lights one sheet is enough
 * that darkens whatever was drawn behind it. Lanterns and candles shine on top of that.
 */
export function createDusk(
  { bounds }: SpookyTown,
  mood: Mood,
): {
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
  const fade = { value: 0 };
  shade.onBeforeCompile = (shader) => {
    shader.uniforms.fade = fade;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float fade;')
      .replace(
        '#include <color_vertex>',
        '#include <color_vertex>\nvColor.rgb = mix(vColor.rgb, vec3(1.0), fade);',
      );
  };
  const dark = new THREE.Mesh(sheet, shade);
  dark.renderOrder = 1;

  const discs = glowGeometry(GLOWS);
  const shine = glowMaterial();
  const lights = new THREE.Mesh(discs, shine);
  lights.renderOrder = 2;

  const object = new THREE.Group();
  object.add(dark, lights);
  return {
    object,
    update(time) {
      // At night it is no darker here than anywhere else.
      dark.visible = mood.dark < 0.99;
      fade.value = mood.dark;
      shine.opacity = 0.85 + Math.sin(time * 7) * 0.06 + Math.sin(time * 11.3) * 0.06;
    },
    dispose() {
      for (const item of [sheet, shade, discs, shine]) item.dispose();
    },
  };
}
