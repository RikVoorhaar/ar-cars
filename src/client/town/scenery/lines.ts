import * as THREE from 'three';
import { DECK, LAYOUT, METRO_PORTALS, METRO_STATIONS, S_STATIONS, TRAM_STOPS } from '../layout.ts';
import type { SolidPoint } from '../layoutTypes.ts';
import { HEIGHT, isRiver } from '../plan.ts';
import type { Builder } from './builder.ts';
import { COLORS } from './colors.ts';
import { covers, isTrack, surfaceAt } from './ground.ts';
import { addTunnel, METRO_HILL } from './landmarks.ts';
import { addBench, addBin } from './props.ts';

/** Everything that the trains need, apart from the tracks themselves. */

const { country: OUT } = HEIGHT;
const CONCRETE = 0xdfe3ea;
const SHADE = 0xc3cad6;
const HALF_DECK = 0.6;

/** The part of the metro line that can be seen, tunnel mouths included. */
const VIADUCT: SolidPoint[] = (() => {
  const { points, tunnels } = LAYOUT.rails.metro;
  const [down, up] = tunnels[0]!;
  return [...points.slice(up - 1), ...points.slice(0, down + 2)];
})();

/** Feet of the viaduct: evenly spread, but never on a street, a path, a track or in the water. */
export const PILLARS: readonly SolidPoint[] = (() => {
  const { railway, rails, sites, buildings } = LAYOUT;
  const free = (p: SolidPoint) => {
    for (let a = 0; a < 8; a++) {
      const x = p.x + Math.cos((a * Math.PI) / 4) * 0.34;
      const z = p.z + Math.sin((a * Math.PI) / 4) * 0.34;
      if (surfaceAt(x, z) !== 'grass' || isRiver(x, z, 0.05)) return false;
    }
    return (
      ![railway, rails.sTrain.points, rails.lightRail.points].some((line) =>
        line.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 1.15),
      ) &&
      !Object.values(sites).some((s) => covers(s, p.x, p.z, 0.3)) &&
      !buildings.some((s) => covers(s, p.x, p.z, 0.3))
    );
  };
  const EVERY = 9;
  const out: SolidPoint[] = [];
  let last = -EVERY;
  VIADUCT.forEach((p, i) => {
    if (p.y < 1.2 || i - last < EVERY || !free(p)) return;
    out.push(p);
    last = i;
  });
  return out;
})();

export function addViaduct(b: Builder): void {
  // Where it is low, the ramp stands on a solid wall.
  const LOW = 1.05;
  const from = VIADUCT.findIndex((p) => p.y >= LOW);
  const to = VIADUCT.findLastIndex((p) => p.y >= LOW);
  b.sweep(
    VIADUCT.slice(from, to + 1),
    [
      [-HALF_DECK, 0.12],
      [-HALF_DECK, -0.16],
      [-0.26, -0.42],
      [0.26, -0.42],
      [HALF_DECK, -0.16],
      [HALF_DECK, 0.12],
      [HALF_DECK - 0.07, 0.12],
      [HALF_DECK - 0.07, 0],
      [-HALF_DECK + 0.07, 0],
      [-HALF_DECK + 0.07, 0.12],
    ],
    CONCRETE,
    true,
  );
  const wall = [
    [-HALF_DECK, -0.4],
    [-HALF_DECK, 0.12],
    [-HALF_DECK + 0.07, 0.12],
    [-HALF_DECK + 0.07, 0],
    [HALF_DECK - 0.07, 0],
    [HALF_DECK - 0.07, 0.12],
    [HALF_DECK, 0.12],
    [HALF_DECK, -0.4],
  ] as const;
  b.sweep(VIADUCT.slice(0, from + 1), wall, CONCRETE, false, OUT - 0.05);
  b.sweep(VIADUCT.slice(to), wall, CONCRETE, false, OUT - 0.05);
  // A colored line along both sides.
  for (const s of [-1, 1])
    b.sweep(
      VIADUCT,
      [
        [s * (HALF_DECK + 0.012), 0.06],
        [s * (HALF_DECK + 0.012), -0.06],
      ],
      0x35b0a7,
    );
  // The ends of the solid walls.
  for (const i of [from, to]) {
    const [p, q] = [VIADUCT[i]!, VIADUCT[i + 1]!];
    b.place(p.x, OUT, p.z, Math.atan2(p.z - q.z, q.x - p.x));
    b.box(0.12, p.y - OUT - 0.1, 2 * HALF_DECK, SHADE, 0, 0, 0);
  }

  for (const p of PILLARS) {
    b.place(p.x, OUT, p.z);
    const h = p.y - 0.42 - OUT;
    b.cone(0.3, 0.28, 0.12, SHADE, 0, 0, 0, 10);
    b.cone(0.19, 0.17, h - 0.3, CONCRETE, 0, 0, 0, 10);
    b.cone(0.17, 0.34, 0.34, CONCRETE, 0, h - 0.33, 0, 10);
  }

  const { west, east } = METRO_PORTALS;
  b.place(METRO_HILL.x, OUT, METRO_HILL.z);
  const mound = new THREE.SphereGeometry(1, 18, 7, 0, Math.PI * 2, 0, Math.PI / 2);
  b.shape(mound.scale(METRO_HILL.width, METRO_HILL.height, METRO_HILL.depth), COLORS.grassDark);
  b.place(west.x, 0, west.z, Math.PI);
  addTunnel(b, 0.8, 1, 5);
  b.place(east.x, 0, east.z, Math.PI / 2);
  addTunnel(b, 0.8, 1, 2.6);
}

/**
 * Elevated stations. Platform, roof and stairs are on the far side of the deck, so that a train
 * is always in plain view.
 */
const PLATFORM = { length: 6.6, depth: 0.85 } as const;
export function addMetroStations(b: Builder): void {
  METRO_STATIONS.forEach(({ x, z }, i) => {
    const { length, depth } = PLATFORM;
    const accent = [0xff9248, 0x9b5de5, 0x3fae5c][i]!;
    b.place(x, 0, z);
    const back = -HALF_DECK - depth;
    const middle = -HALF_DECK - depth / 2;
    const top = DECK + 0.18;
    b.box(length, 0.3, depth, CONCRETE, 0, top - 0.3, middle);
    b.box(length, 0.012, 0.1, COLORS.yellow, 0, top, -HALF_DECK - 0.1);
    // The glass wall at the back and the roof on its posts.
    b.box(length, 0.5, 0.04, COLORS.glass, 0, top, back + 0.04);
    b.box(length, 0.05, 0.08, COLORS.white, 0, top + 0.5, back + 0.04);
    for (const s of [-1, -0.33, 0.33, 1])
      b.box(0.08, 1.42, 0.08, COLORS.white, s * (length / 2 - 0.5), top, back + 0.14);
    b.box(length - 0.5, 0.08, depth + 0.1, accent, 0, top + 1.42, middle - 0.1);
    b.box(length - 0.5, 0.1, 0.06, COLORS.white, 0, top + 1.41, middle + depth / 2 - 0.05);
    for (const s of [-1, 1]) {
      b.box(0.7, 0.05, 0.18, COLORS.wood, s * 1.2, top + 0.2, back + 0.26);
      b.box(0.5, 0.2, 0.1, COLORS.metal, s * 1.2, top, back + 0.26);
    }
    // Stairs down, away from the middle.
    const steps = 13;
    const h = top - OUT;
    const run = 4;
    const from = length / 2;
    for (let k = 0; k < steps; k++)
      b.box(
        run / steps + 0.03,
        0.12,
        0.6,
        k % 2 ? CONCRETE : SHADE,
        from + ((k + 0.5) * run) / steps,
        top - ((k + 1) * h) / steps - 0.02,
        middle - 0.08,
      );
    for (const s of [-1, 1]) {
      const zs = middle - 0.08 + s * 0.31;
      b.bar([from, top + 0.45, zs], [from + run, OUT + 0.45, zs], 0.05, accent);
      b.bar([from, top - 0.12, zs], [from + run, OUT - 0.05, zs], 0.09, COLORS.white);
      for (const t of [0.02, 0.35, 0.68, 0.98])
        b.box(0.05, 0.5, 0.05, accent, from + run * t, top - h * t - 0.05, zs);
    }
    // A glass lift at the other end.
    const lift = -length / 2 - 0.36;
    b.box(0.62, top + 1.3 - OUT, 0.62, COLORS.glass, lift, OUT, middle);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        b.box(0.07, top + 1.36 - OUT, 0.07, COLORS.white, lift + sx * 0.3, OUT, middle + sz * 0.3);
    b.box(0.74, 0.1, 0.74, accent, lift, top + 1.3, middle);
    // Legs under the platform; over the water it leans on the viaduct instead.
    for (const s of [-1, 1]) {
      const px = s * 2.2;
      if (isRiver(x + px, z + back + 0.25, 0.2) || isTrack(x + px, z + back - 0.2))
        b.bar([px, DECK - 0.4, -0.2], [px, top - 0.3, back + 0.2], 0.14, SHADE);
      else b.cone(0.13, 0.13, top - 0.3 - OUT, CONCRETE, px, OUT, back + 0.25, 8);
    }
  });
}

/** Platforms of the S-train at the far side of the track, or in between both railways. */
export function addTrainStations(b: Builder): void {
  const y = 0.17;
  const height = y - OUT;
  const { sTrain } = LAYOUT.rails;
  S_STATIONS.forEach((_, i) => {
    const at = sTrain.points[sTrain.stations[i]!]!;
    const alongX = i !== 1;
    // At the front and in the east, the steam train passes on the other side of the platform.
    const island = i < 2;
    const depth = island ? 1 : 1.2;
    const side = -1.48;
    const x = alongX ? at.x : at.x + side;
    const z = alongX ? at.z + side : at.z;
    const length = 13.4;
    b.place(x, OUT, z, alongX ? 0 : Math.PI / 2);
    b.box(length, height, depth, COLORS.stone, 0, 0, 0);
    for (const s of island ? [-1, 1] : [1])
      b.box(length, 0.012, 0.1, COLORS.white, 0, height, s * (depth / 2 - 0.12));
    if (island) {
      // Low enough to look over: just signs and lamps.
      for (const s of [-5.4, -1.8, 1.8, 5.4]) {
        b.cone(0.045, 0.035, 1.25, 0x2f8f83, s, height, 0, 5);
        b.box(0.5, 0.07, 0.12, 0x2f8f83, s, height + 1.22, 0);
        for (const k of [-1, 1]) b.ball(0.08, 0xfff3a8, s + k * 0.22, height + 1.2, 0, 0);
      }
    } else
      for (const s of [-3.6, 3.6]) {
        for (const dx of [-1.3, 0, 1.3])
          b.box(0.08, 1.25, 0.08, 0xb23a3a, s + dx, height, -depth / 2 + 0.16);
        b.box(3.4, 0.62, 0.05, COLORS.glass, s, height + 0.3, -depth / 2 + 0.1);
        b.box(3.7, 0.09, 1, COLORS.red, s, height + 1.25, -0.12);
        b.box(3.7, 0.11, 0.07, COLORS.white, s, height + 1.24, 0.36);
      }
    // A picture of a little train on the sign.
    b.box(0.07, 0.95, 0.07, COLORS.metal, 0, height, island ? 0 : -0.45);
    b.box(0.9, 0.5, 0.07, COLORS.teal, 0, height + 0.9, island ? 0 : -0.45);
    b.box(0.6, 0.22, 0.1, COLORS.white, 0, height + 1.06, island ? 0 : -0.45);
    if (alongX) {
      for (const s of [-2.6, 2.6]) addBench(b, x + s, y, z - 0.1);
      addBin(b, x + 4.6, y, z - 0.1);
    }
  });
}

/** A small platform with a shelter at every stop of the light rail, on the far side as well. */
export function addTramStops(b: Builder): void {
  const { lightRail } = LAYOUT.rails;
  TRAM_STOPS.forEach((_, i) => {
    const at = lightRail.points[lightRail.stations[i]!]!;
    const alongX = i === 4;
    const away = 1.06;
    b.place(
      alongX ? at.x : at.x - away,
      OUT,
      alongX ? at.z - away : at.z,
      alongX ? 0 : Math.PI / 2,
    );
    b.box(5.6, 0.2, 0.56, 0xe9e2d3, 0, 0, 0);
    b.box(5.6, 0.012, 0.08, COLORS.white, 0, 0.2, 0.2);
    for (const s of [-1, 0, 1]) b.box(0.06, 1.1, 0.06, 0x2f7d4f, s * 0.95, 0.2, -0.2);
    b.box(1.9, 0.6, 0.035, COLORS.glass, 0, 0.42, -0.2);
    b.box(2.2, 0.07, 0.56, 0x3fae5c, 0, 1.3, -0.04);
    b.box(1.3, 0.05, 0.16, COLORS.wood, 0, 0.44, -0.08);
    b.cone(0.04, 0.04, 1.3, COLORS.metal, 1.9, 0.2, -0.12, 5);
    b.box(0.34, 0.34, 0.05, 0x3fae5c, 1.9, 1.32, -0.12);
    b.box(0.2, 0.12, 0.07, COLORS.white, 1.9, 1.44, -0.12);
  });
}

/** Around the rail yard: a water tower, a signal box and signals. */
export function addYardFurniture(b: Builder): void {
  b.place(26.3, OUT, -40.7);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      b.bar([sx * 0.42, 0, sz * 0.42], [sx * 0.3, 1.75, sz * 0.3], 0.11, COLORS.trunk);
  b.cone(0.62, 0.62, 0.12, COLORS.trunk, 0, 1.7, 0, 12);
  b.cone(0.58, 0.62, 0.85, 0xc98d57, 0, 1.8, 0, 12);
  for (const y of [1.92, 2.4]) b.cone(0.64, 0.64, 0.07, 0x4d5a70, 0, y, 0, 12);
  b.cone(0.74, 0, 0.5, COLORS.red, 0, 2.65, 0, 12);

  b.place(46.6, OUT, -31.75);
  b.box(1.5, 1, 0.8, 0xb65f48, 0, 0, 0);
  b.box(1.6, 0.6, 0.9, COLORS.glass, 0, 1, 0);
  for (const sx of [-1, -0.33, 0.33, 1]) b.box(0.07, 0.6, 0.94, COLORS.white, sx * 0.78, 1, 0);
  b.gable(1.8, 0.4, 1.1, 0x2f8f83, 0, 1.6, 0);
  b.box(0.3, 0.6, 0.05, COLORS.cream, -0.3, 0, 0.4);

  for (const [x, lamp] of [
    [34.6, 0x5be37d],
    [40.4, 0xff5a5f],
    [51.8, 0x5be37d],
  ] as const) {
    b.place(x, OUT, -32.1);
    b.cone(0.05, 0.045, 1.5, COLORS.white, 0, 0, 0, 5);
    b.box(0.24, 0.5, 0.14, COLORS.dark, 0, 1.2, 0);
    b.ball(0.08, lamp, 0, lamp === 0xff5a5f ? 1.32 : 1.56, 0.08, 0);
    b.box(0.6, 0.12, 0.05, COLORS.red, 0.36, 1.72, 0);
    b.box(0.12, 0.13, 0.06, COLORS.white, 0.55, 1.715, 0);
  }
}
