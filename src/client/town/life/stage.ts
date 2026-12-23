import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { addTint, createTintUniforms, guessKind, type TintUniforms } from '../tint.ts';
import { glowMaterial } from '../glow.ts';
import type { Sculpt } from './sculpt.ts';

/**
 * Hundreds of separately moving toy parts in two draw calls: all shapes are merged into one
 * geometry, every vertex knows which part it belongs to, and the vertex shader looks up that
 * part's matrix and tint in a small texture that is refreshed every frame.
 */
const TEXELS = 4;
const WIDTH = 64 * TEXELS;

export class Part {
  x = 0;
  y = 0;
  z = 0;
  /** Heading, then pitch, then roll: ry, rx, rz. Things look towards +z. */
  rx = 0;
  ry = 0;
  rz = 0;
  sx = 1;
  sy = 1;
  sz = 1;
  visible = true;
  /** Multiplies the color; above 1 glows a little. */
  red = 1;
  green = 1;
  blue = 1;
  /** World matrix, three rows of four. */
  readonly world = new Float32Array(12);
  /** Never moves again after its first frame. */
  still = false;
  /** Has no seasons, and no snow on it, although it stands still. */
  bare = false;
  settled = false;
  shown = true;

  constructor(
    readonly parent: Part | null,
    readonly slot: number,
  ) {}

  at(x: number, y: number, z: number): this {
    this.x = x;
    this.y = y;
    this.z = z;
    return this;
  }
  turn(rx: number, ry: number, rz: number): this {
    this.rx = rx;
    this.ry = ry;
    this.rz = rz;
    return this;
  }
  scale(s: number): this {
    this.sx = this.sy = this.sz = s;
    return this;
  }
  /** For things that stay where they are; saves work. Only below other fixed parts. */
  fix(): this {
    this.still = true;
    return this;
  }
  /** Like `fix`, for what is kept free of snow. */
  clear(): this {
    this.bare = true;
    return this.fix();
  }
  tint(color: number, brightness = 1): this {
    scratch.set(color);
    this.red = scratch.r * brightness;
    this.green = scratch.g * brightness;
    this.blue = scratch.b * brightness;
    return this;
  }

  /** World position of a point given in this part's own coordinates, as of the last frame. */
  locate(out: THREE.Vector3, x = 0, y = 0, z = 0): THREE.Vector3 {
    const w = this.world;
    return out.set(
      w[0]! * x + w[1]! * y + w[2]! * z + w[3]!,
      w[4]! * x + w[5]! * y + w[6]! * z + w[7]!,
      w[8]! * x + w[9]! * y + w[10]! * z + w[11]!,
    );
  }

  refresh(): void {
    const { rx, ry, rz, sx, sy, sz, world: w } = this;
    const cx = Math.cos(rx);
    const snx = Math.sin(rx);
    const cy = Math.cos(ry);
    const sny = Math.sin(ry);
    const cz = Math.cos(rz);
    const snz = Math.sin(rz);
    // Ry * Rx * Rz * S
    const a00 = (cy * cz + sny * snx * snz) * sx;
    const a01 = (-cy * snz + sny * snx * cz) * sy;
    const a02 = sny * cx * sz;
    const a10 = cx * snz * sx;
    const a11 = cx * cz * sy;
    const a12 = -snx * sz;
    const a20 = (-sny * cz + cy * snx * snz) * sx;
    const a21 = (sny * snz + cy * snx * cz) * sy;
    const a22 = cy * cx * sz;
    const { x, y, z } = this;
    if (!this.parent) {
      w[0] = a00;
      w[1] = a01;
      w[2] = a02;
      w[3] = x;
      w[4] = a10;
      w[5] = a11;
      w[6] = a12;
      w[7] = y;
      w[8] = a20;
      w[9] = a21;
      w[10] = a22;
      w[11] = z;
      return;
    }
    const p = this.parent.world;
    for (let r = 0; r < 12; r += 4) {
      const p0 = p[r]!;
      const p1 = p[r + 1]!;
      const p2 = p[r + 2]!;
      w[r] = p0 * a00 + p1 * a10 + p2 * a20;
      w[r + 1] = p0 * a01 + p1 * a11 + p2 * a21;
      w[r + 2] = p0 * a02 + p1 * a12 + p2 * a22;
      w[r + 3] = p0 * x + p1 * y + p2 * z + p[r + 3]!;
    }
  }
}

const scratch = new THREE.Color();

/** A copy with only what the shaders need, that knows its part. */
function partGeometry(source: THREE.BufferGeometry, slot: number): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  const count = source.getAttribute('position').count;
  geometry.setIndex(source.index!.clone());
  geometry.setAttribute('position', source.getAttribute('position').clone());
  geometry.setAttribute('normal', source.getAttribute('normal').clone());
  geometry.setAttribute(
    'color',
    source.getAttribute('color')?.clone() ??
      new THREE.BufferAttribute(new Float32Array(count * 3), 3),
  );
  const colors = geometry.getAttribute('color');
  const looks = new Uint8Array(count * 4);
  for (let i = 0; i < count; i++) {
    looks[i * 4] = source.userData.facing
      ? 100
      : guessKind(scratch.fromBufferAttribute(colors, i).getHex());
    looks[i * 4 + 1] = (slot * 97) % 256;
  }
  geometry.setAttribute('look', new THREE.BufferAttribute(looks, 4));
  geometry.setAttribute('part', new THREE.BufferAttribute(new Float32Array(count).fill(slot), 1));
  return geometry;
}

const triangles = (geometries: readonly THREE.BufferGeometry[]) =>
  geometries.reduce((sum, g) => sum + g.index!.count / 3, 0);

const LOOKUP = /* glsl */ `
attribute float part;
uniform highp sampler2D partData;
uniform float grown;
mat4 partMatrix;
vec3 partTint;
float partStill;
void readPart() {
  int i = int(part + 0.5) * ${TEXELS};
  ivec2 at = ivec2(i % ${WIDTH}, i / ${WIDTH});
  vec4 r0 = texelFetch(partData, at, 0);
  vec4 r1 = texelFetch(partData, at + ivec2(1, 0), 0);
  vec4 r2 = texelFetch(partData, at + ivec2(2, 0), 0);
  vec4 r3 = texelFetch(partData, at + ivec2(3, 0), 0);
  partTint = r3.rgb;
  partStill = r3.a;
  partMatrix = transpose(mat4(r0, r1, r2, vec4(0.0, 0.0, 0.0, 1.0)));
}
`;

export interface PartOptions {
  parent?: Part | null;
  /**
   * Big shapes cast a shadow; leave it off for details and for anything hidden most of the time.
   * Coarse versions of the shape do this, or another shape if one is given here.
   */
  shadow?: boolean | Sculpt;
}

export class Stage {
  readonly object = new THREE.Group();
  readonly parts: Part[] = [];
  /** Drawn on the screen, and once more for the shadows. */
  triangles = 0;
  shadowTriangles = 0;
  private slots = 0;
  private shapes: { sculpt: Sculpt; slot: number; shadow: boolean | Sculpt }[] = [];
  private data = new Float32Array(0);
  private texture: THREE.DataTexture | null = null;
  private readonly trash: { dispose(): void }[] = [];

  /**
   * One that glows adds light to what is behind it, but only in the dark. `grown` goes from 0, when
   * all of it is hidden, to 1.
   */
  constructor(
    private readonly tint: TintUniforms = createTintUniforms(),
    private readonly glows = false,
    private readonly grown: { value: number } = { value: 1 },
  ) {}

  /** Without a shape it is only a handle to move its children by. Parents come before children. */
  part(shape: Sculpt | null, { parent = null, shadow = false }: PartOptions = {}): Part {
    const part = new Part(parent, shape ? this.slots++ : -1);
    if (shape) this.shapes.push({ sculpt: shape, slot: part.slot, shadow });
    this.parts.push(part);
    return part;
  }

  /**
   * Call once, after all parts exist. If none of them ever leaves a certain place, nothing is drawn
   * while that is out of view.
   */
  build(within?: THREE.Sphere): void {
    const height = Math.max(1, Math.ceil((this.slots * TEXELS) / WIDTH));
    this.data = new Float32Array(WIDTH * height * 4);
    const texture = new THREE.DataTexture(
      this.data,
      WIDTH,
      height,
      THREE.RGBAFormat,
      THREE.FloatType,
    );
    this.texture = texture;
    const inject = (shader: THREE.WebGLProgramParametersWithUniforms) => {
      shader.uniforms.partData = { value: texture };
      shader.uniforms.grown = this.grown;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${LOOKUP}`)
        .replace('#include <uv_vertex>', 'readPart();\n#include <uv_vertex>')
        .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb *= partTint;')
        .replace(
          '#include <beginnormal_vertex>',
          '#include <beginnormal_vertex>\nobjectNormal = mat3(partMatrix) * objectNormal;',
        )
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n' +
            // A soft disc of light faces the camera as it was made, whatever way its part turns.
            (glows
              ? 'transformed = look.x > 99.0 ? partMatrix[3].xyz + transformed * length(partMatrix[0].xyz) : (partMatrix * vec4(transformed, 1.0)).xyz;'
              : 'transformed = (partMatrix * vec4(transformed, 1.0)).xyz;') +
            '\ntransformed = mix(partMatrix[3].xyz, transformed, grown);',
        );
    };
    const { glows, tint } = this;
    const material = glows
      ? glowMaterial()
      : new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    material.onBeforeCompile = (shader) => {
      // Only what never moves has a season: grass, trees and roofs, but no green frogs.
      if (!glows) addTint(shader, tint, 'partStill', '(partMatrix * vec4(position, 1.0)).xyz');
      else {
        shader.uniforms.tintDark = tint.tintDark;
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            '#include <common>\nuniform float tintDark;\nattribute vec4 look;',
          )
          .replace(
            '#include <color_vertex>',
            '#include <color_vertex>\nvColor.rgb *= smoothstep(0.3, 0.8, tintDark);',
          );
      }
      inject(shader);
    };
    material.customProgramCacheKey = () => (glows ? 'life-glow' : 'life-stage');
    const depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
    depth.onBeforeCompile = inject;
    depth.customProgramCacheKey = () => 'life-stage-depth';
    this.trash.push(texture, material, depth);

    // One mesh for shapes that are drawn and cast a shadow as they are, followed by the stand-ins,
    // which only the shadow pass gets to see. The other mesh is for everything else.
    const both: THREE.BufferGeometry[] = [];
    const stands: THREE.BufferGeometry[] = [];
    const plain: THREE.BufferGeometry[] = [];
    for (const { sculpt, slot, shadow } of this.shapes) {
      const shades = shadow === true ? sculpt.shades : shadow ? shadow.parts : [];
      const casts = new Set(shades);
      for (const source of sculpt.parts)
        (casts.has(source) ? both : plain).push(partGeometry(source, slot));
      const own = new Set(sculpt.parts);
      for (const source of shades) if (!own.has(source)) stands.push(partGeometry(source, slot));
      for (const g of [...sculpt.parts, ...sculpt.shades]) g.dispose();
    }
    const add = (geometries: THREE.BufferGeometry[]): THREE.Mesh | null => {
      if (geometries.length === 0) return null;
      const geometry = mergeGeometries(geometries);
      const mesh = new THREE.Mesh(geometry, material);
      // The parts are all over town, whatever the bounds of the merged shape say.
      mesh.frustumCulled = within !== undefined;
      if (within) geometry.boundingSphere = within;
      mesh.receiveShadow = !glows;
      if (glows) mesh.renderOrder = 2;
      mesh.matrixAutoUpdate = false;
      this.object.add(mesh);
      this.trash.push(geometry);
      return mesh;
    };
    const drawn = triangles(both);
    this.triangles = drawn + triangles(plain);
    this.shadowTriangles = drawn + triangles(stands);
    const casters = add([...both, ...stands]);
    if (casters) {
      const { geometry } = casters;
      casters.castShadow = true;
      casters.customDepthMaterial = depth;
      geometry.setDrawRange(0, drawn * 3);
      casters.onBeforeShadow = () => geometry.setDrawRange(0, Infinity);
      casters.onAfterShadow = () => geometry.setDrawRange(0, drawn * 3);
    }
    add(plain);
    this.shapes = [];
  }

  /** Works out where everything is and hands it to the graphics card. */
  update(): void {
    if (this.glows) {
      this.object.visible = this.tint.tintDark.value > 0.3;
      if (!this.object.visible) return;
    }
    if (this.grown.value === 0) {
      this.object.visible = false;
      return;
    }
    this.object.visible = true;
    const { data, parts } = this;
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i]!;
      const shown = part.visible && (part.parent === null || part.parent.shown);
      if (!shown) {
        if (part.shown || !part.settled) {
          part.shown = false;
          if (part.slot >= 0) {
            const at = part.slot * TEXELS * 4;
            data.fill(0, at, at + 12);
          }
        }
        part.settled = true;
        continue;
      }
      if (part.still && part.settled && part.shown) continue;
      part.shown = part.settled = true;
      part.refresh();
      if (part.slot < 0) continue;
      const at = part.slot * TEXELS * 4;
      const w = part.world;
      for (let k = 0; k < 12; k++) data[at + k] = w[k]!;
      data[at + 12] = part.red;
      data[at + 13] = part.green;
      data[at + 14] = part.blue;
      data[at + 15] = part.still && !part.bare ? 1 : 0;
    }
    if (this.texture) this.texture.needsUpdate = true;
  }

  dispose(): void {
    for (const item of this.trash) item.dispose();
    this.trash.length = 0;
    this.object.clear();
  }
}
