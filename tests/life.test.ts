import { describe, expect, it } from 'vitest';
import { Mesh } from 'three';
import { Effects } from '../src/client/town/effects.ts';
import { LAYOUT } from '../src/client/town/layout.ts';
import type { CityLayout } from '../src/client/town/layoutTypes.ts';
import { createLife } from '../src/client/town/life/createLife.ts';
import { findHideout } from '../src/client/town/life/dino.ts';
import { HelicopterFlight, type FlightPhase } from '../src/client/town/life/helipad.ts';
import { newSpot, Track } from '../src/client/town/life/track.ts';
import { OFFSETS, TrainRun } from '../src/client/town/life/train.ts';
import { Procession, type Stroller } from '../src/client/town/life/walkers.ts';
import { RACE_PACE } from '../src/client/town/race.ts';
import { createRandom } from '../src/client/town/random.ts';

const crossings = { setCrossingClosed() {}, isCrossingOccupied: () => false };

const FRAME = 1 / 60;

/** A small city of a different shape, to be sure that nothing depends on the real one. */
function otherLayout(): CityLayout {
  const site = (x: number, z: number, turn: number, width: number, depth: number) => ({
    x,
    z,
    turn,
    width,
    depth,
    y: 0.1,
  });
  const square = (cx: number, cz: number, r: number) => [
    { x: cx - r, z: cz - r },
    { x: cx + r, z: cz - r },
    { x: cx + r, z: cz + r },
    { x: cx - r, z: cz + r },
  ];
  return {
    bounds: { minX: -30, maxX: 30, minZ: -30, maxZ: 30 },
    sites: {
      playground: site(-10, -10, Math.PI / 2, 6, 5),
      farm: site(10, -10, Math.PI, 12, 9),
      fair: site(-10, 10, -Math.PI / 2, 10, 10),
      construction: site(10, 10, 0.4, 8, 6),
      square: site(0, 0, 1, 7, 7),
      football: site(0, 14, 2, 9, 6),
      helipad: site(0, -14, 3, 5, 5),
      pond: site(-20, 0, 4, 8, 6),
      zoo: site(0, 31, 0.1, 26, 18),
      railYard: site(0, -33, 0, 24, 10),
    },
    walkways: [
      { points: square(-10, -10, 6), y: 0.07 },
      { points: square(10, 10, 5), y: 0.07 },
    ],
    railway: square(0, 0, 26).map((p) => ({ ...p, y: 0.3 })),
    station: 2,
    rails: {
      sTrain: { points: square(0, 0, 34).map((p) => ({ ...p, y: 0 })), stations: [1], tunnels: [] },
      metro: { points: square(0, 0, 30).map((p) => ({ ...p, y: 3 })), stations: [1], tunnels: [] },
      lightRail: {
        points: square(0, 0, 22).map((p) => ({ ...p, y: 0 })),
        stations: [1],
        tunnels: [],
      },
    },
    crossings: [],
    railYard: {
      sidings: [-36, -34, -32, -30].map((z) => ({
        points: [
          { x: -16, y: 0.3, z: -26 },
          { x: -11, y: 0.3, z },
          { x: 11, y: 0.3, z },
          { x: 16, y: 0.3, z: -26 },
        ],
        from: 11,
        to: 30,
      })),
    },
    port: {
      level: -1,
      quay: 4,
      jetty: 10,
      berths: [{ x: 4, z: 4 }],
      gate: 18,
      roam: { minX: 19, maxX: 40, minZ: -20, maxZ: 20 },
      rocks: [{ x: 30, z: 0, r: 4.4 }],
      island: { x: 30, z: 0 },
    },
    zooWest: null,
    spooky: null,
    race: null,
    overpasses: [],
    site: null,
    farmland: null,
    perches: [],
    river: { points: square(0, 0, 18).map((p) => ({ ...p, y: -0.5 })), closed: true },
    buildings: [
      { x: -14, z: 14, width: 2, depth: 2, height: 6, turn: 0, kind: 'tower' },
      { x: 14, z: -14, width: 2, depth: 2, height: 1, turn: 1, kind: 'house' },
    ],
  };
}

describe('Track', () => {
  it('has even spacing and unit directions, across the seam as well', () => {
    const track = new Track(LAYOUT.railway, true, 0.8);
    const a = newSpot();
    const b = newSpot();
    for (let s = -5; s < track.length + 5; s += 0.37) {
      track.sample(s, a);
      track.sample(s + 0.5, b);
      expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeGreaterThan(0.48);
      expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeLessThan(0.505);
      expect(Math.hypot(a.tx, a.tz)).toBeCloseTo(1, 5);
    }
  });

  it('keeps the ends of an open line', () => {
    const { points } = LAYOUT.river;
    const track = new Track(points, false, 1);
    const spot = track.sample(-3, newSpot());
    expect(spot.x).toBeCloseTo(points[0]!.x, 3);
    track.sample(1e6, spot);
    expect(spot.z).toBeCloseTo(points[points.length - 1]!.z, 3);
  });

  it('rounds sidewalk corners without leaving the sidewalk', () => {
    for (const { points } of LAYOUT.walkways) {
      const exact = new Track(points, true);
      const smooth = new Track(points, true, 0.5);
      const spot = newSpot();
      for (let s = 0; s < smooth.length; s += 0.2) {
        smooth.sample(s, spot);
        expect(exact.distanceTo(spot.x, spot.z)).toBeLessThan(0.12);
      }
    }
  });
});

describe('Procession', () => {
  it('keeps walkers in order and apart, with everybody stopping at random', () => {
    const random = createRandom(3);
    const length = 24;
    const walkers: Stroller[] = Array.from({ length: 6 }, (_, i) => ({
      s: i * 4,
      speed: 0.4 + random() * 0.8,
      before: i % 3 ? 0.05 : 0.8,
      behind: 0,
      wait: 0,
      moved: 0,
    }));
    const group = new Procession(length, walkers);
    const walked = walkers.map(() => 0);
    for (let i = 0; i < 60 * 600; i++) {
      if (random() < 0.01) walkers[Math.floor(random() * 6)]!.wait = random() * 4;
      group.step(i % 500 === 0 ? 2 : FRAME);
      let around = 0;
      walkers.forEach((w, k) => {
        walked[k]! += w.moved;
        const next = walkers[(k + 1) % 6]!;
        const gap = (next.s - w.s + length) % length;
        around += gap;
        expect(gap).toBeGreaterThanOrEqual(w.before + 0.33);
      });
      expect(around).toBeCloseTo(length, 4);
    }
    for (const distance of walked) expect(distance).toBeGreaterThan(50);
  });
});

describe('TrainRun', () => {
  it('moves smoothly, stops at the station and goes on', () => {
    const run = new TrainRun(LAYOUT);
    const station = LAYOUT.railway[LAYOUT.station]!;
    let stops = 0;
    let before = run.speed;
    let previous = run.s;
    let standing = false;
    for (let t = 0; t < 400; t += FRAME) {
      const moved = run.update(FRAME);
      const forward = (run.s - previous + run.track.length) % run.track.length;
      expect(forward).toBeCloseTo(moved, 5);
      expect(moved).toBeLessThan(0.05 * RACE_PACE);
      expect(Math.abs(run.speed - before)).toBeLessThan(0.36);
      if (run.wait > 0 && !standing) {
        stops++;
        const middle = run.s - (OFFSETS.at(-1)! + 0.875) / 2;
        const spot = run.track.sample(middle, newSpot());
        expect(Math.hypot(spot.x - station.x, spot.z - station.z)).toBeLessThan(0.3);
      }
      standing = run.wait > 0;
      before = run.speed;
      previous = run.s;
    }
    expect(stops).toBeGreaterThanOrEqual(3);
  });

  it('has its cars one after another without overlap', () => {
    for (let i = 1; i < OFFSETS.length; i++)
      expect(OFFSETS[i]! - OFFSETS[i - 1]!).toBeGreaterThan(1.9);
  });

  it('leaves the station when tapped, and survives hammering and pauses', () => {
    const run = new TrainRun(LAYOUT);
    while (run.wait <= 0) run.update(FRAME);
    for (let i = 0; i < 1000; i++) run.rush();
    for (let i = 0; i < 60; i++) run.update(FRAME);
    expect(run.speed).toBeGreaterThan(0.3);
    run.update(1e9);
    expect(run.s).toBeGreaterThanOrEqual(0);
    expect(run.s).toBeLessThan(run.track.length);
  });
});

describe('HelicopterFlight', () => {
  const pad = { x: -17, y: 0.2, z: 0, heading: 1 };
  const round = { x: -2, z: 2, rx: 18, rz: 12 };

  it('goes through its phases without jumps and lands where it started', () => {
    const flight = new HelicopterFlight(pad, round, 7.6);
    const seen: FlightPhase[] = [flight.phase];
    expect(flight.launch()).toBe(true);
    let { x, y, z } = flight;
    let top = 0;
    for (let t = 0; t < 60; t += FRAME) {
      flight.update(FRAME);
      expect(Math.hypot(flight.x - x, flight.y - y, flight.z - z)).toBeLessThan(0.35);
      ({ x, y, z } = flight);
      top = Math.max(top, y);
      if (seen.at(-1) !== flight.phase) seen.push(flight.phase);
    }
    expect(seen).toEqual([
      'parked',
      'starting',
      'rising',
      'cruising',
      'landing',
      'stopping',
      'parked',
    ]);
    expect(top).toBeGreaterThan(9);
    expect([x, y, z]).toEqual([pad.x, pad.y, pad.z]);
    expect(Math.abs(flight.pitch)).toBeLessThan(0.01);
  });

  it('can be sent up again at any moment, also while landing', () => {
    const flight = new HelicopterFlight(pad, round, 7.6);
    const random = createRandom(1);
    let { x, y, z } = flight;
    for (let i = 0; i < 60 * 300; i++) {
      if (random() < 0.02) flight.launch();
      flight.update(FRAME);
      expect(Math.hypot(flight.x - x, flight.y - y, flight.z - z)).toBeLessThan(0.5);
      ({ x, y, z } = flight);
      expect(y).toBeGreaterThanOrEqual(pad.y - 1e-6);
    }
  });

  it('copes with a long gap', () => {
    const flight = new HelicopterFlight(pad, round, 7.6);
    flight.launch();
    flight.update(1e6);
    expect(Number.isFinite(flight.x + flight.y + flight.z + flight.heading)).toBe(true);
  });
});

describe.each([
  ['the real city', LAYOUT],
  ['another city', otherLayout()],
])('createLife in %s', (_name, layout) => {
  const sane = (life: ReturnType<typeof createLife>) => {
    const { bounds } = layout;
    for (const { position: p, radius } of life.targets) {
      expect(Number.isFinite(p.x + p.y + p.z)).toBe(true);
      expect(radius).toBeGreaterThan(0.1);
      expect(p.x).toBeGreaterThan((layout.zooWest ? -70 : bounds.minX) - 12);
      expect(p.x).toBeLessThan(bounds.maxX + 12);
      expect(p.z).toBeGreaterThan((layout.race?.bounds ?? bounds).minZ - 12);
      expect(p.z).toBeLessThan((layout.spooky?.bounds ?? bounds).maxZ + 12);
      expect(p.y).toBeGreaterThan(-4);
      expect(p.y).toBeLessThan(20);
    }
  };

  it('keeps its targets valid for a long time, with odd frame times', { timeout: 20_000 }, () => {
    const effects = new Effects();
    const life = createLife(layout, effects, crossings);
    const random = createRandom(5);
    expect(life.targets.length).toBeGreaterThan(60);
    for (let i = 0; i < 12000; i++) {
      life.update(i % 1000 === 0 ? 1e6 : random() * 0.1);
      if (random() < 0.05) life.targets[Math.floor(random() * life.targets.length)]!.tap();
      if (i % 500 === 0) sane(life);
    }
    for (const dt of [Number.NaN, Infinity, -1, 0]) life.update(dt);
    sane(life);
    life.dispose();
    effects.dispose();
  });

  it('can be hammered', () => {
    const effects = new Effects();
    const life = createLife(layout, effects, crossings);
    for (const target of life.targets) for (let i = 0; i < 1000; i++) target.tap();
    for (let i = 0; i < 300; i++) {
      for (const target of life.targets) target.tap();
      life.update(FRAME);
      effects.update(FRAME);
    }
    sane(life);
    for (let i = 0; i < 1200; i++) life.update(FRAME);
    sane(life);
    life.dispose();
    effects.dispose();
  });
});

describe('the budget', () => {
  it('stays small enough for a phone', () => {
    const effects = new Effects();
    const life = createLife(LAYOUT, effects, crossings);
    let triangles = 0;
    let shadows = 0;
    let meshes = 0;
    const elsewhere = new Map<object, number>();
    life.object.traverse((o) => {
      // Lights by day, and whatever belongs to another season.
      if (!(o instanceof Mesh) || !o.parent!.visible) return;
      // The Halloween neighborhood and the far half of the zoo are only drawn when they are in view.
      if (o.frustumCulled) {
        elsewhere.set(o.parent!, (elsewhere.get(o.parent!) ?? 0) + o.geometry.index!.count / 3);
        return;
      }
      meshes++;
      // Casters also hold simple stand-ins, which are outside the range that is normally drawn.
      const { index, drawRange } = o.geometry;
      const drawn = Math.min(index!.count, drawRange.count) / 3;
      triangles += drawn;
      if (o.castShadow) shadows += index!.count / 3;
    });
    // Two, and two for what belongs to the season.
    expect(meshes).toBeLessThanOrEqual(4);
    expect(triangles).toBeLessThan(235_000);
    expect(shadows).toBeLessThan(66_000);
    expect(Math.max(...elsewhere.values())).toBeGreaterThan(1000);
    expect(Math.max(...elsewhere.values())).toBeLessThan(150_000);
    life.dispose();
    effects.dispose();
  });
});

it('hides the dinosaur away from everything else', () => {
  expect(findHideout(LAYOUT).room).toBeGreaterThan(1.5);
});
