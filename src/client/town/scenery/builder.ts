import * as THREE from 'three';
import type { Glow } from '../glow.ts';
import type { Vec } from '../path.ts';
import { isFlowerColor, KIND, kindOf, type Kind } from '../tint.ts';

/**
 * Collects simple colored shapes into a few big meshes, one per part of the city, so that parts
 * out of view cost nothing. Corners are shared between faces: the material shades flat, normals
 * are only used to keep shadows from touching the surface that casts them.
 */
class Chunk {
  readonly positions: number[] = [];
  readonly normals: number[] = [];
  readonly colors: number[] = [];
  /** The kind of each corner and a number for all of its shape, see tint.ts. */
  readonly looks: number[] = [];
  readonly indices: number[] = [];

  build(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    const set = (name: string, values: number[]) =>
      geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, 3));
    set('position', this.positions);
    set('normal', this.normals);
    set('color', this.colors);
    geometry.setAttribute('look', new THREE.Uint8BufferAttribute(this.looks, 4));
    geometry.setIndex(this.indices);
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return geometry;
  }
}

/** Shared corners and triangles of a shape. */
interface Template {
  points: THREE.Vector3[];
  normals: THREE.Vector3[];
  indices: number[];
}

/** Joins equal corners. `keep` can drop triangles nobody will ever see, given their middle. */
function toTemplate(
  geometry: THREE.BufferGeometry,
  keep: (x: number, y: number, z: number, normal: THREE.Vector3) => boolean = () => true,
): Template {
  const position = geometry.getAttribute('position');
  const index = geometry.getIndex();
  const count = index?.count ?? position.count;
  const template: Template = { points: [], normals: [], indices: [] };
  const known = new Map<string, number>();
  const corner = (i: number): number => {
    const p = new THREE.Vector3().fromBufferAttribute(position, index ? index.getX(i) : i);
    const key = `${p.x.toFixed(4)},${p.y.toFixed(4)},${p.z.toFixed(4)}`;
    let id = known.get(key);
    if (id === undefined) {
      id = template.points.push(p) - 1;
      template.normals.push(new THREE.Vector3());
      known.set(key, id);
    }
    return id;
  };
  const normal = new THREE.Vector3();
  for (let i = 0; i < count; i += 3) {
    const ids = [corner(i), corner(i + 1), corner(i + 2)] as const;
    const [a, b, c] = ids.map((id) => template.points[id]!) as [
      THREE.Vector3,
      THREE.Vector3,
      THREE.Vector3,
    ];
    normal.crossVectors(b.clone().sub(a), c.clone().sub(a));
    if (normal.lengthSq() < 1e-14) continue;
    normal.normalize();
    if (!keep((a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3, (a.z + b.z + c.z) / 3, normal)) {
      continue;
    }
    for (const id of ids) template.normals[id]!.add(normal);
    template.indices.push(...ids);
  }
  for (const n of template.normals) if (n.lengthSq() > 0) n.normalize();
  geometry.dispose();
  return template;
}

const noBottom = (_x: number, _y: number, _z: number, n: THREE.Vector3) => n.y > -0.95;
const BOX = toTemplate(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), noBottom);
/** Leaves, scoops and other round things. The underside is left out. */
const BALLS = [0, 1].map((detail) =>
  toTemplate(new THREE.IcosahedronGeometry(1, detail), (_x, y) => detail === 0 || y > -0.75),
) as [Template, Template];
const GEM = toTemplate(new THREE.OctahedronGeometry(1), (_x, y) => y > 0);
const round = new Map<string, Template>();

export class Builder {
  private readonly chunks = new Map<string, Chunk>();
  private readonly frame = new THREE.Matrix4();
  private readonly part = new THREE.Matrix4();
  private readonly turnOnly = new THREE.Matrix3();
  private readonly point = new THREE.Vector3();
  private readonly color = new THREE.Color();
  private readonly chunkOf: (x: number, z: number) => string;
  private chunk = '';
  private shapes = 0;
  /** What shines at night. */
  readonly glows: Glow[] = [];
  /** Everything is of this kind instead of what its color says. */
  only: Kind | null = null;
  /** For what has the color of something else: a flower, or a green door. */
  private kind: Kind | null = null;

  constructor(chunkOf: (x: number, z: number) => string) {
    this.chunkOf = chunkOf;
    this.place(0, 0, 0);
  }

  /** Everything after this is relative to a spot in the city, and stays in that spot's mesh. */
  place(x: number, y: number, z: number, turn = 0, size = 1): this {
    this.frame.makeRotationY(turn).scale(this.point.setScalar(size)).setPosition(x, y, z);
    this.chunk = this.chunkOf(x, z);
    return this;
  }

  /** Everything after this is in world coordinates, in the mesh of this part of the city. */
  world(x: number, z: number): this {
    this.frame.identity();
    this.chunk = this.chunkOf(x, z);
    return this;
  }

  /** What `draw` adds is of this kind, whatever its color says. */
  as(kind: Kind, draw: () => void): void {
    this.kind = kind;
    draw();
    this.kind = null;
  }

  /** A light at night, relative to the current place. With a floor it also shines on that. */
  glow(x: number, y: number, z: number, r: number, color?: number, floor?: number): void {
    const p = this.point.set(x, y, z).applyMatrix4(this.frame);
    this.glows.push({ x: p.x, y: p.y, z: p.z, r, color, floor });
  }

  private add(template: Template, matrix: THREE.Matrix4, color: number): void {
    let chunk = this.chunks.get(this.chunk);
    if (!chunk) this.chunks.set(this.chunk, (chunk = new Chunk()));
    const { positions, normals, colors, looks, indices } = chunk;
    const kind = this.only ?? this.kind ?? kindOf(color);
    const seed = (this.shapes++ * 97) % 256;
    const all = matrix.premultiply(this.frame);
    this.turnOnly.getNormalMatrix(all);
    const { r, g, b } = this.color.set(color);
    const offset = positions.length / 3;
    const p = this.point;
    for (let i = 0; i < template.points.length; i++) {
      p.copy(template.points[i]!).applyMatrix4(all);
      positions.push(p.x, p.y, p.z);
      p.copy(template.normals[i]!).applyMatrix3(this.turnOnly).normalize();
      normals.push(p.x, p.y, p.z);
      colors.push(r, g, b);
      looks.push(kind, seed, 0, 0);
    }
    for (const i of template.indices) indices.push(offset + i);
  }

  /** Any other shape. */
  shape(geometry: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0): void {
    this.add(toTemplate(geometry), this.part.makeTranslation(x, y, z), color);
  }

  /** x and z are the middle, y is the bottom. */
  box(
    w: number,
    h: number,
    d: number,
    color: number,
    x: number,
    y: number,
    z: number,
    turn = 0,
  ): void {
    this.part
      .makeRotationY(turn)
      .scale(new THREE.Vector3(w, h, d))
      .setPosition(x, y, z);
    this.add(BOX, this.part, color);
  }

  /** A bar between two points. */
  bar(
    a: readonly [number, number, number],
    b: readonly [number, number, number],
    thick: number,
    color: number,
  ): void {
    const from = new THREE.Vector3(...a);
    const along = new THREE.Vector3(...b).sub(from);
    const turn = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      along.clone().normalize(),
    );
    this.part.compose(from, turn, new THREE.Vector3(thick, along.length(), thick));
    this.add(BOX, this.part, color);
  }

  /** Round and pointy things around the Y axis; y is the bottom. No lid underneath. */
  cone(
    bottom: number,
    top: number,
    h: number,
    color: number,
    x: number,
    y: number,
    z: number,
    sides = 8,
    turn = 0,
  ): void {
    const key = `${(top / (bottom || 1)).toFixed(3)}/${bottom ? 1 : 0}/${sides}`;
    let template = round.get(key);
    if (!template) {
      const g = new THREE.CylinderGeometry(bottom ? top / bottom : 1, bottom ? 1 : 0, 1, sides);
      round.set(key, (template = toTemplate(g.translate(0, 0.5, 0), noBottom)));
    }
    const r = bottom || top;
    this.part
      .makeRotationY(turn)
      .scale(new THREE.Vector3(r, h, r))
      .setPosition(x, y, z);
    this.add(template, this.part, color);
  }

  /** x, y and z are the middle. */
  ball(
    r: number,
    color: number,
    x: number,
    y: number,
    z: number,
    detail: 0 | 1 = 1,
    squash: readonly [number, number, number] = [1, 1, 1],
    turn = 0,
  ): void {
    this.part
      .makeRotationY(turn)
      .scale(new THREE.Vector3(r * squash[0], r * squash[1], r * squash[2]))
      .setPosition(x, y, z);
    this.add(BALLS[detail], this.part, color);
  }

  /** Mostly a flower. */
  gem(r: number, color: number, x: number, y: number, z: number): void {
    this.part.makeScale(r, r, r).setPosition(x, y, z);
    const { kind } = this;
    if (isFlowerColor(color)) this.kind ??= KIND.flowers;
    this.add(GEM, this.part, color);
    this.kind = kind;
  }

  /** A roof with triangular ends; the ridge runs along x. */
  gable(w: number, h: number, d: number, color: number, x: number, y: number, z: number): void {
    const s = new THREE.Shape()
      .moveTo(-d / 2, 0)
      .lineTo(d / 2, 0)
      .lineTo(0, h)
      .closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false });
    this.shape(g.translate(0, 0, -w / 2).rotateY(Math.PI / 2), color, x, y, z);
  }

  /** A flat polygon given by its outline in world x and z, or a slab if it has a skirt. */
  polygon(outline: readonly Vec[], color: number, y: number, skirt = 0): void {
    const contour = outline.map((p) => new THREE.Vector2(p.x, p.z));
    const template: Template = {
      points: outline.map((p) => new THREE.Vector3(p.x, y, p.z)),
      normals: outline.map(() => new THREE.Vector3(0, 1, 0)),
      indices: THREE.ShapeUtils.triangulateShape(contour, []).flat(),
    };
    if (skirt) {
      const n = outline.length;
      for (const p of outline) {
        template.points.push(new THREE.Vector3(p.x, y - skirt, p.z));
        template.normals.push(new THREE.Vector3(0, 1, 0));
      }
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        template.indices.push(i, j, n + i, j, n + j, n + i);
      }
    }
    this.add(template, this.part.identity(), color);
  }

  /** A ribbon between two lines with equally many points. */
  ribbon(
    left: readonly Vec[],
    leftY: number,
    right: readonly Vec[],
    rightY: number,
    color: number,
    closed = false,
  ): void {
    const n = left.length;
    const points = [
      ...left.map((p) => new THREE.Vector3(p.x, leftY, p.z)),
      ...right.map((p) => new THREE.Vector3(p.x, rightY, p.z)),
    ];
    const indices: number[] = [];
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const j = (i + 1) % n;
      indices.push(i, j, n + i, j, n + j, n + i);
    }
    const up = new THREE.Vector3(0, 1, 0);
    this.add({ points, normals: points.map(() => up), indices }, this.part.identity(), color);
  }

  /**
   * A profile of [sideways, up] pairs swept along a line in world coordinates; `floor` stretches
   * its lowest corners down to that height. Long lines are spread over the parts of the city.
   */
  sweep(
    line: readonly { x: number; y: number; z: number }[],
    profile: readonly (readonly [number, number])[],
    color: number,
    closed = false,
    floor?: number,
  ): void {
    const m = profile.length;
    const lowest = Math.min(...profile.map(([, up]) => up));
    const PIECE = 12;
    const up = new THREE.Vector3(0, 1, 0);
    for (let from = 0; from < line.length - 1; from += PIECE) {
      const to = Math.min(line.length - 1, from + PIECE);
      const points: THREE.Vector3[] = [];
      for (let i = from; i <= to; i++) {
        const a = line[Math.max(0, i - 1)]!;
        const c = line[Math.min(line.length - 1, i + 1)]!;
        const p = line[i]!;
        const d = Math.hypot(c.x - a.x, c.z - a.z);
        const tx = (c.x - a.x) / d;
        const tz = (c.z - a.z) / d;
        for (const [side, high] of profile) {
          const y = floor !== undefined && high === lowest ? floor : p.y + high;
          points.push(new THREE.Vector3(p.x - tz * side, y, p.z + tx * side));
        }
      }
      const indices: number[] = [];
      for (let i = 0; i < to - from; i++)
        for (let k = 0; k < (closed ? m : m - 1); k++) {
          const a = i * m + k;
          const b = i * m + ((k + 1) % m);
          indices.push(a, b, a + m, b, b + m, a + m);
        }
      const middle = line[(from + to) >> 1]!;
      this.world(middle.x, middle.z);
      this.add({ points, normals: points.map(() => up), indices }, this.part.identity(), color);
    }
  }

  build(): Map<string, THREE.BufferGeometry> {
    return new Map([...this.chunks].map(([name, chunk]) => [name, chunk.build()]));
  }
}
