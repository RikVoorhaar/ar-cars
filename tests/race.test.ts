import { Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { Effects } from '../src/client/town/effects.ts';
import { LAYOUT } from '../src/client/town/layout.ts';
import { createLife } from '../src/client/town/life/createLife.ts';
import { RailRun, type Lock, type RailTrain } from '../src/client/town/life/railRun.ts';
import { newSpot } from '../src/client/town/life/track.ts';
import { raceOptions, TrainRun } from '../src/client/town/life/train.ts';
import { createNetwork } from '../src/client/town/network.ts';
import { isRiver } from '../src/client/town/plan.ts';
import { isInRace, isOnBridge, RACE, RACE_PACE, roadHeight } from '../src/client/town/race.ts';
import { createScenery } from '../src/client/town/scenery.ts';
import { covers, surfaceAt } from '../src/client/town/scenery/ground.ts';
import { Traffic } from '../src/client/town/traffic.ts';

type Flat = { x: number; z: number };
const near = (points: readonly Flat[], p: Flat) =>
  Math.min(...points.map((q) => Math.hypot(q.x - p.x, q.z - p.z)));
const { railway, rails } = LAYOUT;
const sTrain = rails.sTrain.points;
const network = createNetwork();

describe('the racing area', () => {
  it('has room for its tracks, the circuit and everything beside them', () => {
    const solid = [RACE.pits, RACE.tower, RACE.podium, RACE.turntable, ...RACE.stands].map((r) => ({
      ...r,
      turn: 0,
    }));
    for (const p of RACE.line.points) {
      expect(isRiver(p.x, p.z, 0.8)).toBe(false);
      expect(near(sTrain, p)).toBeGreaterThan(3);
      expect(near(railway, p)).toBeGreaterThan(1.6);
      expect(solid.some((s) => covers(s, p.x, p.z, 0.75))).toBe(false);
      if (!isOnBridge(p.x, p.z, 0.3)) expect(surfaceAt(p.x, p.z)).toBe('grass');
    }
    for (const s of solid)
      for (let u = -0.5; u <= 0.5; u += 0.1)
        for (let v = -0.5; v <= 0.5; v += 0.1)
          expect(surfaceAt(s.x + u * s.width, s.z + v * s.depth)).toBe('grass');
    for (const d of RACE.diamonds) {
      expect(near(sTrain, d)).toBeLessThan(0.3);
      expect(near(railway, d)).toBeLessThan(0.3);
    }
  });

  it('has a bridge with gentle ends, high enough for the trains below', () => {
    const under = [...RACE.line.points, ...sTrain].filter((p) => isOnBridge(p.x, p.z));
    expect(under.length).toBeGreaterThan(8);
    for (const p of under) expect(roadHeight(-12.5, p.z) - 0.3).toBeGreaterThan(1.9);
    for (let z = -30; z > -66; z -= 0.1)
      expect(Math.abs(roadHeight(-12.5, z) - roadHeight(-12.5, z - 0.1))).toBeLessThan(0.036);
    expect(roadHeight(-12.5, -36)).toBe(0);
    expect(roadHeight(-12.5, -61)).toBeLessThan(0.02);
  });

  it('keeps tracks and streets clear', () => {
    const scenery = createScenery(network);
    const mesh = scenery.object.children.find((m) => m.name === 'race') as Mesh;
    const position = mesh.geometry.getAttribute('position');
    const tracks = [...RACE.line.points, ...railway, ...sTrain];
    const wrong: string[] = [];
    for (let i = 0; i < position.count; i++) {
      const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
      if (y > 0.12 && y < 1.9 && near(tracks, { x, z }) < 0.8) wrong.push(`track ${x} ${y} ${z}`);
      if (y > 0.12 && y < 1.9 && surfaceAt(x, z) === 'road' && !isOnBridge(x, z, 0.2))
        wrong.push(`street ${x} ${y} ${z}`);
    }
    expect(wrong.slice(0, 5)).toEqual([]);
    scenery.dispose();
  });

  it('is visited by cars from the city, and race cars stay there', () => {
    const traffic = new Traffic(network, 4);
    const racers = ['a', 'b', 'c', 'd'];
    racers.forEach((id, i) => traffic.add(id, 2, { race: i % 2 ? 'outer' : 'inner' }));
    const cars = Array.from({ length: 16 }, (_, i) => `car${i}`);
    for (const id of cars) traffic.add(id, 2.2);
    const been = new Set<string>();
    const back = new Set<string>();
    let fastest = 0;
    for (let i = 0; i < 30 * 900; i++) {
      const before = cars.map((id) => traffic.get(id)?.travelled ?? 0);
      traffic.step(1 / 30);
      for (const id of racers) expect(traffic.get(id)!.lane.race).toMatch(/inner|outer/);
      cars.forEach((id, k) => {
        const car = traffic.get(id)!;
        fastest = Math.max(fastest, (car.travelled - before[k]!) * 30);
        expect(car.lane.race).not.toBe('inner');
        if (car.lane.race === 'outer') been.add(id);
        else if (!car.lane.race && been.has(id)) back.add(id);
      });
    }
    expect(back.size).toBeGreaterThan(12);
    expect(fastest).toBeGreaterThan(3 * RACE_PACE * 0.9);
    // More than three laps a minute.
    for (const id of racers) expect(traffic.get(id)!.travelled).toBeGreaterThan(15 * 60 * 4.5);
  });

  it('lets one train at a time cross the other line, and nobody waits for ever', () => {
    const locks: Lock[] = RACE.diamonds.map(() => ({ owner: null }));
    const steam = new TrainRun(LAYOUT, locks).line;
    for (const s of [90, 200, 300]) steam.join(steam.trains[0]!.s + s, 9);
    const red = new RailRun(rails.sTrain, {
      length: 13.7,
      trains: 2,
      cruise: 3.2,
      diamonds: raceOptions(LAYOUT.race, locks)!.diamonds,
    });
    expect(steam.trains.length).toBeGreaterThan(2);
    red.join(red.trains[0]!.s + 60, 8);
    const spot = newSpot();
    const covered = (run: RailRun, t: RailTrain, d: Flat) => {
      for (let k = 0; k <= t.length; k += 0.5) {
        run.track.sample(t.s - k, spot);
        if (Math.hypot(spot.x - d.x, spot.z - d.z) < 1.2) return true;
      }
      return false;
    };
    const still = new Map<RailTrain, number>();
    let longest = 0;
    for (let i = 0; i < 20 * 1800; i++) {
      steam.update(0.05);
      red.update(0.05);
      for (const t of [...steam.trains, ...red.trains]) {
        still.set(t, t.moved > 0 ? 0 : (still.get(t) ?? 0) + 0.05);
        longest = Math.max(longest, still.get(t)!);
        if (i % 200 === 0) (i % 400 ? steam : red).rush(t);
      }
      for (const d of RACE.diamonds)
        expect(
          steam.trains.some((t) => covered(steam, t, d)) &&
            red.trains.some((t) => covered(red, t, d)),
        ).toBe(false);
    }
    expect(longest).toBeLessThan(30);
  });

  it('is full of life that stays there', () => {
    const crossings = { setCrossingClosed() {}, isCrossingOccupied: () => false };
    const life = createLife(LAYOUT, new Effects(), crossings);
    // The railway only comes along.
    const here = life.targets.filter(
      ({ position: p, follow }) => isInRace(p.x, p.z) && !(follow && near(railway, p) < 0.5),
    );
    expect(here.length).toBeGreaterThan(25);
    for (let i = 0; i < 60 * 40; i++) {
      if (i % 25 === 0) here[(i / 25) % here.length]!.tap();
      life.update(1 / 60);
      for (const { position: p } of here) {
        expect(Number.isFinite(p.x + p.y + p.z)).toBe(true);
        if (!isInRace(p.x, p.z)) throw new Error(`left for ${p.x}, ${p.z}`);
      }
    }
    life.dispose();
  });
});
