import { BufferGeometry, Float32BufferAttribute, ShapeUtils, Vector2, Vector3 } from 'three';
import type { Point } from '../../shared/page.ts';
import type { VehicleDef, WheelDef } from '../../shared/vehicles/index.ts';
import { TREAD_UV, drawingUv, shellUv, type Silhouette } from './atlas.ts';
import { HUB_RATIO, bounds, insetSteps, simplifyIndices } from '../../shared/outline.ts';

/** Radius of the rounded edge between the sides and the shell, in mm. */
const BEVEL = 9;
const BEVEL_STEPS = 3;
/** Corners up to about this long, in mm along the outline, count as part of what surrounds them. */
const CORNER = 6.5;
/** How much narrower the vehicle gets from axle height to the top of the drawing area. */
const TAPER = 0.2;
const WHEEL_SEGMENTS = 24;
const AXLE_SIDES = 6;
/** Wheel thickness as a fraction of the vehicle width, and how far it sticks out in mm. */
const WHEEL_THICKNESS = 0.2;
const WHEEL_PROTRUSION = 3;

/** Drawing millimetres to world units, with the origin as documented in ./types.ts. */
export interface Frame {
  scale: number;
  originX: number;
  groundY: number;
}

export function vehicleFrame(def: VehicleDef, outline: readonly Point[]): Frame {
  const box = bounds(outline);
  const axles = def.wheels.map((w) => w.x);
  const left = Math.min(box.x, ...def.wheels.map((w) => w.x - w.radius));
  const right = Math.max(box.x + box.width, ...def.wheels.map((w) => w.x + w.radius));
  return {
    scale: def.worldLength / (right - left),
    originX: axles.length ? (Math.min(...axles) + Math.max(...axles)) / 2 : (left + right) / 2,
    groundY: Math.max(box.y + box.height, ...def.wheels.map((w) => w.y + w.radius)),
  };
}

export function shellWidth(def: VehicleDef): number {
  return def.width - 2 * BEVEL;
}

class MeshBuilder {
  private positions: number[] = [];
  private normals: number[] = [];
  private uvs: number[] = [];
  private indices: number[] = [];

  vertex(
    position: [number, number, number],
    normal: [number, number, number],
    uv: [number, number],
  ): number {
    this.positions.push(...position);
    this.normals.push(...normal);
    this.uvs.push(...uv);
    return this.positions.length / 3 - 1;
  }
  triangle(a: number, b: number, c: number, flip = false): void {
    if (flip) this.indices.push(a, c, b);
    else this.indices.push(a, b, c);
  }
  /** Joins two equally long rows of vertices. */
  strip(a: readonly number[], b: readonly number[], flip = false): void {
    for (let i = 0; i + 1 < a.length; i++) {
      this.triangle(a[i]!, b[i]!, a[i + 1]!, flip);
      this.triangle(a[i + 1]!, b[i]!, b[i + 1]!, flip);
    }
  }
  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(this.uvs, 2));
    geometry.setIndex(this.indices);
    geometry.computeBoundingSphere();
    return geometry;
  }
}

/** The body: two sides showing the drawing, rounded edges, and the shell around it. */
export function bodyGeometry(
  def: VehicleDef,
  silhouette: Silhouette,
  frame: Frame,
): BufferGeometry {
  const { scale, originX, groundY } = frame;
  const kept = simplifyIndices(silhouette.outline, 0.25, 16);
  const outline = kept.map((i) => silhouette.outline[i]!);
  const normals = kept.map((i) => silhouette.normals[i]!);
  const total = silhouette.arcs[silhouette.outline.length]!;
  const along = [...kept.map((i) => silhouette.arcs[i]! / total), 1];
  const closed = [...outline.keys(), 0];

  const axleY = def.wheels.length ? Math.max(...def.wheels.map((w) => w.y)) : groundY;
  // Linear in height, so the sides stay flat.
  const slope = TAPER / axleY;
  const narrowing = (y: number) => 1 - slope * (axleY - y);
  const lean = (def.width / 2) * slope;
  const position = (p: Point, z: number): [number, number, number] => [
    (p.x - originX) * scale,
    (groundY - p.y) * scale,
    z * narrowing(p.y) * scale,
  ];
  const normal = (outward: Point, flat: number, side: number): [number, number, number] => {
    const v = new Vector3(outward.x * flat, -outward.y * flat + side * lean, side).normalize();
    return [v.x, v.y, v.z];
  };

  const mesh = new MeshBuilder();
  // Thin parts, such as a light bar, get a proportionally smaller bevel.
  const steps = insetSteps(silhouette.outline, silhouette.normals, BEVEL);
  const insets = kept.map((i) => steps[i]!);
  // Tight corners of large parts keep the full bevel of their neighbours, or they would stick out.
  const bevels = kept.map(
    (i) =>
      BEVEL *
      Math.max(
        ...steps
          .filter((_, j) => Math.abs(silhouette.arcs[i]! - silhouette.arcs[j]!) <= CORNER)
          .map((step) => step.room),
      ),
  );
  const depth = (i: number, angle: number) => def.width / 2 - bevels[i]! * (1 - Math.sin(angle));

  const shellRow = (side: number) =>
    closed.map((i, k) => {
      const z = side * depth(i, 0);
      const across = Math.min(1, Math.max(0, 0.5 - z / shellWidth(def)));
      return mesh.vertex(
        position(outline[i]!, z),
        normal(normals[i]!, 1, 0),
        shellUv(along[k]!, across),
      );
    });
  mesh.strip(shellRow(1), shellRow(-1), true);

  const rings: { points: Point[]; angle: number }[] = [];
  for (let k = 0; k <= BEVEL_STEPS; k++) {
    const angle = (k / BEVEL_STEPS) * (Math.PI / 2);
    rings.push({
      angle,
      points: outline.map((p, i) => {
        const t = 1 - Math.cos(angle);
        return { x: p.x + insets[i]!.x * t, y: p.y + insets[i]!.y * t };
      }),
    });
  }
  const cap = ShapeUtils.triangulateShape(
    rings[BEVEL_STEPS]!.points.map((p) => new Vector2(p.x, p.y)),
    [],
  );
  for (const side of [1, -1]) {
    const rows = rings.map(({ points, angle }) =>
      points.map((p, i) =>
        mesh.vertex(
          position(p, side * depth(i, angle)),
          side > 0
            ? normal(normals[i]!, Math.cos(angle), Math.sin(angle))
            : mirrorZ(normal(normals[i]!, Math.cos(angle), Math.sin(angle))),
          drawingUv(p),
        ),
      ),
    );
    for (let k = 0; k < BEVEL_STEPS; k++) {
      const loop = (row: number[]) => [...row, row[0]!];
      mesh.strip(loop(rows[k + 1]!), loop(rows[k]!), side > 0);
    }
    const flat = rows[BEVEL_STEPS]!;
    for (const [a, b, c] of cap as [number, number, number][]) {
      const [p, q, r] = [a, b, c].map((i) => rings[BEVEL_STEPS]!.points[i]!) as [
        Point,
        Point,
        Point,
      ];
      const area = (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
      if (Math.abs(area) < 1e-4) continue;
      // y points down in the drawing, so clockwise there is counter-clockwise here.
      mesh.triangle(flat[a]!, flat[b]!, flat[c]!, area > 0 === side > 0);
    }
  }
  return mesh.build();
}

/** Both wheels of one axle as a single geometry, centred on the axle. */
export function axleGeometry(def: VehicleDef, wheel: WheelDef, scale: number): BufferGeometry {
  const mesh = new MeshBuilder();
  const r = wheel.radius;
  const outer = def.width / 2 + WHEEL_PROTRUSION;
  const inner = outer - def.width * WHEEL_THICKNESS;
  const round = r * 0.14;
  const hub = r * HUB_RATIO;
  // Radius, distance from the car's centre line, and outward tilt of the normal (0 = sideways, 1 = radial, 2 = inwards).
  const profile: [number, number, number][] = [
    [hub, outer - 1.5, 0.1],
    [r - round, outer, 0.1],
    [r - round * 0.3, outer - round * 0.3, 0.5],
    [r, outer - round, 1],
  ];
  const angles = Array.from(
    { length: WHEEL_SEGMENTS + 1 },
    (_, i) => (i / WHEEL_SEGMENTS) * Math.PI * 2,
  );
  for (const side of [1, -1]) {
    const row = (radius: number, z: number, tilt: number, uv?: [number, number]) =>
      angles.map((t) => {
        const cos = Math.cos(t);
        const sin = Math.sin(t);
        const radial = Math.sin((tilt * Math.PI) / 2);
        return mesh.vertex(
          [radius * cos * scale, radius * sin * scale, side * z * scale],
          [cos * radial, sin * radial, side * Math.cos((tilt * Math.PI) / 2)],
          uv ?? drawingUv({ x: wheel.x + radius * cos, y: wheel.y - radius * sin }),
        );
      });
    const rows = profile.map(([radius, z, tilt]) => row(radius, z, tilt));
    const center = mesh.vertex([0, 0, side * (outer + 1) * scale], [0, 0, side], drawingUv(wheel));
    for (let i = 0; i < WHEEL_SEGMENTS; i++)
      mesh.triangle(center, rows[0]![i]!, rows[0]![i + 1]!, side < 0);
    for (let k = 0; k + 1 < rows.length; k++) mesh.strip(rows[k]!, rows[k + 1]!, side < 0);
    mesh.strip(row(r, outer - round, 1, TREAD_UV), row(r, inner, 1, TREAD_UV), side < 0);
    // Plain back, visible under high vehicles.
    const back = mesh.vertex([0, 0, side * inner * scale], [0, 0, -side], TREAD_UV);
    const rim = row(r, inner, 2, TREAD_UV);
    for (let i = 0; i < WHEEL_SEGMENTS; i++) mesh.triangle(back, rim[i]!, rim[i + 1]!, side > 0);
  }
  const axle = [1, -1].map((side) =>
    Array.from({ length: AXLE_SIDES + 1 }, (_, i) => {
      const t = (i / AXLE_SIDES) * Math.PI * 2;
      const [x, y] = [Math.cos(t), Math.sin(t)];
      return mesh.vertex(
        [x * r * 0.15 * scale, y * r * 0.15 * scale, side * inner * scale],
        [x, y, 0],
        TREAD_UV,
      );
    }),
  );
  mesh.strip(axle[0]!, axle[1]!);
  return mesh.build();
}

function mirrorZ([x, y, z]: [number, number, number]): [number, number, number] {
  return [x, y, -z];
}
