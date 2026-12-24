import { Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { Effects } from '../src/client/town/effects.ts';
import { LAYOUT } from '../src/client/town/layout.ts';
import type { CrossingControl, TapTarget } from '../src/client/town/layoutTypes.ts';
import { createLife } from '../src/client/town/life/createLife.ts';
import { RailGuests, type GuestLines } from '../src/client/town/life/railGuests.ts';
import { RailRun } from '../src/client/town/life/railRun.ts';
import { Track } from '../src/client/town/life/track.ts';
import { createNetwork } from '../src/client/town/network.ts';
import { createRandom } from '../src/client/town/random.ts';
import { Traffic } from '../src/client/town/traffic.ts';
import type { Vehicle } from '../src/client/vehicle/types.ts';
import { MOST_WAGONS } from '../src/shared/api.ts';
import type { RailRole } from '../src/shared/vehicles/types.ts';

const FRAME = 1 / 60;
const mod = (a: number, n: number) => ((a % n) + n) % n;

class Toy implements Vehicle {
  readonly object = new Object3D();
  hops = 0;
  rolled = 0;
  disposed = 0;
  constructor(readonly length = 2) {}
  update(_dt: number, distance: number): void {
    this.rolled += distance;
  }
  hop(): void {
    this.hops++;
  }
  repaint() {}
  dispose(): void {
    this.disposed++;
  }
}

class Streets implements CrossingControl {
  readonly closed = new Set<number>();
  setCrossingClosed(id: number, closed: boolean): void {
    if (closed) this.closed.add(id);
    else this.closed.delete(id);
  }
  isCrossingOccupied(): boolean {
    return false;
  }
}

const ENGINE: RailRole = { role: 'engine', line: 'railway' };
const WAGON: RailRole = { role: 'wagon', line: 'railway' };
const unit = (line: RailRole['line']): RailRole => ({ role: 'unit', line });

function setUp() {
  const { rails, railway, crossings } = LAYOUT;
  const streets = new Streets();
  const lines = {
    railway: {
      run: new RailRun(
        { points: railway, stations: [LAYOUT.station], tunnels: [] },
        { length: 12, trains: 1, cruise: 2.9 },
      ),
      tunnels: [] as [number, number][],
    },
    metro: {
      run: new RailRun(rails.metro, { length: 7, trains: 3, cruise: 3.8 }),
      tunnels: [] as [number, number][],
    },
    lightRail: {
      run: new RailRun(rails.lightRail, {
        length: 7.1,
        trains: 2,
        cruise: 2.5,
        crossings,
        control: streets,
      }),
      tunnels: [] as [number, number][],
    },
  } satisfies GuestLines;
  const targets: TapTarget[] = [];
  const effects = new Effects();
  const bits = { puff() {}, note() {}, heart() {} } as never;
  const siding = new Track(LAYOUT.railYard.sidings[4]!.points, false);
  const guests = new RailGuests(
    { bits, effects },
    lines,
    { track: siding, from: 0.5, to: siding.length - 0.5 },
    targets,
  );
  const step = (seconds: number, check?: () => void) => {
    for (let t = 0; t < seconds; t += FRAME) {
      for (const { run } of Object.values(lines)) run.update(FRAME);
      guests.update(FRAME);
      check?.();
    }
  };
  const add = (id: string, rail: RailRole, entrance = false) => {
    const cars = rail.role === 'unit' ? [new Toy(), new Toy()] : [new Toy()];
    let taps = 0;
    guests.add(id, cars, rail, { entrance, onTap: () => taps++ });
    return { cars, taps: () => taps };
  };
  const couple = (plan: Record<string, string[]>) => guests.couple(new Map(Object.entries(plan)));
  const train = (id: string) => guests.overview.find((t) => t.ids.includes(id))!;
  return { lines, guests, targets, step, add, couple, train, streets };
}

/** No train on this line overlaps or touches the one before it. */
function apart(run: RailRun): void {
  const { trains, track } = run;
  trains.forEach((t, i) => {
    if (trains.length < 2) return;
    const ahead = trains[(i + 1) % trains.length]!;
    expect(mod(ahead.s - t.s, track.length) - ahead.length).toBeGreaterThan(1.5);
  });
}

describe('guest trains', () => {
  it('couples wagons as planned, and lets the others wait', () => {
    const { add, train, guests, step, lines, couple } = setUp();
    const check = () => apart(lines.railway.run);
    couple({ e1: ['w2', 'w1'] });
    for (const id of ['w1', 'w2', 'w3']) add(id, WAGON);
    step(1, check);
    expect(train('w1').state).toBe('yard');
    add('e1', ENGINE);
    add('e2', ENGINE);
    step(20, check);
    expect(train('e1')).toMatchObject({ ids: ['e1', 'w2', 'w1'], state: 'line' });
    expect(train('w3')).toMatchObject({ ids: ['w3'], state: 'yard' });
    // From one train to another, into the middle, and in another order.
    couple({ e1: ['w1'], e2: ['w2'] });
    step(20, check);
    expect(train('e2').ids).toEqual(['e2', 'w2']);
    couple({ e2: ['w1', 'w3', 'w2'] });
    step(20, check);
    expect(train('e1').ids).toEqual(['e1']);
    expect(train('e2').ids).toEqual(['e2', 'w1', 'w3', 'w2']);
    couple({ e2: ['w2', 'w1', 'w3'] });
    step(20, check);
    expect(train('e2').ids).toEqual(['e2', 'w2', 'w1', 'w3']);
    guests.remove('w1');
    step(3, check);
    expect(train('e2').ids).toEqual(['e2', 'w2', 'w3']);
    guests.remove('e2');
    step(3, check);
    for (const id of ['w2', 'w3']) expect(train(id).state).toBe('yard');
    couple({});
    step(1, check);
    expect(train('w2').ids).toEqual(['w2']);
  });

  it('puts wagons between the halves of a metro', () => {
    const { add, train, guests, step, lines, couple } = setUp();
    const { cars } = add('m', unit('metro'));
    step(10);
    const short = lines.metro.run.trains.map((t) => t.length);
    add('w1', WAGON);
    add('w2', WAGON);
    couple({ m: ['w1', 'w2'] });
    step(20, () => apart(lines.metro.run));
    expect(train('m')).toMatchObject({ ids: ['m', 'w1', 'w2'], line: 'metro', state: 'line' });
    const [front, rear] = cars.map((c) => c.object.position);
    const row = [front!, guests.locate('w1')!, guests.locate('w2')!, rear!];
    for (let i = 1; i < row.length; i++) {
      const d = Math.hypot(row[i]!.x - row[i - 1]!.x, row[i]!.z - row[i - 1]!.z);
      expect(d).toBeGreaterThan(1.7);
      expect(d).toBeLessThan(2.4);
    }
    couple({});
    step(20);
    expect(train('w1').state).toBe('yard');
    expect(lines.metro.run.trains.map((t) => t.length).sort()).toEqual(short.sort());
  });

  it('couples cars without overlap, and moves without jumps', () => {
    const { add, step, guests, couple } = setUp();
    add('e', ENGINE);
    for (let i = 0; i < 5; i++) add(`w${i}`, WAGON);
    couple({ e: ['w0', 'w1', 'w2', 'w3', 'w4'] });
    step(25);
    const ids = ['e', 'w0', 'w1', 'w2', 'w3', 'w4'];
    const before = ids.map((id) => guests.locate(id)!.clone());
    step(120, () => {
      const now = ids.map((id) => guests.locate(id)!);
      now.forEach((p, i) => {
        expect(p.distanceTo(before[i]!)).toBeLessThan(0.1);
        before[i]!.copy(p);
        if (i > 0) expect(p.distanceTo(now[i - 1]!)).toBeGreaterThan(1.7);
        if (i > 0) expect(p.distanceTo(now[i - 1]!)).toBeLessThan(2.4);
      });
    });
  });

  it('parks the oldest ones when a line is full, and brings them back', () => {
    const { add, step, guests, train, lines } = setUp();
    const check = () => apart(lines.metro.run);
    for (let i = 0; i < 6; i++) {
      add(`m${i}`, unit('metro'));
      step(20, check);
    }
    const running = () => guests.overview.filter((t) => t.state === 'line').map((t) => t.ids[0]);
    expect(running().sort()).toEqual(['m2', 'm3', 'm4', 'm5']);
    expect(train('m0').state).toBe('yard');
    expect(train('m1').state).toBe('yard');
    guests.remove('m4');
    step(30, check);
    expect(running().sort()).toEqual(['m1', 'm2', 'm3', 'm5']);
  });

  it('keeps to the crossings and stops of the light rail', () => {
    const { add, step, lines, streets, train } = setUp();
    const { run } = lines.lightRail;
    add('t1', unit('lightRail'), true);
    add('t2', unit('lightRail'), true);
    const streetsAt = LAYOUT.crossings.map((c) => ({ id: c.id, at: run.track.nearest(c.x, c.z) }));
    const stops = new Set<number>();
    step(300, () => {
      apart(run);
      for (const t of run.trains) {
        if (t.length < 5 && t.wait > 0) stops.add(t.station);
        for (const { id, at } of streetsAt)
          if (mod(at + 1.5 - (t.s - t.length), run.track.length) < t.length + 3)
            expect(streets.closed.has(id)).toBe(true);
      }
    });
    expect(train('t1').state).toBe('line');
    expect(train('t2').state).toBe('line');
    expect(stops.size).toBeGreaterThan(3);
  });

  it('turns the rear car around, rolls the wheels and reacts to taps', () => {
    const { add, step, targets } = setUp();
    const { cars, taps } = add('m', unit('metro'));
    step(20);
    const [front, rear] = cars as [Toy, Toy];
    expect(front.rolled).toBeGreaterThan(5);
    expect(rear.rolled).toBeCloseTo(-front.rolled, 3);
    for (let i = 0; i < 100; i++) targets[0]!.tap();
    step(1);
    expect(taps()).toBe(100);
    expect(front.hops).toBeGreaterThan(0);
    expect(rear.hops).toBeGreaterThan(0);
  });

  it('disposes what is removed and ignores unknown ids', () => {
    const { add, step, guests, targets, lines } = setUp();
    const { cars } = add('e', ENGINE);
    step(1);
    guests.remove('nobody');
    expect(guests.locate('nobody')).toBeNull();
    const again = add('e', ENGINE);
    expect((cars[0] as Toy).disposed).toBe(1);
    expect(targets).toHaveLength(1);
    guests.dispose();
    expect((again.cars[0] as Toy).disposed).toBe(1);
    expect(targets).toHaveLength(0);
    expect(lines.railway.run.trains).toHaveLength(1);
  });

  it('survives a day of scanning, coupling and deleting', () => {
    const { add, step, guests, targets, lines, couple, train } = setUp();
    const random = createRandom(11);
    const kinds = [ENGINE, WAGON, WAGON, unit('metro'), unit('lightRail'), unit('sTrain')];
    const ids: string[] = [];
    const engines = new Set<string>();
    let plan: Record<string, string[]> = {};
    for (let i = 0; i < 250; i++) {
      if (random() < 0.55 || ids.length === 0) {
        ids.push(`g${i}`);
        const kind = kinds[Math.floor(random() * kinds.length)]!;
        if (kind !== WAGON) engines.add(`g${i}`);
        add(`g${i}`, kind, random() < 0.5);
      } else guests.remove(ids.splice(Math.floor(random() * ids.length), 1)[0]!);
      if (random() < 0.4) {
        plan = {};
        const pulling = ids.filter((id) => engines.has(id));
        for (const id of ids)
          if (!engines.has(id) && random() < 0.8 && pulling.length > 0) {
            const wagons = (plan[pulling[Math.floor(random() * pulling.length)]!] ??= []);
            if (wagons.length < 5) wagons.splice(Math.floor(random() * 6), 0, id);
          }
        couple(plan);
      }
      step(random() * 3, () => {
        for (const { run } of Object.values(lines)) apart(run);
      });
      for (const { position: p } of targets) expect(Number.isFinite(p.x + p.y + p.z)).toBe(true);
      const seen = guests.overview.flatMap((t) => t.ids).sort();
      expect(seen).toEqual([...ids].sort());
    }
    step(120);
    for (const id of ids)
      if (engines.has(id))
        expect(train(id).ids).toEqual([id, ...(plan[id] ?? []).filter((w) => ids.includes(w))]);
  });
});

it('is part of the life in the city', () => {
  const effects = new Effects();
  const life = createLife(LAYOUT, effects, new Streets());
  const before = life.targets.length;
  const toys = [new Toy(), new Toy()];
  life.trains.add('s', toys, unit('sTrain'), { entrance: true, onTap() {} });
  expect(life.targets.length).toBe(before + 2);
  for (let t = 0; t < 40; t += FRAME) life.update(FRAME);
  expect(toys[0]!.object.visible).toBe(true);
  expect(toys[0]!.rolled).toBeGreaterThan(10);
  life.dispose();
  expect(toys.every((t) => t.disposed === 1)).toBe(true);
  effects.dispose();
});

it('keeps full trains and the cars moving on every line', { timeout: 60_000 }, () => {
  const effects = new Effects();
  const traffic = new Traffic(createNetwork(), 1);
  for (let i = 0; i < 12; i++) traffic.add(`car${i}`, 2.2);
  const life = createLife(LAYOUT, effects, traffic);
  const options = { entrance: false, onTap() {} };
  const plan = new Map<string, string[]>();
  const engines = new Map<string, Toy>();
  for (const line of ['railway', 'sTrain', 'metro', 'lightRail'] as const)
    for (const id of [`${line}1`, `${line}2`]) {
      const cars = line === 'railway' ? [new Toy()] : [new Toy(2.8), new Toy(2.8)];
      life.trains.add(id, cars, line === 'railway' ? ENGINE : unit(line), options);
      engines.set(id, cars[0]!);
      const wagons = Array.from({ length: MOST_WAGONS }, (_, i) => `${id}-${i}`);
      for (const wagon of wagons) life.trains.add(wagon, [new Toy(2.3)], WAGON, options);
      plan.set(id, wagons);
    }
  life.trains.couple(plan);
  for (let t = 0; t < 150; t += 0.05) {
    life.update(0.05);
    traffic.step(0.05);
  }
  for (const [id, engine] of engines) expect(engine.rolled, id).toBeGreaterThan(130);
  for (let i = 0; i < 12; i++) expect(traffic.get(`car${i}`)!.travelled).toBeGreaterThan(200);
  life.dispose();
  effects.dispose();
});
