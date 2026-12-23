import * as THREE from 'three';
import { SEASONS, type Season } from '../../shared/climate.ts';
import { COLORS, FLOWERS, GRASS, LEAVES } from './scenery/colors.ts';

/**
 * The town is painted once, as on a summer day. What a surface is follows from its color: grass,
 * leaves, a window. The graphics card gives each of these the color of the season, puts snow on
 * whatever faces up, and lights the windows at night.
 */
export const KIND = {
  plain: 0,
  grass: 1,
  leavesA: 2,
  leavesB: 3,
  leavesC: 4,
  leavesD: 5,
  pine: 6,
  hedge: 7,
  flowers: 8,
  water: 9,
  /** Water that freezes over in winter. */
  pond: 10,
  /** Never has snow on it, such as streets. */
  clear: 16,
  /** Lights up at night: one window at a time, a whole wall of glass, a lamp. */
  window: 11,
  glassWall: 12,
  lamp: 13,
  /** Windows of trains and machines: all at once, wherever they go. */
  cabin: 14,
  /** Shines in its own color: stained glass, colored bulbs. */
  bulb: 15,
} as const;
export type Kind = (typeof KIND)[keyof typeof KIND];
/** Kinds with a color of their own in some season: all before this one. */
const PAINTED = 11;

/** The color it gets and how much of it; what is not here stays as it is. */
type Look = Partial<Record<Season, readonly [color: number, amount: number]>>;
const SNOWY = 0xf3f8ff;
const LOOKS: Record<number, Look> = {
  [KIND.grass]: { spring: [0xa2ea5c, 0.55], autumn: [0xc6a552, 0.82], winter: [SNOWY, 0.95] },
  // Two of the four kinds of trees blossom, and each has its own color in autumn.
  [KIND.leavesA]: { spring: [0x93e25c, 0.7], autumn: [0xe8642c, 0.95], winter: [0xc3d2d8, 0.9] },
  [KIND.leavesB]: { spring: [0xffaacd, 0.95], autumn: [0xf2a52c, 0.95], winter: [0xcfdbe0, 0.9] },
  [KIND.leavesC]: { spring: [0x7fdc58, 0.65], autumn: [0xc8432f, 0.95], winter: [0xb7c9d0, 0.9] },
  [KIND.leavesD]: { spring: [0xfff0f7, 0.95], autumn: [0xf7cf3a, 0.95], winter: [0xd5e0e4, 0.9] },
  [KIND.pine]: { winter: [0x4f9a80, 0.5] },
  [KIND.hedge]: { spring: [0x74d65c, 0.5], autumn: [0xa08a3e, 0.65], winter: [0x86ad98, 0.6] },
  [KIND.flowers]: { autumn: [0xb98448, 0.85], winter: [SNOWY, 1] },
  [KIND.pond]: { autumn: [0x4fa9d2, 0.5], winter: [0xd6edfb, 0.92] },
  [KIND.water]: { autumn: [0x4fa9d2, 0.5], winter: [0x8fd0ea, 0.6] },
};

const color = new THREE.Color();
const hsl = { h: 0, s: 0, l: 0 };
const kinds = new Map<number, Kind>();
const are = (kind: Kind, ...colors: number[]) => colors.forEach((c) => kinds.set(c, kind));
are(KIND.grass, GRASS, COLORS.grassLight, COLORS.grassDark, COLORS.hill, 0x79bd4c, 0x7fc957);
// The football pitch and the lawns of the zoo.
are(KIND.grass, 0x7ccf52, 0x8bdc60, 0x9bdc6c, 0x93d765, 0x6cc561, 0xa9d873, 0xd6dd84);
// Hedges, and what stays green all year: firs, palms, cacti and bamboo.
are(KIND.hedge, 0x4aa84e, 0x54b556, 0x5cbb5b);
are(KIND.pine, 0x3c9a5f, 0x49ac6c, 0x46b04e, 0x5cc45a, 0x4fae6a, 0x8fcf58, 0x79bd49, 0x58b84c);
are(KIND.leavesA, LEAVES[0]);
are(KIND.leavesB, LEAVES[1]);
are(KIND.leavesC, LEAVES[2]);
are(KIND.leavesD, LEAVES[3]);
are(KIND.pine, COLORS.pine);
are(KIND.hedge, COLORS.hedge, 0x63c266);
are(KIND.water, COLORS.water, COLORS.foam);
are(KIND.clear, COLORS.road, COLORS.marking, COLORS.sidewalk, 0x9b9fb0);
// The racing circuit with its bridge, and the pits.
are(KIND.clear, 0x5d6474, 0xb9c0cc);
are(KIND.window, COLORS.glass, 0x9fd6ee, 0xbfe8ff);
are(KIND.glassWall, 0xd6f3ff, 0xeafaff, 0xe6fbff, 0xe3f6ff, 0x9fe0f5, 0xb7ecfa, 0xcdf4ff, 0xbfeeff);
are(KIND.lamp, 0xfff3a8);
are(KIND.cabin, 0x2a3042, 0x232a3f, 0x8ed8ff);
are(KIND.pond, 0x4fb9ea, 0x6fd3f8);
/** Little colored lamps. By day they look like ordinary paint. */
export const BULBS = [0xfff2a9, 0xff5a64, 0xffd340, 0x45e08a, 0x4593ff, 0xff79c8] as const;
are(KIND.bulb, ...BULBS);

export const kindOf = (color: number): Kind => kinds.get(color) ?? KIND.plain;

/** The same for shapes that nobody made with the seasons in mind: whatever is green grows. */
export function guessKind(value: number): Kind {
  const known = kinds.get(value);
  if (known !== undefined) return known;
  color.set(value).getHSL(hsl);
  const degrees = hsl.h * 360;
  if (degrees < 72 || degrees > 146 || hsl.s < 0.25 || hsl.l < 0.2) return KIND.plain;
  if (hsl.l > 0.6) return KIND.grass;
  return ([KIND.leavesA, KIND.leavesC, KIND.leavesD] as const)[value % 3]!;
}
/** Flowers have the bright colors of toys, so only those who plant them know what they are. */
export const isFlowerColor = (color: number): boolean =>
  (FLOWERS as readonly number[]).includes(color);

export interface TintUniforms {
  tintLooks: { value: THREE.Vector4[] };
  tintSnow: { value: number };
  tintDark: { value: number };
}
export const createTintUniforms = (): TintUniforms => ({
  tintLooks: { value: Array.from({ length: PAINTED }, () => new THREE.Vector4()) },
  tintSnow: { value: 0 },
  tintDark: { value: 0 },
});

export function updateTint(
  uniforms: TintUniforms,
  { share, dark }: { share: Record<Season, number>; dark: number },
): void {
  uniforms.tintDark.value = dark;
  uniforms.tintSnow.value = share.winter;
  uniforms.tintLooks.value.forEach((look, kind) => {
    look.set(0, 0, 0, 0);
    for (const season of SEASONS) {
      const part = LOOKS[kind]?.[season];
      if (!part || share[season] === 0) continue;
      const amount = part[1] * share[season];
      color.set(part[0]);
      // Multiplied by its amount, so that several can be added up.
      look.x += color.r * amount;
      look.y += color.g * amount;
      look.z += color.b * amount;
      look.w += amount;
    }
  });
}

/**
 * Needs an attribute `look` with the kind, and a number from 0 to 255 that is the same for all of
 * one window. `flag` is GLSL for how much of all this applies, from 0 to 1.
 */
export function addTint(
  shader: THREE.WebGLProgramParametersWithUniforms,
  uniforms: TintUniforms,
  flag = '1.0',
  position = 'transformed',
): void {
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      /* glsl */ `#include <common>
attribute vec4 look;
uniform vec4 tintLooks[${PAINTED}];
uniform float tintDark;
varying float vSnowy;
varying vec2 vShine;
varying vec3 vSpot;`,
    )
    .replace(
      '#include <begin_vertex>',
      /* glsl */ `#include <begin_vertex>
{
  float applies = ${flag};
  int kind = int(look.x + 0.5);
  if (kind < ${PAINTED}) {
    vec4 paint = tintLooks[kind] * applies;
    vColor.rgb = vColor.rgb * (1.0 - paint.w) + paint.rgb;
  }
  vSnowy = kind == ${KIND.water} || kind == ${KIND.pond} || kind >= ${KIND.window} ? 0.0 : applies;
  float seed = look.y / 255.0;
  vShine = vec2(0.0);
  if (kind == ${KIND.window}) vShine.x = step(seed, 0.8) * smoothstep(seed * 0.7, seed * 0.7 + 0.2, tintDark);
  if (kind == ${KIND.lamp}) vShine.x = 1.5 * smoothstep(0.25, 0.6, tintDark);
  if (kind == ${KIND.cabin}) vShine.x = 0.85 * smoothstep(0.3, 0.7, tintDark);
  if (kind == ${KIND.bulb}) vShine = vec2(smoothstep(0.3, 0.7, tintDark), 0.3);
  if (kind == ${KIND.glassWall}) vShine.y = 1.0;
}`,
    )
    // The spot in the world, for walls of glass where every few steps is another room.
    .replace('#include <project_vertex>', `vSpot = ${position};\n#include <project_vertex>`);
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      /* glsl */ `#include <common>
uniform float tintSnow;
uniform float tintDark;
varying float vSnowy;
varying vec2 vShine;
varying vec3 vSpot;`,
    )
    .replace(
      '#include <normal_fragment_maps>',
      /* glsl */ `#include <normal_fragment_maps>
{
  float up = dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.88, 0.93, 1.0), 0.97 * tintSnow * vSnowy * smoothstep(0.3, 0.62, up));
  float shine = vShine.x;
  if (vShine.y > 0.5) {
    vec3 room = floor(vSpot * vec3(1.15, 1.35, 1.15) + 0.35);
    float lot = fract(sin(dot(room, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
    shine = step(lot, 0.6) * smoothstep(lot, lot + 0.25, tintDark) * step(up, 0.5);
  }
  vec3 light = vShine.y > 0.2 && vShine.y < 0.4 ? diffuseColor.rgb * 1.5 : vec3(1.0, 0.62, 0.2);
  totalEmissiveRadiance += shine * light;
  diffuseColor.rgb *= 1.0 - 0.6 * min(1.0, shine);
}`,
    );
}
