import { Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { SEASONS, type Season } from '../src/shared/climate.ts';
import { Effects } from '../src/client/town/effects.ts';
import { FARM, isInFarm, type Crop } from '../src/client/town/farmland.ts';
import { LAYOUT } from '../src/client/town/layout.ts';
import { createLife } from '../src/client/town/life/createLife.ts';
import {
  FieldWay,
  growCell,
  jobAt,
  JOBS,
  newCell,
  progress,
  ROWS,
  type Cell,
} from '../src/client/town/life/fields.ts';
import { Mood } from '../src/client/town/mood.ts';
import { createNetwork } from '../src/client/town/network.ts';
import { isRiver } from '../src/client/town/plan.ts';
import { createScenery } from '../src/client/town/scenery.ts';
import { surfaceAt } from '../src/client/town/scenery/ground.ts';
import { Traffic } from '../src/client/town/traffic.ts';

type Flat = { x: number; z: number };
const near = (points: readonly Flat[], p: Flat) =>
  Math.min(...points.map((q) => Math.hypot(q.x - p.x, q.z - p.z)));
const lines = [...LAYOUT.railway, ...LAYOUT.rails.sTrain.points];
const network = createNetwork();
const crossings = { setCrossingClosed() {}, isCrossingOccupied: () => false };

describe('the farm', () => {
  it('has room for everything beside its streets, away from the water and the trains', () => {
    const { minX, maxX, minZ, maxZ } = FARM.bounds;
    for (let x = minX; x <= maxX; x += 1)
      for (let z = minZ; z <= maxZ; z += 1) {
        expect(isRiver(x, z), `${x}, ${z}`).toBe(false);
        expect(near(lines, { x, z })).toBeGreaterThan(1.8);
      }
    const { fields, house, barn, meadow, shed, orchard } = FARM;
    for (const s of [...fields, house, barn, meadow, shed, orchard])
      for (let u = -0.5; u <= 0.5; u += 0.1)
        for (let v = -0.5; v <= 0.5; v += 0.1)
          expect(surfaceAt(s.x + u * s.width, s.z + v * s.depth)).toBe('grass');
  });

  it('keeps tracks and streets clear', () => {
    const scenery = createScenery(network);
    const mesh = scenery.object.children.find((m) => m.name === 'farm') as Mesh;
    const position = mesh.geometry.getAttribute('position');
    const wrong: string[] = [];
    for (let i = 0; i < position.count; i++) {
      const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
      if (!isInFarm(x, z, 0.3)) wrong.push(`outside ${x} ${y} ${z}`);
      if (y > 0.12 && y < 1.9 && surfaceAt(x, z) !== 'grass') wrong.push(`street ${x} ${y} ${z}`);
    }
    expect(wrong.slice(0, 5)).toEqual([]);
    scenery.dispose();
  });

  it('is visited by cars from the city, and its own tractors stay', () => {
    const traffic = new Traffic(network, 6);
    const tractors = ['a', 'b'];
    for (const id of tractors) traffic.add(id, 3.5, { home: 'farm' });
    const cars = Array.from({ length: 16 }, (_, i) => `car${i}`);
    for (const id of cars) traffic.add(id, 2.2);
    const been = new Set<string>();
    const back = new Set<string>();
    for (let i = 0; i < 30 * 900; i++) {
      traffic.step(1 / 30);
      for (const id of tractors) {
        const { x, z } = traffic.pose(id)!;
        expect(isInFarm(x, z)).toBe(true);
      }
      for (const id of cars) {
        const { lane } = traffic.get(id)!;
        if (lane.farm) been.add(id);
        else if (been.has(id)) back.add(id);
      }
    }
    expect(back.size).toBeGreaterThan(8);
    for (const id of tractors) expect(traffic.get(id)!.travelled).toBeGreaterThan(15 * 60);
  });

  it('is full of life that stays there, in every season', () => {
    for (const season of SEASONS) {
      const mood = new Mood();
      mood.jump(season, 0, {}, 0.5);
      const life = createLife(LAYOUT, new Effects(), crossings, mood);
      const here = life.targets.filter(
        ({ position: p, follow }) => isInFarm(p.x, p.z) && !follow && p.y < 5,
      );
      expect(here.filter((t) => !t.off).length, season).toBeGreaterThan(35);
      const strays = new Set<number>();
      for (let i = 0; i < 60 * 15; i++) {
        mood.jump(season, 0, {}, Math.min(1, i / 850));
        if (i % 9 === 0) here[(i / 9) % here.length]!.tap();
        life.update(1 / 60);
        here.forEach(({ position: p }, k) => {
          if (!Number.isFinite(p.x + p.y + p.z)) throw new Error(`target ${k} is nowhere`);
          if (!isInFarm(p.x, p.z)) strays.add(k);
        });
      }
      expect(strays.size, season).toBeLessThan(6);
      life.dispose();
    }
  });
});

describe('the fields', () => {
  /** A cell somewhere in the middle, with machines that are in time. */
  const cellAt = (crop: Crop, season: Season, age: number): Cell =>
    growCell(newCell(), crop, season, age, (job) => progress(job, age) > 0.5);

  it('grow what the season asks for', () => {
    expect(cellAt('wheat', 'spring', 0.01)).toMatchObject({ soil: 'bare', plant: 0 });
    expect(cellAt('wheat', 'spring', 0.2)).toMatchObject({ soil: 'ploughed', plant: 0 });
    expect(cellAt('wheat', 'spring', 1).plant).toBeGreaterThan(0.5);
    expect(cellAt('wheat', 'summer', 0.4)).toMatchObject({ plant: 1, ripe: 1 });
    expect(cellAt('wheat', 'summer', 0.7)).toMatchObject({ plant: 0, stubble: 1, bale: false });
    expect(cellAt('wheat', 'summer', 1).bale).toBe(true);
    expect(cellAt('wheat', 'autumn', 0.1)).toMatchObject({ stubble: 1, bale: true });
    expect(cellAt('corn', 'summer', 0.6).plant).toBe(1);
    expect(cellAt('corn', 'autumn', 0.6).plant).toBe(0);
    expect(cellAt('tulips', 'spring', 0.5).plant).toBe(1);
    expect(cellAt('tulips', 'summer', 0.6).plant).toBe(0);
    expect(cellAt('pumpkins', 'autumn', 0.3)).toMatchObject({ plant: 1, fruit: 1 });
    expect(cellAt('pumpkins', 'autumn', 0.9)).toMatchObject({ plant: 0, fruit: 0 });
    for (const { crop } of FARM.fields)
      expect(cellAt(crop, 'winter', 0.5)).toMatchObject({ plant: 0, stubble: 0, bale: false });
  });

  it('do not change from one season to the next until somebody works there', () => {
    for (const { crop } of FARM.fields)
      for (const [from, to] of [
        ['spring', 'summer'],
        ['summer', 'autumn'],
      ] as const) {
        const [a, b] = [cellAt(crop, from, 1), cellAt(crop, to, 0)];
        expect(Math.abs(a.plant - b.plant), `${crop} ${to}`).toBeLessThan(0.25);
        expect(a.bale).toBe(b.bale);
        expect(a.stubble).toBe(b.stubble);
      }
  });

  it('have one machine at a time, which passes every piece before its time is over', () => {
    for (const { crop, width, depth } of FARM.fields) {
      const jobs = JOBS[crop];
      for (const job of jobs) {
        expect(job.to).toBeGreaterThan(job.from);
        for (const other of jobs)
          if (other !== job && other.season === job.season)
            expect(other.from >= job.to || other.to <= job.from).toBe(true);
        expect(jobAt(crop, job.season, (job.from + job.to) / 2)).toBe(job);
      }
      for (const waits of [true, false])
        for (const first of [1, -1] as const) {
          const way = new FieldWay(width, depth, first, waits);
          expect(way.cells).toHaveLength(ROWS);
          expect(Math.max(...way.cells.flat()) + 1.7).toBeLessThan(way.length);
          const pose = { x: 0, z: 0, hx: 0, hz: 0, stop: -1, waited: 0 };
          let last = { ...way.pose(0, pose) };
          for (let at = 0; at <= way.length; at += 0.1) {
            const now = way.pose(at, pose);
            expect(Math.hypot(now.x - last.x, now.z - last.z)).toBeLessThan(0.11);
            expect(Math.abs(now.x)).toBeLessThan(width / 2 + 0.7);
            expect(Math.abs(now.z)).toBeLessThan(depth / 2 + 0.7);
            last = { ...now };
          }
          const end = way.pose(way.length, pose);
          const [x, z] = [end.x, end.z];
          way.pose(0, pose);
          expect(Math.hypot(x - pose.x, z - pose.z)).toBeLessThan(0.01);
        }
    }
  });
});
