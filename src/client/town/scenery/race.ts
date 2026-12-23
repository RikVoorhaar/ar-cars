import type { FlatPoint } from '../layoutTypes.ts';
import { HEIGHT, PLAN, QUAY_Z } from '../plan.ts';
import { BRIDGE, CIRCUIT, isInRace, isOnBridge, RACE, roadHeight, START } from '../race.ts';
import { isInSite } from '../site.ts';
import type { Random } from '../random.ts';
import type { Builder } from './builder.ts';
import { COLORS, FLOWERS, nth, pick } from './colors.ts';
import { isFree, isTrack } from './ground.ts';
import { addFloodlight } from './props.ts';
import { addBush, addFlower, addTree } from './plants.ts';

const { country: OUT } = HEIGHT;
const HALF = PLAN.roadHalfWidth;
const ASPHALT = 0x5d6474;
const WHITE = 0xffffff;
const BLACK = 0x2f2c3f;

/** The circuit as a closed line of evenly spaced points with their directions. */
const LAP = (() => {
  const raw = CIRCUIT.filter((p, i) => {
    const q = CIRCUIT[(i || CIRCUIT.length) - 1]!;
    return Math.hypot(p.x - q.x, p.z - q.z) > 1e-6;
  });
  const out: { x: number; z: number; tx: number; tz: number }[] = [];
  let rest = 0;
  raw.forEach((a, i) => {
    const b = raw[(i + 1) % raw.length]!;
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const [tx, tz] = [(b.x - a.x) / length, (b.z - a.z) / length];
    let at = rest;
    for (; at < length; at += 0.25) out.push({ x: a.x + tx * at, z: a.z + tz * at, tx, tz });
    rest = at - length;
  });
  return out;
})();
const beside = (side: number) => LAP.map((p) => ({ x: p.x - p.tz * side, z: p.z + p.tx * side }));
/** Where the bridge arrives, there are no kerbs. */
const isEntry = (p: FlatPoint) => Math.abs(p.x - BRIDGE.x) < HALF + 0.4 && p.z > -62.5 && p.z < -58;

/** Asphalt, kerbs and paint. */
export function addCircuit(b: Builder): void {
  b.ribbon(beside(-HALF), 0, beside(HALF), 0, ASPHALT, true);
  const { x } = BRIDGE;
  // Rounded corners onto the circuit.
  const fillet = (side: 1 | -1) =>
    Array.from({ length: 7 }, (_, i) => {
      const a = (i / 6) * (Math.PI / 2);
      return { x: x + side * (HALF + 1 - Math.cos(a)), z: -60 - Math.sin(a) };
    });
  b.polygon([...fillet(-1), ...fillet(1).reverse()], ASPHALT, 0.001);

  // Onto the bridge from the street.
  const { roadHalfWidth: half, junction, sidewalk } = PLAN;
  const [west, east] = [x - half, x + half];
  const quad = (x0: number, x1: number, z0: number, z1: number, color: number, y: number) =>
    b.polygon(
      [
        { x: x0, z: z0 },
        { x: x1, z: z0 },
        { x: x1, z: z1 },
        { x: x0, z: z1 },
      ],
      color,
      y,
    );
  quad(west, x + junction, QUAY_Z - half - 0.02, QUAY_Z + half, COLORS.road, -0.002);
  quad(west, east, QUAY_Z, QUAY_Z + junction, COLORS.road, -0.003);
  quad(west, east, BRIDGE.from - 0.2, QUAY_Z, COLORS.road, -0.001);
  const curb = (x0: number, x1: number, z0: number, z1: number) => {
    quad(x0, x1, z0, z1, COLORS.sidewalk, HEIGHT.sidewalk);
    const edge = [
      { x: x0, z: z0 },
      { x: x1, z: z0 },
      { x: x1, z: z1 },
      { x: x0, z: z1 },
    ];
    b.ribbon(edge, HEIGHT.sidewalk, edge, OUT, COLORS.sidewalk, true);
  };
  curb(west - sidewalk, west, -37.2, QUAY_Z + junction + 0.05);
  curb(east, east + 0.95, QUAY_Z - half - sidewalk, QUAY_Z - half);

  // Red and white kerbs.
  for (const side of [-1, 1]) {
    const inner = beside(side * HALF);
    const outer = beside(side * (HALF + 0.36));
    const STEP = 3;
    for (let i = 0; i < LAP.length; i += STEP) {
      const at = Array.from({ length: STEP + 1 }, (_, k) => (i + k) % LAP.length);
      if (i + STEP > LAP.length) at.length = LAP.length - i + 1;
      if (at.some((k) => isEntry(outer[k]!))) continue;
      const [l, r] = [at.map((k) => inner[k]!), at.map((k) => outer[k]!)];
      const color = Math.floor(i / STEP) % 2 ? WHITE : COLORS.red;
      b.ribbon(l, 0.012, r, 0.075, color);
      b.ribbon(r, 0.075, r, OUT, color);
    }
  }
  // A dashed line between the lanes.
  for (let i = 0; i < LAP.length; i += 10) {
    const p = LAP[i]!;
    if (Math.abs(p.x - START.x) < 4 && p.z < -73) continue;
    b.box(0.7, 0.004, 0.08, WHITE, p.x, 0.008, p.z, Math.atan2(-p.tz, p.tx));
  }
  // The finish, and the places where the race starts behind it (everybody drives to the west).
  for (let i = 0; i < 10; i++)
    for (let k = 0; k < 3; k++)
      b.box(
        0.3,
        0.004,
        0.3,
        (i + k) % 2 ? WHITE : BLACK,
        START.x + (k - 1) * 0.3,
        0.01,
        START.z - HALF + 0.15 + i * 0.3,
      );
  for (let i = 0; i < 6; i++) {
    const [gx, gz] = [START.x + 2 + i * 1.5, START.z + (i % 2 ? 0.75 : -0.75)];
    b.box(0.08, 0.004, 1.1, WHITE, gx, 0.01, gz);
    for (const s of [-0.55, 0.55]) b.box(0.6, 0.004, 0.07, WHITE, gx + 0.3, 0.01, gz + s);
  }
}

const RAMP = Array.from({ length: 50 }, (_, i) => {
  const z = BRIDGE.from - 0.1 + ((BRIDGE.to + 0.95 - BRIDGE.from + 0.1) * i) / 49;
  return { x: BRIDGE.x, y: roadHeight(BRIDGE.x, z), z };
});

function addBridge(b: Builder): void {
  const isHigh = (p: { z: number }) => p.z < -45.4 && p.z > -52.4;
  const high = RAMP.filter(isHigh);
  const edge = HALF + 0.28;
  const first = RAMP.findIndex(isHigh);
  const last = RAMP.findLastIndex(isHigh);
  b.sweep(
    RAMP,
    [
      [-HALF - 0.05, 0],
      [HALF + 0.05, 0],
    ],
    ASPHALT,
  );
  // Solid slopes, and a deck with room below it.
  const wall = [
    [-edge, -0.3],
    [-edge, 0.02],
    [edge, 0.02],
    [edge, -0.3],
  ] as const;
  const sides = (line: typeof RAMP, floor?: number) => {
    for (const s of [-1, 1])
      b.sweep(
        line,
        [
          [s * edge, -0.22],
          [s * edge, 0.3],
          [s * HALF, 0.3],
          [s * HALF, 0],
        ],
        0xf4f1ea,
        false,
        floor,
      );
  };
  sides(RAMP.slice(0, first + 1), OUT);
  sides(RAMP.slice(last), OUT);
  sides(high);
  b.sweep(high, [wall[0], wall[3]], 0xc9ced8);
  for (const i of [first, last]) {
    const p = RAMP[i]!;
    b.place(p.x, OUT, p.z);
    b.box(2 * edge, p.y - OUT - 0.02, 0.16, 0xc9ced8, 0, 0, 0);
  }
  // Checkers along both sides.
  for (const s of [-1, 1])
    for (let i = 0; i < RAMP.length - 1; i++) {
      const side = s * (edge + 0.012);
      const top = i % 2 ? 0.3 : 0.14;
      b.sweep(
        RAMP.slice(i, i + 2),
        [
          [side, top],
          [side, top - 0.16],
        ],
        BLACK,
      );
    }
  // Gates on both ends.
  for (const [z, color] of [
    [-37.3, COLORS.red],
    [-60.2, COLORS.blue],
  ] as const) {
    b.place(BRIDGE.x, 0, z);
    for (const s of [-1, 1]) {
      b.box(0.2, 2.5, 0.2, color, s * (edge + 0.12), OUT, 0);
      b.ball(0.17, COLORS.yellow, s * (edge + 0.12), 2.56, 0);
    }
    b.box(2 * edge + 0.2, 0.62, 0.12, WHITE, 0, 1.95, 0);
    for (let i = 0; i < 12; i++)
      for (const row of [0, 1])
        if ((i + row) % 2 === 0)
          b.box(0.3, 0.2, 0.14, BLACK, -1.65 + i * 0.3, 1.97 + row * 0.38, 0);
  }
}

/** Seats in steps, with colored rows. The people are part of the life in the city. */
function addStands(b: Builder): void {
  for (const { x, z, width, depth } of RACE.stands) {
    b.place(x, OUT, z);
    for (let row = 0; row < 3; row++) {
      const d = depth / 3;
      const at = depth / 2 - d * (row + 0.5);
      b.box(width, 0.35 + row * 0.45, d, 0xe4e8ef, 0, 0, at);
      b.box(
        width - 0.2,
        0.09,
        d * 0.45,
        [COLORS.red, COLORS.yellow, COLORS.blue][row]!,
        0,
        0.35 + row * 0.45,
        at - d * 0.18,
      );
    }
    b.box(width, 0.4, 0.06, WHITE, 0, 1.25, -depth / 2 + 0.03);
    for (const s of [-1, 1]) {
      b.box(0.08, 2.5, 0.08, COLORS.metal, s * (width / 2 - 0.1), 0, -depth / 2 + 0.1);
      b.box(
        0.62,
        0.38,
        0.03,
        s > 0 ? COLORS.yellow : COLORS.pink,
        s * (width / 2 - 0.1) + 0.32,
        2.1,
        -depth / 2 + 0.1,
      );
    }
  }
}

/** Garages, the tower of the race control, the podium and the place for the show car. */
function addPaddock(b: Builder): void {
  const { pits, tower, podium, turntable } = RACE;
  b.place(pits.x, OUT, pits.z);
  b.box(pits.width + 0.6, 0.05, pits.depth + 3, 0xb9c0cc, 0, 0, 1.4);
  b.box(pits.width, 1.5, 0.12, WHITE, 0, 0, -pits.depth / 2 + 0.06);
  for (let i = 0; i <= 3; i++)
    b.box(0.14, 1.5, pits.depth, WHITE, (i / 3 - 0.5) * (pits.width - 0.14), 0, 0);
  b.box(pits.width + 0.3, 0.12, pits.depth + 0.3, COLORS.blue, 0, 1.5, 0);
  for (let i = 0; i < 3; i++) {
    const at = (i - 1) * 3;
    b.box(2.7, 0.36, 0.08, [COLORS.red, COLORS.yellow, COLORS.teal][i]!, at, 1.2, pits.depth / 2);
    b.box(1.5, 0.5, 0.35, [COLORS.red, COLORS.yellow, COLORS.teal][i]!, at - 0.3, 0.05, -0.75);
    for (let k = 0; k < 3; k++)
      b.cone(0.22, 0.22, 0.15, BLACK, at + 0.95, 0.05 + k * 0.16, -0.7, 10);
    b.box(2, 0.01, 0.07, COLORS.yellow, at, 0.05, 1.6);
    b.box(2, 0.01, 0.07, COLORS.yellow, at, 0.05, 2.7);
  }

  b.place(tower.x, OUT, tower.z);
  b.box(1.3, 2.3, 1.3, WHITE, 0, 0, 0);
  for (let i = 0; i < 3; i++) b.box(1.34, 0.22, 1.34, COLORS.red, 0, 0.35 + i * 0.75, 0);
  b.box(1.75, 0.62, 1.75, COLORS.glass, 0, 2.3, 0);
  b.box(1.9, 0.12, 1.9, COLORS.red, 0, 2.92, 0);
  b.cone(0.03, 0.03, 0.8, COLORS.metal, 0.5, 3, 0.4, 4);
  b.ball(0.08, COLORS.yellow, 0.5, 3.8, 0.4, 0);

  b.place(podium.x, OUT, podium.z);
  for (const [at, h, color] of [
    [0, 0.75, COLORS.yellow],
    [-1.05, 0.52, 0xcfd6e2],
    [1.05, 0.34, 0xd9985f],
  ] as const) {
    b.box(1, h, 1, WHITE, at, 0, 0);
    b.box(1.02, 0.12, 1.02, color, at, h - 0.12, 0);
  }
  b.box(3.4, 1.9, 0.08, COLORS.purple, 0, 0, -0.75);
  for (let i = 0; i < 11; i++)
    b.box(0.31, 0.16, 0.1, i % 2 ? WHITE : BLACK, -1.55 + i * 0.31, 1.74, -0.75);

  b.place(turntable.x, OUT, turntable.z);
  b.cone(1.75, 1.75, 0.14, WHITE, 0, 0, 0, 24);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    b.box(
      0.3,
      0.05,
      0.3,
      i % 2 ? COLORS.red : COLORS.yellow,
      Math.cos(a) * 1.55,
      0.12,
      Math.sin(a) * 1.55,
      -a,
    );
  }

  for (const [x, z] of [
    [pits.x - pits.width / 2 - 0.9, pits.z + 1],
    [tower.x + 1.6, tower.z],
    [-15.2, -72],
    [-26, -59],
    [-32, -76],
    [-9.4, -76],
  ] as const)
    if (!isTrack(x, z)) addFloodlight(b, x, OUT, z);

  // Flags in all colors along the way in.
  [-9.8, -4.3, -16.8, -23, -29.2].forEach((x, i) => {
    const z = i === 0 ? -53.4 : i < 3 ? -58.8 : -53.2;
    b.place(x, OUT, z, Math.PI / 4);
    b.cone(0.04, 0.03, 2.1, COLORS.metal, 0, 0, 0, 5);
    b.box(
      0.7,
      0.42,
      0.03,
      nth([COLORS.red, COLORS.yellow, COLORS.teal, COLORS.purple, COLORS.orange], i),
      0.38,
      1.64,
      0,
    );
  });
}

function addRaceWoods(b: Builder, random: Random): void {
  const taken = [RACE.pits, RACE.tower, RACE.podium, RACE.turntable, ...RACE.stands].flatMap(
    ({ x, z, width, depth }) => {
      const spots: { x: number; z: number; r: number }[] = [];
      for (let u = -width / 2; u <= width / 2 + 0.01; u += width / 6)
        for (let v = -depth / 2 - 0.3; v <= depth / 2 + 3; v += 0.8)
          spots.push({ x: x + u, z: z + v, r: 0.9 });
      return spots;
    },
  );
  const claim = (x: number, z: number, r: number) => {
    if (!isFree(x, z, r) || taken.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + r)) return false;
    taken.push({ x, z, r });
    return true;
  };
  const { minX, maxX, minZ, maxZ } = RACE.bounds;
  // Low things between the tracks, and in the strip where the railway does not go any more.
  for (let i = 0; i < 900; i++) {
    const x = minX + 1 + random() * (maxX - minX - 2);
    const z = random() < 0.25 ? -45.6 + random() * 4 : minZ + 1 + random() * (maxZ - minZ - 1);
    if (isOnBridge(x, z, 0.6)) continue;
    const kind = random();
    if (kind < 0.12) {
      if (claim(x, z, 0.5)) addBush(b, random, x, OUT, z);
    } else if (kind < 0.55 && claim(x, z, 0.3))
      addFlower(b, x, OUT, z, pick(FLOWERS, random), 0.16);
  }
  // The woods around the area.
  for (let i = 0; i < 1500; i++) {
    const x = minX - 16 + random() * (maxX - minX + 40);
    const z = minZ - 15 + random() * (maxZ - minZ + 15);
    const kind = random();
    if (isInRace(x, z, 0.8) || isInSite(x, z, 1) || (z > -66 && x > -49 && x < 88)) continue;
    const clump = Math.sin(x * 0.33 + 1) + Math.sin(z * 0.4 - x * 0.12);
    if (kind < 0.2) {
      if (claim(x, z, 0.15)) addFlower(b, x, OUT, z, pick(FLOWERS, random), 0.16);
    } else if (kind < 0.28) {
      if (claim(x, z, 0.4)) addBush(b, random, x, OUT, z);
    } else if (clump > -0.2) {
      const size = 0.8 + random() * 0.6;
      // Nothing tall right in front of the track in the east.
      const near = x > maxX && x < maxX + 3;
      if (!near && claim(x, z, size * 0.72)) addTree(b, random, x, OUT, z, size);
    }
  }
}

export function addRaceArea(b: Builder, random: Random): void {
  addBridge(b);
  addStands(b);
  addPaddock(b);
  addRaceWoods(b, random);
}
