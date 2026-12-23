import { BufferGeometry, Float32BufferAttribute, ShapeUtils, Vector2, Vector3 } from 'three';
import type { Point } from '../../shared/page.ts';
import type { FaceDef, PropDef, VehicleDef, WheelDef } from '../../shared/vehicles/index.ts';
import {
  BED_UV,
  TREAD_UV,
  drawingUv,
  eyeUv,
  isFlatColored,
  propSwatchUv,
  shellUv,
  type Silhouette,
} from './atlas.ts';
import {
  ARCH_GAP,
  HUB_RATIO,
  bounds,
  flattenPath,
  insetSteps,
  outlineNormals,
  signedArea,
  simplifyIndices,
} from '../../shared/outline.ts';

/** Radius of the rounded edge between the sides and the shell, in mm. */
const BEVEL = 9;
const BEVEL_STEPS = 3;
const PROP_BEVEL = 2.5;
const PROP_BEVEL_STEPS = 2;
const ROUND_SEGMENTS = 14;
const BARREL_SEGMENTS = 18;
/** How much narrower the vehicle gets from axle height to the top of the drawing area. */
const DEFAULT_TAPER = 0.2;
const WHEEL_SEGMENTS = 24;
/** Trains are long and have more parts, so their small wheels have to do with less. */
const RAIL_WHEEL_SEGMENTS = 18;
const AXLE_SIDES = 6;
/** Defaults: tire width as a fraction of the vehicle width, and how far it sticks out in mm. */
const TIRE_WIDTH = 0.2;
const TIRE_OUTSET = 3;

/** Drawing millimetres to world units, with the origin as documented in ./types.ts. */
export interface Frame {
  scale: number;
  originX: number;
  groundY: number;
}

export function vehicleFrame(def: VehicleDef, outline: readonly Point[]): Frame {
  const box = bounds(outline);
  const axles = def.wheels.map((w) => w.x);
  const props = (def.props ?? []).map((prop) => bounds(flattenPath(prop.path, 3).flat()));
  const left = Math.min(
    ...[box, ...props].map((b) => b.x),
    ...def.wheels.map((w) => w.x - w.radius),
  );
  const right = Math.max(
    ...[box, ...props].map((b) => b.x + b.width),
    ...def.wheels.map((w) => w.x + w.radius),
  );
  return {
    scale: def.worldLength / (right - left),
    // Cars of a train are lined up by their middles.
    originX:
      axles.length && !def.rail
        ? (Math.min(...axles) + Math.max(...axles)) / 2
        : (left + right) / 2,
    groundY:
      def.boat?.waterline ?? Math.max(box.y + box.height, ...def.wheels.map((w) => w.y + w.radius)),
  };
}

/** Distances from the centre line to the outer and inner face of a wheel, in mm. */
function wheelFaces(def: VehicleDef, wheel: WheelDef): { outer: number; inner: number } {
  const outer = def.width / 2 + (wheel.outset ?? TIRE_OUTSET);
  return { outer, inner: outer - (wheel.width ?? def.width * TIRE_WIDTH) };
}

export function shellWidth(def: VehicleDef): number {
  return def.width - 2 * BEVEL;
}

class MeshBuilder {
  private positions: number[] = [];
  private normals: number[] = [];
  private uvs: number[] = [];
  private indices: number[] = [];
  private turns: number[] = [];
  /** Lamps only: when in the cycle it lights up, from 0 to 1. Goes into the second UV set. */
  turn: number | null = null;

  vertex(
    position: [number, number, number],
    normal: [number, number, number],
    uv: [number, number],
  ): number {
    this.positions.push(...position);
    this.normals.push(...normal);
    this.uvs.push(...uv);
    if (this.turn !== null) this.turns.push(this.turn, 0.5);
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
    if (this.turns.length) geometry.setAttribute('uv1', new Float32BufferAttribute(this.turns, 2));
    geometry.setIndex(this.indices);
    geometry.computeBoundingSphere();
    return geometry;
  }
}

interface Extrusion {
  /** Clockwise on the page. */
  outline: readonly Point[];
  normals: readonly Point[];
  insets: readonly { x: number; y: number; room: number }[];
  halfWidth: number;
  bevel: number;
  bevelSteps: number;
  /** Position across the vehicle for a distance from the solid's middle, at this height. */
  across(z: number, y: number): number;
  /** How much the sides face upwards. */
  lean: number;
  sideUv(p: Point): [number, number];
  /** `k` counts outline points and ends one past the last. */
  shellUv(k: number, z: number): [number, number];
  /** Outline edges without a surface between the two sides. */
  open?: (k: number) => boolean;
}

/** Two sides, rounded edges, and the shell around them. */
function extrude(mesh: MeshBuilder, frame: Frame, solid: Extrusion): void {
  const { outline, normals, insets, bevelSteps, lean } = solid;
  const position = (p: Point, z: number) => place(frame, p, solid.across(z, p.y));
  const normal = (outward: Point, flat: number, side: number): [number, number, number] => {
    const v = new Vector3(outward.x * flat, -outward.y * flat + side * lean, side).normalize();
    return [v.x, v.y, v.z];
  };
  // Thin parts get a proportionally smaller bevel.
  const depth = (i: number, angle: number) =>
    solid.halfWidth - solid.bevel * insets[i]!.room * (1 - Math.sin(angle));

  const closed = [...outline.keys(), 0];
  const shellRow = (side: number) =>
    closed.map((i, k) => {
      const z = side * depth(i, 0);
      return mesh.vertex(position(outline[i]!, z), normal(normals[i]!, 1, 0), solid.shellUv(k, z));
    });
  const right = shellRow(1);
  const left = shellRow(-1);
  for (let k = 0; k + 1 < closed.length; k++) {
    if (!solid.open?.(k)) mesh.strip(right.slice(k, k + 2), left.slice(k, k + 2), true);
  }

  const rings = Array.from({ length: bevelSteps + 1 }, (_, k) => {
    const angle = bevelSteps ? (k / bevelSteps) * (Math.PI / 2) : Math.PI / 2;
    const t = 1 - Math.cos(angle);
    return {
      angle,
      points: outline.map((p, i) => ({ x: p.x + insets[i]!.x * t, y: p.y + insets[i]!.y * t })),
    };
  });
  const inner = rings[bevelSteps]!.points;
  // Points of a tight corner end up on top of each other; the triangulation wants them once.
  const distinct = [...inner.keys()].filter((i) => {
    const p = inner[i]!;
    const q = inner[(i + 1) % inner.length]!;
    return Math.hypot(p.x - q.x, p.y - q.y) > 0.05;
  });
  const cap = ShapeUtils.triangulateShape(
    distinct.map((i) => new Vector2(inner[i]!.x, inner[i]!.y)),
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
          solid.sideUv(p),
        ),
      ),
    );
    for (let k = 0; k < bevelSteps; k++) {
      const loop = (row: number[]) => [...row, row[0]!];
      mesh.strip(loop(rows[k + 1]!), loop(rows[k]!), side > 0);
    }
    const flat = rows[bevelSteps]!;
    for (const triangle of cap as [number, number, number][]) {
      const ids = triangle.map((i) => distinct[i]!) as [number, number, number];
      const [p, q, r] = ids.map((i) => inner[i]!) as [Point, Point, Point];
      const area = (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
      if (Math.abs(area) < 1e-4) continue;
      // y points down in the drawing, so clockwise there is counter-clockwise here.
      mesh.triangle(flat[ids[0]]!, flat[ids[1]]!, flat[ids[2]]!, area > 0 === side > 0);
    }
  }
}

/** The body with everything that moves along with it, except lamps and eyes. */
export function bodyGeometry(
  def: VehicleDef,
  silhouette: Silhouette,
  frame: Frame,
): BufferGeometry {
  const { outline, normals, arcs } = silhouette;
  const bed = bedSpan(def, silhouette);
  const kept = simplifyIndices(outline, 0.25, def.rail ? 40 : 16, [
    ...(bed ? [bed.from, bed.to] : []),
    ...prowPoints(def, outline),
  ]);
  const total = arcs[outline.length]!;
  const along = [...kept.map((i) => arcs[i]! / total), 1];
  const width = shellWidth(def);

  const axleY = def.wheels.length ? Math.max(...def.wheels.map((w) => w.y)) : frame.groundY;
  // Linear in height, so the sides stay flat.
  const slope = (def.taper ?? DEFAULT_TAPER) / axleY;
  const across = (z: number, y: number) => z * (1 - slope * (axleY - y));

  const mesh = new MeshBuilder();
  const insets = insetSteps(outline, normals, BEVEL, kept);
  extrude(mesh, frame, {
    outline: kept.map((i) => outline[i]!),
    normals: kept.map((i) => normals[i]!),
    insets,
    halfWidth: def.width / 2,
    bevel: BEVEL,
    bevelSteps: BEVEL_STEPS,
    across,
    lean: (def.width / 2) * slope,
    sideUv: drawingUv,
    shellUv: (k, z) => shellUv(along[k]!, Math.min(1, Math.max(0, 0.5 - z / width))),
    open: (k) => bed !== null && kept[k]! >= bed.from && kept[k]! < bed.to,
  });
  if (bed && def.bed) {
    const rim = kept.flatMap((i, k) =>
      i < bed.from || i > bed.to
        ? []
        : {
            p: outline[i]!,
            outer: def.width / 2 - BEVEL * insets[k]!.room,
            uv: (z: number) => shellUv(arcs[i]! / total, 0.5 - z / width),
          },
    );
    addBed(mesh, frame, rim, def.bed.depth, width / 2 - 1, across);
  }
  if (def.arches !== false)
    for (const wheel of def.wheels) addWheelWell(mesh, frame, def, wheel, bounds(outline));
  def.props?.forEach((prop, i) => {
    if (!prop.lamp && !prop.crank) addProp(mesh, frame, def, prop, i);
  });
  const geometry = mesh.build();
  if (def.boat?.prow) sharpen(geometry, frame, def.boat.prow, Math.max(...outline.map((p) => p.x)));
  return geometry;
}

/** The outline needs a point where the hull starts to narrow, on deck and below. */
function prowPoints(def: VehicleDef, outline: readonly Point[]): number[] {
  const from = def.boat?.prow?.from;
  if (from === undefined) return [];
  const middle = bounds(outline).y + bounds(outline).height / 2;
  return [-1, 1].map((side) => {
    let best = 0;
    let distance = Infinity;
    outline.forEach((p, i) => {
      const d = Math.abs(p.x - from);
      if ((p.y - middle) * side > 0 && d < distance) {
        distance = d;
        best = i;
      }
    });
    return best;
  });
}

/** Narrows everything in front of the hull's shoulders, like the bow of a ship. */
function sharpen(
  geometry: BufferGeometry,
  frame: Frame,
  { from, width }: { from: number; width: number },
  front: number,
): void {
  const start = (from - frame.originX) * frame.scale;
  const end = (front - frame.originX) * frame.scale;
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const slope = (width - 1) / (end - start);
  const n = new Vector3();
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    if (x <= start + 1e-6) continue;
    const z = position.getZ(i);
    const narrow = 1 + slope * (x - start);
    position.setZ(i, z * narrow);
    n.set(
      normal.getX(i) - (normal.getZ(i) * z * slope) / narrow,
      normal.getY(i),
      normal.getZ(i) / narrow,
    );
    n.normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
  }
}

/** The lamps, which glow with a material of their own. */
export function lampGeometry(def: VehicleDef, frame: Frame): BufferGeometry | null {
  if (!def.props?.some((prop) => prop.lamp)) return null;
  const mesh = new MeshBuilder();
  def.props.forEach((prop, i) => {
    if (prop.lamp) addProp(mesh, frame, def, prop, i);
  });
  return mesh.build();
}

/** The rods between the wheels, which go around with them. */
export function rodGeometry(def: VehicleDef, frame: Frame): BufferGeometry | null {
  if (!def.props?.some((prop) => prop.crank)) return null;
  const mesh = new MeshBuilder();
  def.props.forEach((prop, i) => {
    if (prop.crank) addProp(mesh, frame, def, prop, i);
  });
  return mesh.build();
}

/** Both eyes, bulging out of the front, centred on where they look out of the body. */
export function eyeGeometry(face: FaceDef, scale: number): BufferGeometry {
  const RINGS = 4;
  const mesh = new MeshBuilder();
  for (const middle of [face.z, -face.z]) {
    const rows = Array.from({ length: RINGS + 1 }, (_, k) => {
      const angle = (k / RINGS) * (Math.PI / 2);
      const out = Math.cos(angle);
      const aside = Math.sin(angle);
      return Array.from({ length: ROUND_SEGMENTS + 1 }, (_, i) => {
        const t = (i / ROUND_SEGMENTS) * Math.PI * 2;
        const [y, z] = [aside * Math.cos(t), aside * Math.sin(t)];
        return mesh.vertex(
          [
            out * face.radius * 0.6 * scale,
            y * face.radius * scale,
            (middle + z * face.radius) * scale,
          ],
          [out, y * 0.6, z * 0.6],
          eyeUv(z, y),
        );
      });
    });
    // A rim that runs back into the body, for a view from behind.
    rows.push(
      Array.from({ length: ROUND_SEGMENTS + 1 }, (_, i) => {
        const t = (i / ROUND_SEGMENTS) * Math.PI * 2;
        const [y, z] = [Math.cos(t), Math.sin(t)];
        return mesh.vertex(
          [-face.radius * scale, y * face.radius * scale, (middle + z * face.radius) * scale],
          [0, y, z],
          eyeUv(z, y),
        );
      }),
    );
    for (let k = 0; k <= RINGS; k++) mesh.strip(rows[k]!, rows[k + 1]!);
  }
  return mesh.build();
}

/** Where the eyes belong on the body, in drawing coordinates. */
export function eyePoint(face: FaceDef, outline: readonly Point[]): Point {
  if (face.x !== undefined) return { x: face.x, y: face.y };
  const front = outline.filter((p) => Math.abs(p.y - face.y) < 4);
  return { x: Math.max(...front.map((p) => p.x)) - 1, y: face.y };
}

function addProp(
  mesh: MeshBuilder,
  frame: Frame,
  def: VehicleDef,
  prop: PropDef,
  index: number,
): void {
  const bevel = prop.bevel ?? PROP_BEVEL;
  const copies = prop.z ?? [0];
  for (const path of flattenPath(prop.path, 1.5)) {
    const outline = signedArea(path) < 0 ? path.reverse() : path;
    const normals = outlineNormals(outline);
    const kept = simplifyIndices(outline, 0.2, 60);
    const box = bounds(outline);
    const insets = bevel
      ? insetSteps(outline, normals, bevel, kept)
      : kept.map(() => ({ x: 0, y: 0, room: 0 }));
    copies.forEach((middle, copy) => {
      const swatch = propSwatchUv(def, index, copy);
      const sideUv = isFlatColored(prop) ? () => swatch : drawingUv;
      if (prop.lamp) mesh.turn = copy / copies.length;
      if (prop.shape === 'round') {
        addRound(mesh, frame, outline, normals, middle, sideUv);
        return;
      }
      if (prop.shape === 'barrel') {
        const lie = ({ x, y }: Point): Point => ({ x: -y, y: x });
        addRound(mesh, frame, outline.map(lie), normals.map(lie), middle, sideUv, true);
        return;
      }
      const flare = (prop.flare ?? 0) * Math.sign(middle);
      extrude(mesh, frame, {
        outline: kept.map((i) => outline[i]!),
        normals: kept.map((i) => normals[i]!),
        insets,
        halfWidth: (prop.width ?? 10) / 2,
        bevel,
        bevelSteps: bevel ? PROP_BEVEL_STEPS : 0,
        across: (z, y) => middle + z + (flare * (y - box.y)) / box.height,
        lean: 0,
        sideUv,
        shellUv: () => swatch,
      });
    });
  }
}

/**
 * Spins the right half of an outline around its vertical middle. The drawing is projected on it.
 * With `lying` the outline has been turned a quarter to the right, and the solid is turned back.
 */
function addRound(
  mesh: MeshBuilder,
  frame: Frame,
  outline: readonly Point[],
  normals: readonly Point[],
  middle: number,
  uv: (p: Point) => [number, number],
  lying = false,
): void {
  const box = bounds(outline);
  // Big boilers need more sides than small buffers.
  const segments = lying ? (box.width > 25 ? BARREL_SEGMENTS : 7) : ROUND_SEGMENTS;
  const center = box.x + box.width / 2;
  const top = outline.reduce((best, p, i) => {
    const q = outline[best]!;
    return p.y < q.y - 1e-6 || (p.y < q.y + 1e-6 && p.x > q.x) ? i : best;
  }, 0);
  const ordered = outline.map((_, i) => (top + i) % outline.length);
  const end = ordered.findIndex((i, k) => k > 2 && outline[i]!.x < center);
  const half = end < 0 ? ordered : ordered.slice(0, end);
  const points = half.map((i) => outline[i]!);
  const kept = [...new Set([...simplifyIndices(points, 0.3, lying ? 300 : 9), half.length - 1])];
  // The ends of a barrel are flat: a rim of its own next to each pole.
  if (lying) {
    kept.unshift(kept[0]!);
    kept.push(kept.at(-1)!);
  }
  const rows = kept.map((k, row) => {
    const p = points[k]!;
    // Closed at the top and the bottom.
    const pole = row === 0 || row === kept.length - 1;
    const n = pole ? { x: 0, y: row === 0 ? -1 : 1 } : normals[half[k]!]!;
    const radius = pole ? 0 : Math.max(0, p.x - center);
    return Array.from({ length: segments + 1 }, (_, s) => {
      const t = (s / segments) * Math.PI * 2;
      const upright = { x: center + radius * Math.cos(t), y: p.y };
      const at = lying ? { x: p.y, y: -upright.x } : upright;
      return mesh.vertex(
        place(frame, at, middle + radius * Math.sin(t)),
        lying
          ? [n.y, n.x * Math.cos(t), n.x * Math.sin(t)]
          : [n.x * Math.cos(t), -n.y, n.x * Math.sin(t)],
        uv(at),
      );
    });
  });
  for (let k = 0; k + 1 < rows.length; k++) mesh.strip(rows[k]!, rows[k + 1]!, true);
}

/** Outline indices of the stretch of roof that is hollowed out. */
function bedSpan(
  { bed }: VehicleDef,
  { outline, normals }: Silhouette,
): { from: number; to: number } | null {
  if (!bed) return null;
  const inside = [...outline.keys()].filter(
    (i) => normals[i]!.y < -0.8 && outline[i]!.x >= bed.from && outline[i]!.x <= bed.to,
  );
  return inside.length > 1 ? { from: inside[0]!, to: inside.at(-1)! } : null;
}

/** A box sunk into the shell, with the rim around it. */
function addBed(
  mesh: MeshBuilder,
  frame: Frame,
  rim: { p: Point; outer: number; uv: (z: number) => [number, number] }[],
  depth: number,
  inner: number,
  across: (z: number, y: number) => number,
): void {
  const floor = Math.max(...rim.map(({ p }) => p.y)) + depth;
  const at = (p: Point, y: number, z: number) => place(frame, { x: p.x, y }, across(z, p.y));
  type Corner = [number, number, number];
  const quad = (corners: [Corner, Corner, Corner, Corner], normal: Corner) => {
    const [a, b, c, d] = corners.map((corner) => mesh.vertex(corner, normal, BED_UV));
    mesh.triangle(a!, b!, c!);
    mesh.triangle(a!, c!, d!);
  };
  for (const side of [1, -1]) {
    const row = (reach: (outer: number) => number) =>
      rim.map(({ p, outer, uv }) => {
        const z = side * reach(outer);
        return mesh.vertex(at(p, p.y, z), [0, 1, 0], uv(z));
      });
    mesh.strip(
      row((outer) => outer),
      row(() => inner),
      side > 0,
    );
  }
  for (let k = 0; k + 1 < rim.length; k++) {
    const p = rim[k]!.p;
    const q = rim[k + 1]!.p;
    quad(
      [at(p, floor, inner), at(q, floor, inner), at(q, floor, -inner), at(p, floor, -inner)],
      [0, 1, 0],
    );
    quad(
      [at(p, floor, -inner), at(q, floor, -inner), at(q, q.y, -inner), at(p, p.y, -inner)],
      [0, 0, 1],
    );
    quad(
      [at(q, floor, inner), at(p, floor, inner), at(p, p.y, inner), at(q, q.y, inner)],
      [0, 0, -1],
    );
  }
  for (const [p, facing] of [
    [rim[0]!.p, 1],
    [rim.at(-1)!.p, -1],
  ] as const) {
    const z = inner * facing;
    quad([at(p, floor, z), at(p, floor, -z), at(p, p.y, -z), at(p, p.y, z)], [facing, 0, 0]);
  }
}

/** Fills the wheel arch between the wheels, so that you can't look through under the body. */
function addWheelWell(
  mesh: MeshBuilder,
  frame: Frame,
  def: VehicleDef,
  wheel: WheelDef,
  body: { y: number; height: number },
): void {
  const radius = wheel.radius + ARCH_GAP * 0.9;
  const width = Math.min(wheelFaces(def, wheel).inner, shellWidth(def) / 2) - 1;
  const drop = Math.max(-1, Math.min(1, (body.y + body.height - 0.5 - wheel.y) / radius));
  const start = Math.asin(drop);
  const points = Array.from({ length: 13 }, (_, k) => {
    const t = start - (k / 12) * (Math.PI + 2 * start);
    return { x: wheel.x + radius * Math.cos(t), y: wheel.y + radius * Math.sin(t) };
  });
  for (const side of [1, -1]) {
    const row = points.map((p) =>
      mesh.vertex(place(frame, p, side * width), [0, 0, side], TREAD_UV),
    );
    for (let k = 1; k + 1 < row.length; k++) mesh.triangle(row[0]!, row[k]!, row[k + 1]!, side < 0);
  }
  const ends = [points[0]!, points.at(-1)!].map((p) =>
    [width, -width].map((z) => mesh.vertex(place(frame, p, z), [0, -1, 0], TREAD_UV)),
  );
  mesh.strip(ends[0]!, ends[1]!);
}

function place(frame: Frame, p: Point, z: number): [number, number, number] {
  return [
    (p.x - frame.originX) * frame.scale,
    (frame.groundY - p.y) * frame.scale,
    z * frame.scale,
  ];
}

/** Both wheels of one axle as a single geometry, centred on the axle. */
export function axleGeometry(def: VehicleDef, wheel: WheelDef, scale: number): BufferGeometry {
  const mesh = new MeshBuilder();
  const r = wheel.radius;
  const segments = def.rail ? RAIL_WHEEL_SEGMENTS : WHEEL_SEGMENTS;
  const { outer, inner } = wheelFaces(def, wheel);
  const round = r * 0.14;
  const hub = r * HUB_RATIO;
  // Radius, distance from the car's centre line, and outward tilt of the normal (0 = sideways, 1 = radial, 2 = inwards).
  const profile: [number, number, number][] = [
    [hub, outer - 1.5, 0.1],
    [r - round, outer, 0.1],
    [r - round * 0.3, outer - round * 0.3, 0.5],
    [r, outer - round, 1],
  ];
  const angles = Array.from({ length: segments + 1 }, (_, i) => (i / segments) * Math.PI * 2);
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
    for (let i = 0; i < segments; i++)
      mesh.triangle(center, rows[0]![i]!, rows[0]![i + 1]!, side < 0);
    for (let k = 0; k + 1 < rows.length; k++) mesh.strip(rows[k]!, rows[k + 1]!, side < 0);
    mesh.strip(row(r, outer - round, 1, TREAD_UV), row(r, inner, 1, TREAD_UV), side < 0);
    // Plain back, visible under high vehicles.
    const back = mesh.vertex([0, 0, side * inner * scale], [0, 0, -side], TREAD_UV);
    const rim = row(r, inner, 2, TREAD_UV);
    for (let i = 0; i < segments; i++) mesh.triangle(back, rim[i]!, rim[i + 1]!, side > 0);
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
