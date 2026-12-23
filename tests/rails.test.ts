import { Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { Effects } from '../src/client/town/effects.ts';
import { LAYOUT } from '../src/client/town/layout.ts';
import type { Crossing, CrossingControl, RailLine } from '../src/client/town/layoutTypes.ts';
import { createLife } from '../src/client/town/life/createLife.ts';
import { HURRY, RailRun, type RailRunOptions } from '../src/client/town/life/railRun.ts';
import { makeSidings, RailDepot, type Mover } from '../src/client/town/life/railDepot.ts';
import { Shuttle } from '../src/client/town/life/shuttle.ts';
import { newSpot } from '../src/client/town/life/track.ts';
import { createRandom } from '../src/client/town/random.ts';

const FRAME = 1 / 60;
const mod = (a: number, n: number) => ((a % n) + n) % n;

/** Remembers what the light rail asks for; cars are put on crossings by hand. */
class FakeStreets implements CrossingControl {
  readonly closed = new Set<number>();
  readonly occupied = new Set<number>();
  setCrossingClosed(id: number, closed: boolean): void {
    if (closed) this.closed.add(id);
    else this.closed.delete(id);
  }
  isCrossingOccupied(id: number): boolean {
    return this.occupied.has(id);
  }
}

const square = (r: number): RailLine => ({
  points: [
    { x: -r, y: 0, z: -r },
    { x: r, y: 0, z: -r },
    { x: r, y: 0, z: r },
    { x: -r, y: 0, z: r },
  ],
  stations: [],
  tunnels: [],
});
const crossing = (id: number, x: number, z: number): Crossing => ({
  id,
  x,
  z,
  turn: 0,
  index: 0,
  roadWidth: 3,
  half: 0.95,
});

const TRAM: RailRunOptions = { length: 7.08, trains: 2, cruise: 2.5 };

const LINES: [string, RailLine, RailRunOptions][] = [
  ['the S-train', LAYOUT.rails.sTrain, { length: 13.7, trains: 2, cruise: 3.2, brake: 0.8 }],
  ['the metro', LAYOUT.rails.metro, { length: 7, trains: 3, cruise: 3.8, brake: 1.1 }],
  [
    'the light rail',
    LAYOUT.rails.lightRail,
    { ...TRAM, crossings: LAYOUT.crossings, control: new FakeStreets() },
  ],
];

describe.each(LINES)('%s', (_name, line, options) => {
  it('moves smoothly with odd frame times and hammering', () => {
    const run = new RailRun(line, options);
    const random = createRandom(4);
    const spots = run.trains.map((t) => run.track.sample(t.s, newSpot()));
    for (let i = 0; i < 20000; i++) {
      const before = run.trains.map(({ s, speed }) => ({ s, speed }));
      if (random() < 0.02) run.rush(run.trains[Math.floor(random() * run.trains.length)]!);
      const dt = i % 7 === 0 ? 0.1 : random() * 0.04;
      run.update(dt);
      run.trains.forEach((train, k) => {
        const { s, speed } = before[k]!;
        expect(train.s).toBeGreaterThanOrEqual(s);
        expect(train.s - s).toBeLessThan(options.cruise * HURRY * 1.01 * dt + 1e-6);
        // Gentle, apart from the last centimeters before a stop.
        expect(Math.abs(train.speed - speed)).toBeLessThan(1.15 * dt + 0.1);
        const last = spots[k]!;
        const { x, y, z } = last;
        run.track.sample(train.s, last);
        expect(Math.hypot(last.x - x, last.y - y, last.z - z)).toBeLessThan(0.75);
      });
    }
  });

  it('stops at every station, and trains stay apart', () => {
    const run = new RailRun(line, options);
    const round = run.track.length;
    const stops = run.stopsFor(options.length);
    expect(stops.filter((s) => s !== null).length).toBe(line.stations.length);
    expect(run.trains.length).toBe(options.trains);
    const seen = run.trains.map(() => new Set<number>());
    const start = run.trains.map((t) => t.s);
    for (let t = 0; t < 400; t += FRAME) {
      // Somebody keeps tapping one of them.
      if (Math.floor(t) % 3 === 0) run.rush(run.trains[0]!);
      run.update(FRAME);
      run.trains.forEach((train, k) => {
        if (train.wait > 0) {
          seen[k]!.add(train.station);
          expect(Math.abs(mod(train.s - stops[train.station]! + 1, round) - 1)).toBeLessThan(0.01);
        }
        const ahead = run.trains[(k + 1) % run.trains.length]!;
        expect(mod(ahead.s - train.s, round)).toBeGreaterThan(options.length + 1.5);
      });
    }
    for (const stations of seen) expect(stations.size).toBe(line.stations.length);
    run.trains.forEach((train, k) => expect(train.s - start[k]!).toBeGreaterThan(round));
  });

  it('survives a long gap', () => {
    const run = new RailRun(line, options);
    run.update(1e9);
    run.update(0);
    for (const { s, speed } of run.trains) expect(Number.isFinite(s + speed)).toBe(true);
  });
});

/** Whether any part of a tram is on the street itself. */
function isOn(run: RailRun, at: number, half: number): boolean {
  const round = run.track.length;
  return run.trains.some((t) => mod(at + half - (t.s - run.length), round) < run.length + 2 * half);
}

describe('level crossings', () => {
  it.each([
    ['the real city', LAYOUT.rails.lightRail, LAYOUT.crossings],
    [
      'stops beside a street',
      { ...square(15), stations: [1, 3] },
      [crossing(4, 15, -11), crossing(9, 8, 15)],
    ],
    ['streets side by side', square(15), [crossing(1, 0, -15), crossing(2, 6, -15)]],
  ] as [string, RailLine, readonly Crossing[]][])(
    'opens and closes in time in %s',
    (_n, line, crossings) => {
      const streets = new FakeStreets();
      const run = new RailRun(line, { ...TRAM, crossings, control: streets });
      const random = createRandom(9);
      const closedFor = new Map<number, number>();
      const passes = new Map<number, number>();
      const places = crossings.map((c) => ({ id: c.id, at: run.track.nearest(c.x, c.z) }));
      const wasOn = new Map<number, boolean>();
      /** Cars that are still driving off, in seconds. */
      const cars = new Map<number, number>();
      let longest = 0;
      for (let t = 0; t < 900; t += FRAME) {
        for (const { id, at } of places) {
          // Cars come and go while it is open; the last one is off soon after it closes.
          const left = (cars.get(id) ?? 0) - FRAME;
          cars.set(id, !streets.closed.has(id) && random() < 0.02 ? 1.2 : left);
          if (cars.get(id)! > 0) streets.occupied.add(id);
          else streets.occupied.delete(id);
          const on = isOn(run, at, 1.5);
          if (on) {
            expect(streets.closed.has(id)).toBe(true);
            expect(streets.occupied.has(id)).toBe(false);
          }
          if (on && !wasOn.get(id)) passes.set(id, (passes.get(id) ?? 0) + 1);
          wasOn.set(id, on);
          closedFor.set(id, streets.closed.has(id) ? (closedFor.get(id) ?? 0) + FRAME : 0);
          longest = Math.max(longest, closedFor.get(id)!);
        }
        run.update(FRAME);
      }
      for (const { id } of places) expect(passes.get(id)).toBeGreaterThan(5);
      // A tram that needs two streets at once takes a little longer.
      expect(longest).toBeLessThan(run.gates.some((g) => g.members.length > 1) ? 12 : 10);
    },
  );

  it('waits before a street that stays occupied, and lets the cars have a turn', () => {
    const streets = new FakeStreets();
    const run = new RailRun(square(15), {
      ...TRAM,
      crossings: [crossing(7, 0, -15)],
      control: streets,
    });
    const at = run.track.nearest(0, -15);
    streets.occupied.add(7);
    let openings = 0;
    let wasClosed = false;
    for (let t = 0; t < 120; t += FRAME) {
      run.update(FRAME);
      expect(isOn(run, at, 1.5)).toBe(false);
      const closed = streets.closed.has(7);
      if (wasClosed && !closed) openings++;
      wasClosed = closed;
    }
    expect(openings).toBeGreaterThan(5);
    expect(run.trains.every((t) => t.speed === 0 || t.speed < 0.01)).toBe(true);
    streets.occupied.clear();
    let passed = false;
    for (let t = 0; t < 15; t += FRAME) {
      run.update(FRAME);
      passed ||= isOn(run, at, 1.5);
    }
    expect(passed).toBe(true);
  });

  it('never leaves a tram standing on a street', () => {
    const streets = new FakeStreets();
    const run = new RailRun(LAYOUT.rails.lightRail, {
      ...TRAM,
      crossings: LAYOUT.crossings,
      control: streets,
    });
    for (let t = 0; t < 400; t += FRAME) {
      run.update(FRAME);
      for (const train of run.trains)
        if (train.speed === 0)
          for (const { members } of run.gates)
            for (const { at } of members) {
              const past = mod(at + 1.5 - (train.s - run.length), run.track.length);
              expect(past < run.length + 3).toBe(false);
            }
    }
  });
});

describe('the rail yard', () => {
  const setup = () => {
    const line = new RailRun(
      { points: LAYOUT.railway, stations: [LAYOUT.station], tunnels: [] },
      { length: 12, trains: 1, cruise: 2.9, dwell: 5, accelerate: 1.1 },
    );
    const depot = new RailDepot(line, makeSidings(line.track, LAYOUT.railYard));
    depot.sidings[6]!.reserved = true;
    depot.adopt(line.trains[0]!);
    depot.adopt(line.join(line.trains[0]!.s + line.track.length / 2, 8)!);
    [4.6, 5.8, 6.2, 3.8, 3.4].forEach((length, i) => depot.park(length, false, i));
    return { line, depot };
  };
  const middles = ({ nose, length }: Mover) => {
    const n = Math.ceil(length / 1.2);
    return Array.from({ length: n }, (_, i) => nose - ((i + 0.5) * length) / n);
  };

  it('swaps trains without jumps or collisions, however much one taps', () => {
    const { line, depot } = setup();
    expect(depot.movers).toHaveLength(7);
    const random = createRandom(5);
    const [p, q] = [newSpot(), newSpot()];
    const before = depot.movers.map((m) => ({ ...m.sample(m.nose, p) }));
    const parked = new Set<Mover>();
    const close: unknown[] = [];
    let sent = 0;
    for (let i = 0; i < 60 * 1500; i++) {
      // Now and then nobody taps for a while, so that everything can settle.
      const calm = i % 24000 > 9000;
      if (!calm && random() < 0.003) if (depot.tap(depot.movers[Math.floor(random() * 7)]!)) sent++;
      line.update(FRAME);
      depot.update(FRAME);
      depot.movers.forEach((m, k) => {
        m.sample(m.nose, p);
        const from = before[k]!;
        expect(Math.hypot(p.x - from.x, p.z - from.z)).toBeLessThan(0.14);
        Object.assign(from, p);
        if (m.state === 'parked') parked.add(m);
      });
      if (i % 12) continue;
      const places = depot.movers.map((m) => middles(m).map((s) => ({ ...m.sample(s, q) })));
      places.forEach((a, k) => {
        for (const b of places.slice(k + 1))
          for (const u of a)
            for (const v of b) if (Math.hypot(u.x - v.x, u.z - v.z) < 1.2) close.push([i, k, u, v]);
      });
      if (i % 24000 === 23999 - 11) {
        expect(depot.due).toBe(0);
        expect(depot.movers.filter((m) => m.state !== 'parked')).toHaveLength(2);
      }
    }
    expect(close.slice(0, 3)).toEqual([]);
    expect(sent).toBeGreaterThan(20);
    expect(parked.size).toBe(7);
  }, 60_000);

  it('shunts to and fro without jerks', () => {
    const shuttle = new Shuttle(9);
    const random = createRandom(2);
    let { at, speed } = shuttle;
    let far = 0;
    let trips = 0;
    for (let i = 0; i < 20000; i++) {
      if (random() < 0.01) shuttle.go();
      shuttle.update(FRAME);
      expect(Math.abs(shuttle.at - at)).toBeLessThan(0.03);
      expect(Math.abs(shuttle.speed - speed)).toBeLessThan(0.08);
      expect(shuttle.at).toBeGreaterThanOrEqual(0);
      expect(shuttle.at).toBeLessThanOrEqual(9);
      if (shuttle.at === 9 && at !== 9) trips++;
      ({ at, speed } = shuttle);
      far = Math.max(far, at);
    }
    expect(far).toBe(9);
    expect(trips).toBeGreaterThan(5);
  });
});

it(
  'gives every moving train targets that move smoothly, also below ground',
  { timeout: 20_000 },
  () => {
    const effects = new Effects();
    const life = createLife(LAYOUT, effects, new FakeStreets());
    const travellers = life.targets.filter((t) => t.follow);
    // Two of 7 cars, three of 3, two of 5, and the steam train.
    expect(travellers.length).toBeGreaterThanOrEqual(2 * 4 + 3 * 3 + 2 * 3);
    let deepest = 0;
    const before = travellers.map((t) => t.position.clone());
    for (let i = 0; i < 60 * 90; i++) {
      if (i % 200 === 0) travellers[i % travellers.length]!.tap();
      life.update(FRAME);
      travellers.forEach(({ position: p }, k) => {
        expect(Number.isFinite(p.x + p.y + p.z)).toBe(true);
        expect(p.distanceTo(before[k]!)).toBeLessThan(0.26);
        deepest = Math.min(deepest, p.y);
        before[k]!.copy(p);
      });
    }
    expect(deepest).toBeLessThan(-1);
    let meshes = 0;
    life.object.traverse((o) => {
      if (o instanceof Mesh && !o.frustumCulled && o.parent!.visible) meshes++;
    });
    // Two for all year, and two for this season.
    expect(meshes).toBeLessThanOrEqual(4);
    life.dispose();
    effects.dispose();
  },
);
