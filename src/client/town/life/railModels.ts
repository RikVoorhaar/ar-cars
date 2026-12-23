import * as THREE from 'three';
import { BRIGHT, PALETTE } from './common.ts';
import { sculpt, type Sculpt } from './sculpt.ts';

/**
 * Toy versions of city trains. A car looks towards +z, its middle is the origin and y = 0 is the
 * top of the rails.
 */
export interface CarShape {
  body: Sculpt;
  /** Small things on the body that need no shadow. */
  detail?: Sculpt;
  /** The two halves of all doors, which slide apart along z. */
  doors?: [Sculpt, Sculpt];
  /** Passengers' arms outside the windows, shown while they wave. */
  arms?: Sculpt;
}
export type CarKind = 'front' | 'middle' | 'back';

const SKINS = [0xffd9b8, 0xc98a5a, 0xf6c39a, 0xa66a42, 0xe8ad7e] as const;
const HAIRS = [0x6b4226, 0x222230, 0xf2c14e, 0x3b2a20, 0xb5652b] as const;
const GLASS = 0x2a3042;
const INSIDE = 0xffe9a6;
const UNDER = 0x4a4658;
const EYE = 0x2b2430;

type Triple = [number, number, number];
/** The right half of a cross-section, from the bottom up: [half width, height]. */
type Profile = readonly (readonly [number, number])[];

/** One slice of a hull. */
export interface Slice {
  z: number;
  /** Width and height compared to the full profile. */
  wide?: number;
  tall?: number;
  /** How far the top is shifted along z; the bottom stays. */
  lean?: number;
  /** What the stretch behind this slice looks like. */
  as?: 'cab' | 'door' | 'window';
}

/**
 * A smooth hull through slices of one profile, from front to back. `paint` colors the strip above
 * profile point `band`; the flat ends count as a cab if their slice does.
 */
export function hull(
  s: Sculpt,
  profile: Profile,
  slices: readonly Slice[],
  paint: (as: Slice['as'], band: number) => number,
): void {
  const m = profile.length;
  const low = profile[0]![1];
  const high = profile[m - 1]![1];
  // Around: up the right side, then down the left.
  const ring = [...profile, ...profile.map(([x, y]) => [-x, y] as const).reverse()];
  const n = ring.length;
  const point = (i: number, k: number): Triple => {
    const { z, wide = 1, tall = 1, lean = 0 } = slices[i]!;
    const [x, y] = ring[k]!;
    const up = (y - low) / (high - low);
    return [x * wide, low + (y - low) * tall, z + lean * up * up];
  };

  // Normals come from the hull as one surface, so that color borders do not become creases.
  const smooth = new THREE.BufferGeometry();
  const around: number[] = [];
  const faces: number[] = [];
  for (let i = 0; i < slices.length; i++) for (let k = 0; k < n; k++) around.push(...point(i, k));
  for (let i = 0; i < slices.length - 1; i++)
    for (let k = 0; k < n - 1; k++) {
      const a = i * n + k;
      faces.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
    }
  smooth.setAttribute('position', new THREE.Float32BufferAttribute(around, 3));
  smooth.setIndex(faces);
  smooth.computeVertexNormals();
  const normals = smooth.getAttribute('normal');
  const normal = (i: number, k: number): Triple => {
    const at = i * n + k;
    return [normals.getX(at), normals.getY(at), normals.getZ(at)];
  };

  const out = { position: [] as number[], normal: [] as number[], color: [] as number[] };
  const index: number[] = [];
  const color = new THREE.Color();
  const quad = (corners: Triple[], directions: Triple[], paintColor: number) => {
    const start = out.position.length / 3;
    color.set(paintColor);
    corners.forEach((c, j) => {
      out.position.push(...c);
      out.normal.push(...directions[j]!);
      out.color.push(color.r, color.g, color.b);
    });
    index.push(start, start + 1, start + 2, start + 2, start + 1, start + 3);
  };
  for (let i = 0; i < slices.length - 1; i++)
    for (let k = 0; k < n - 1; k++)
      quad(
        [point(i, k), point(i + 1, k), point(i, k + 1), point(i + 1, k + 1)],
        [normal(i, k), normal(i + 1, k), normal(i, k + 1), normal(i + 1, k + 1)],
        paint(slices[i]!.as, k < m ? k : n - 2 - k),
      );
  for (const end of [0, slices.length - 1]) {
    const way = end === 0 ? 1 : -1;
    // The stretch before the last slice decides what the back looks like.
    const as = slices[end === 0 ? 0 : end - 1]!.as === 'cab' ? 'cab' : undefined;
    for (let k = 0; k < m - 1; k++) {
      const a = point(end, k);
      const b = point(end, k + 1);
      const l = Math.hypot(b[1] - a[1], b[2] - a[2]) || 1;
      const flat: Triple = [0, (-way * (b[2] - a[2])) / l, (way * (b[1] - a[1])) / l];
      quad(
        [a, b, point(end, n - 1 - k), point(end, n - 2 - k)],
        [flat, flat, flat, flat],
        paint(as, k),
      );
    }
  }
  smooth.dispose();
  const geometry = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'color'] as const)
    geometry.setAttribute(name, new THREE.Float32BufferAttribute(out[name], 3));
  geometry.setIndex(index);
  s.parts.push(geometry);
  // Its shadow is that of a box with a narrower roof.
  const ends = [slices[0]!.z, slices[slices.length - 1]!.z] as const;
  const wide = Math.max(...profile.map(([x]) => x)) * 2;
  const long = ends[0] - ends[1];
  s.shades.push(
    new THREE.BoxGeometry(wide, (high - low) * 0.82, long * 0.96).translate(
      0,
      low + (high - low) * 0.41,
      (ends[0] + ends[1]) / 2,
    ),
    new THREE.BoxGeometry(wide * 0.76, (high - low) * 0.2, long * 0.9).translate(
      0,
      low + (high - low) * 0.9,
      (ends[0] + ends[1]) / 2,
    ),
  );
}

/** The same end of a car, but at the back. */
export const flip = (slices: readonly Slice[]): Slice[] =>
  slices.map((q, i) => ({ ...q, z: -q.z, lean: -(q.lean ?? 0), as: slices[i - 1]?.as })).reverse();

const doorway = (z: number, half: number): Slice[] => [
  { z: z + half + 0.05 },
  { z: z + half, as: 'door' },
  { z: z - half },
  { z: z - half - 0.05, as: 'window' },
];

/** Somebody at a window: a round face with hair, on a side or on the front of a car. */
export function face(
  s: Sculpt,
  seed: number,
  x: number,
  y: number,
  z: number,
  r = 0.13,
  front = false,
) {
  const hair = HAIRS[(seed * 3 + 1) % HAIRS.length]!;
  const skin = SKINS[seed % SKINS.length]!;
  if (front) {
    s.ball(r * 1.12, hair, x, y + r * 0.3, z - 0.016, [1, 0.95, 0.3], 7);
    s.ball(r, skin, x, y - r * 0.12, z, [1, 0.95, 0.3], 7);
    for (const e of [-0.38 * r, 0.38 * r]) s.dot(r * 0.17, EYE, x + e, y - r * 0.05, z + r * 0.3);
    return;
  }
  // Flat on the glass, which nobody can tell from the outside.
  const side = Math.sign(x);
  const patch = (
    radius: number,
    sides: number,
    color: number,
    out: number,
    up: number,
    dz: number,
  ) =>
    s.add(
      new THREE.CircleGeometry(radius, sides).rotateY((side * Math.PI) / 2),
      color,
      x + side * out,
      y + up,
      z + dz,
    );
  patch(r * 1.1, 8, hair, 0, r * 0.28, 0);
  patch(r * 0.96, 8, skin, 0.006, -r * 0.16, 0);
  for (const e of [-0.4 * r, 0.4 * r]) patch(r * 0.17, 5, EYE, 0.012, -r * 0.1, e);
}

/** Arms that stick out of the windows on both sides. */
function armsAt(half: number, y: number, places: readonly number[], seed: number): Sculpt {
  const s = sculpt();
  places.forEach((z, i) => {
    for (const side of [-1, 1]) {
      const k = seed + i + (side > 0 ? 2 : 0);
      const shoulder = [side * half, y, z] as const;
      const hand = [side * (half + 0.2), y + 0.28, z + 0.03] as const;
      s.bar(shoulder, hand, 0.045, BRIGHT[k % BRIGHT.length]!, 4);
      s.dot(0.08, SKINS[k % SKINS.length]!, ...hand);
    }
  });
  return s;
}

function doorsAt(
  half: number,
  [low, high]: readonly [number, number],
  [from, to]: readonly [number, number],
  places: readonly number[],
  width: number,
  color: number,
): [Sculpt, Sculpt] {
  const leaves: [Sculpt, Sculpt] = [sculpt(), sculpt()];
  for (const z of places)
    for (const side of [-half, half])
      leaves.forEach((leaf, i) => {
        const at = z + ((i ? 1 : -1) * width) / 4;
        leaf.box(0.03, high - low, width / 2 - 0.012, color, side, (low + high) / 2, at);
        leaf.box(0.036, to - from, width / 2 - 0.08, GLASS, side, (from + to) / 2, at);
      });
  return leaves;
}

export function bogies(s: Sculpt, places: readonly number[]): void {
  for (const z of places) {
    s.box(0.72, 0.12, 0.62, UNDER, 0, 0.15, z);
    for (const side of [-1, 1])
      for (const dz of [-0.17, 0.17])
        s.add(
          new THREE.CircleGeometry(0.13, 8).rotateY((side * Math.PI) / 2),
          0xa3a0b5,
          side * 0.37,
          0.13,
          z + dz,
        );
  }
}

export function bellows(s: Sculpt, z: number, w: number, low: number, high: number): void {
  s.box(w, high - low, 0.34, 0x3c3a4a, 0, (low + high) / 2, z);
  s.box(w + 0.05, high - low + 0.04, 0.07, 0x5b586b, 0, (low + high) / 2, z);
}

export const smile = (s: Sculpt, r: number, color: number, y: number, z: number) =>
  s.add(new THREE.TorusGeometry(r, r * 0.15, 4, 7, Math.PI * 0.8), color, 0, y, z, [
    0,
    0,
    Math.PI * 1.1,
  ]);

export const S_TRAIN = { length: 1.86, gap: 0.12, count: 7 } as const;
const RED = 0xe8202e;

/** A round red car with big windows; the ones at the ends have a broad smiling front. */
export function sTrainCar(kind: CarKind, seed: number): CarShape {
  const s = sculpt();
  const detail = sculpt();
  const half = 0.5;
  const profile = [
    [0.43, 0.2],
    [half, 0.3],
    [half, 0.62],
    [half, 1.05],
    [0.475, 1.18],
    [0.36, 1.32],
    [0.16, 1.38],
  ] as const;
  const L = S_TRAIN.length / 2;
  const nose: Slice[] = [
    { z: L, wide: 0.74, tall: 0.86, lean: -0.2, as: 'cab' },
    { z: L - 0.06, wide: 0.91, tall: 0.94, lean: -0.2, as: 'cab' },
    { z: L - 0.22, wide: 0.99, lean: -0.16 },
    { z: L - 0.5, as: 'window' },
  ];
  const plain: Slice[] = [
    { z: L, wide: 0.93, tall: 0.97 },
    { z: L - 0.06, as: 'window' },
  ];
  const door = kind === 'front' ? -0.22 : kind === 'back' ? 0.22 : 0;
  hull(
    s,
    profile,
    [
      ...(kind === 'front' ? nose : plain),
      ...doorway(door, 0.2),
      ...flip(kind === 'back' ? nose : plain),
    ],
    (as, band) => {
      if (band === 0) return UNDER;
      if (band >= 5) return 0xb3131f;
      if (as === 'cab') return band === 2 || band === 3 ? GLASS : RED;
      if (as === 'door') return band <= 2 ? INSIDE : RED;
      return as === 'window' && band === 2 ? GLASS : RED;
    },
  );
  if (kind !== 'middle') {
    const way = kind === 'front' ? 1 : -1;
    if (way > 0) detail.eyes(0.15, 0.52, L, 0.25);
    else for (const x of [-0.25, 0.25]) detail.ball(0.09, 0xffb0a0, x, 0.48, -L, [1, 1, 0.5], 7);
    smile(detail, 0.13, 0xffffff, way > 0 ? 0.4 : 0.44, way * L);
    detail.box(0.62, 0.09, 0.12, UNDER, 0, 0.22, way * (L - 0.03));
    if (way > 0) {
      // The driver, with a cap.
      face(detail, seed + 1, 0.13, 0.8, L - 0.05, 0.13, true);
      detail.dome(0.14, 0x27408b, 0.13, 0.86, L - 0.06, 0.5, undefined, 6);
    }
  }
  if (kind !== 'back') bellows(detail, -L - S_TRAIN.gap / 2, 0.74, 0.3, 1.2);
  const seats = kind === 'front' ? [-0.64] : kind === 'back' ? [0.64] : [-0.56, 0.56];
  seats.forEach((z, i) => {
    face(detail, seed + i, half + 0.005, 0.8, z);
    face(detail, seed + i + 2, -half - 0.005, 0.8, z);
  });
  bogies(detail, [-0.55, 0.55]);
  detail.box(0.4, 0.08, 0.5, 0xd8dbe2, 0, 1.4, 0);
  return {
    body: s,
    detail,
    doors: doorsAt(half + 0.012, [0.31, 1.05], [0.62, 0.98], [door], 0.4, 0xfff0d2),
    arms: armsAt(
      half,
      0.84,
      seats.map((z) => z + 0.14),
      seed,
    ),
  };
}

export const METRO = { length: 2.25, gap: 0.12, count: 3 } as const;
const SILVER = 0xf1f4f8;
const BLACK = 0x1d212c;

/** Short and smooth, with a round window in front to look out of. */
export function metroCar(kind: CarKind, seed: number): CarShape {
  const s = sculpt();
  const detail = sculpt();
  const half = 0.48;
  const profile = [
    [0.4, 0.16],
    [half, 0.28],
    [half, 0.56],
    [half, 1.06],
    [0.45, 1.2],
    [0.34, 1.32],
    [0.15, 1.37],
  ] as const;
  const L = METRO.length / 2;
  const nose: Slice[] = [
    { z: L, wide: 0.72, tall: 0.88, lean: -0.3, as: 'cab' },
    { z: L - 0.07, wide: 0.9, tall: 0.95, lean: -0.3, as: 'cab' },
    { z: L - 0.26, lean: -0.2 },
    { z: L - 0.58, as: 'window' },
  ];
  const plain: Slice[] = [
    { z: L, wide: 0.93, tall: 0.97 },
    { z: L - 0.06, as: 'window' },
  ];
  const doors = kind === 'middle' ? [0.5, -0.5] : kind === 'front' ? [-0.4] : [0.4];
  hull(
    s,
    profile,
    [
      ...(kind === 'front' ? nose : plain),
      ...doors.flatMap((z) => doorway(z, 0.22)),
      ...flip(kind === 'back' ? nose : plain),
    ],
    (as, band) => {
      if (band === 0) return 0x8d95a5;
      if (as === 'cab') return band === 2 || band === 3 ? BLACK : SILVER;
      if (band >= 5) return 0xc9d0db;
      if (as === 'door') return band <= 2 ? INSIDE : SILVER;
      return as === 'window' && band === 2 ? GLASS : SILVER;
    },
  );
  if (kind !== 'middle') {
    const way = kind === 'front' ? 1 : -1;
    if (way > 0) {
      // Nobody drives: the best seats are for children.
      face(detail, 0, -0.17, 0.76, L - 0.03, 0.15, true);
      face(detail, 2, 0.17, 0.72, L - 0.025, 0.13, true);
    }
    if (way > 0) detail.eyes(0.145, 0.46, L, 0.24);
    else
      for (const x of [-0.24, 0.24]) detail.ball(0.065, 0xff8f80, x, 0.42, -L, [1.5, 0.8, 0.5], 6);
    smile(detail, 0.11, 0x6b7486, way > 0 ? 0.35 : 0.42, way * L);
  }
  if (kind !== 'back') bellows(detail, -L - METRO.gap / 2, 0.76, 0.26, 1.2);
  const seats = kind === 'middle' ? [0, 0.9, -0.9] : kind === 'front' ? [0.18] : [-0.18];
  seats.forEach((z, i) => {
    face(detail, seed + i, half + 0.005, 0.76, z);
    face(detail, seed + i + 1, -half - 0.005, 0.76, z);
  });
  detail.box(0.6, 0.1, METRO.length * 0.6, UNDER, 0, 0.12, 0);
  return {
    body: s,
    detail,
    doors: doorsAt(half + 0.012, [0.3, 1.06], [0.56, 0.98], doors, 0.44, 0xb9c4d4),
    arms: armsAt(half, 0.78, [seats[0]! + 0.13], seed),
  };
}

export const TRAM = { lengths: [1.6, 1.05, 1.38, 1.05, 1.6], gap: 0.1 } as const;
/** Height of the overhead wire above the rails. */
export const WIRE = 2.14;
const GREEN = 0x14a05a;
const LIME = 0x8fd14b;

/** Green below, white above and close to the ground, so that a stroller rolls right in. */
export function tramCar(index: number, seed: number): CarShape {
  const s = sculpt();
  const detail = sculpt();
  const length = TRAM.lengths[index]!;
  const kind: CarKind =
    index === 0 ? 'front' : index === TRAM.lengths.length - 1 ? 'back' : 'middle';
  const half = 0.46;
  const profile = [
    [0.42, 0.06],
    [half, 0.14],
    [half, 0.46],
    [half, 1.02],
    [0.44, 1.14],
    [0.34, 1.24],
    [0.15, 1.27],
  ] as const;
  const L = length / 2;
  const nose: Slice[] = [
    { z: L, wide: 0.66, tall: 0.84, lean: -0.36, as: 'cab' },
    { z: L - 0.09, wide: 0.88, tall: 0.94, lean: -0.36, as: 'cab' },
    { z: L - 0.3, wide: 0.99, lean: -0.22 },
    { z: L - 0.56, as: 'window' },
  ];
  const plain: Slice[] = [
    { z: L, wide: 0.94, tall: 0.97 },
    { z: L - 0.05, as: 'window' },
  ];
  const hasDoor = index % 2 === 0;
  const door = kind === 'front' ? -0.36 : kind === 'back' ? 0.36 : 0;
  hull(
    s,
    profile,
    [
      ...(kind === 'front' ? nose : plain),
      ...(hasDoor ? doorway(door, 0.2) : []),
      ...flip(kind === 'back' ? nose : plain),
    ],
    (as, band) => {
      if (band === 0) return UNDER;
      if (as === 'door' && band <= 2) return INSIDE;
      if (band === 1) return GREEN;
      if (as === 'cab') return band <= 3 ? BLACK : 0xffffff;
      return as === 'window' && band === 2 ? GLASS : 0xffffff;
    },
  );
  // A light green stripe below the windows, broken by the doors.
  const stripe = (from: number, to: number) => {
    for (const x of [-half, half])
      detail.box(0.012, 0.07, to - from, LIME, x, 0.4, (from + to) / 2);
  };
  const low = -L + (kind === 'back' ? 0.45 : 0.06);
  const high = L - (kind === 'front' ? 0.45 : 0.06);
  if (hasDoor) {
    stripe(low, door - 0.23);
    stripe(door + 0.23, high);
  } else stripe(low, high);
  if (kind !== 'middle') {
    const way = kind === 'front' ? 1 : -1;
    if (way > 0) detail.eyes(0.14, 0.38, L, 0.21);
    else for (const x of [-0.2, 0.2]) detail.ball(0.07, 0xff8f80, x, 0.32, -L, [1.2, 1, 0.5], 6);
    smile(detail, 0.1, 0xffffff, way > 0 ? 0.25 : 0.31, way * L);
    if (way > 0) face(detail, seed + 1, 0.1, 0.66, L - 0.1, 0.12, true);
  }
  if (kind !== 'back') bellows(detail, -L - TRAM.gap / 2, 0.76, 0.14, 1.12);
  const seats =
    kind === 'front' ? [0.1] : kind === 'back' ? [-0.1] : hasDoor ? [-0.47, 0.47] : [-0.24, 0.26];
  seats.forEach((z, i) => {
    face(detail, seed + i, half + 0.005, 0.7, z);
    face(detail, seed + i + 3, -half - 0.005, 0.7, z);
  });
  detail.box(0.46, 0.1, length * 0.5, 0xdfe5ea, 0, 1.29, 0);
  // The arm that takes power from the wire.
  if (index === 2)
    detail
      .bar([0, 1.32, -0.3], [0, 1.72, 0.12], 0.025, UNDER, 4)
      .bar([0, 1.72, 0.12], [0, WIRE - 0.03, -0.16], 0.02, UNDER, 4)
      .box(0.62, 0.035, 0.06, PALETTE.red, 0, WIRE - 0.03, -0.16);
  return {
    body: s,
    detail,
    ...(hasDoor && {
      doors: doorsAt(half + 0.012, [0.15, 1.02], [0.46, 0.94], [door], 0.4, LIME),
    }),
    arms: armsAt(half, 0.72, [seats[0]! + 0.12], seed),
  };
}
