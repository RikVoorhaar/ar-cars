import { Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { Effects } from '../src/client/town/effects.ts';
import { LAYOUT } from '../src/client/town/layout.ts';
import { createLife } from '../src/client/town/life/createLife.ts';
import { createNetwork } from '../src/client/town/network.ts';
import { isRiver } from '../src/client/town/plan.ts';
import { createScenery } from '../src/client/town/scenery.ts';
import { surfaceAt } from '../src/client/town/scenery/ground.ts';
import { isInSite, SITE } from '../src/client/town/site.ts';
import { Traffic } from '../src/client/town/traffic.ts';

type Flat = { x: number; z: number };
const near = (points: readonly Flat[], p: Flat) =>
  Math.min(...points.map((q) => Math.hypot(q.x - p.x, q.z - p.z)));
const lines = [...LAYOUT.railway, ...LAYOUT.rails.sTrain.points];
const network = createNetwork();

describe('the construction site', () => {
  it('has room for everything beside its streets, away from the water and the trains', () => {
    const { minX, maxX, minZ, maxZ } = SITE.bounds;
    for (let x = minX; x <= maxX; x += 1)
      for (let z = minZ; z <= maxZ; z += 1) {
        expect(isRiver(x, z), `${x}, ${z}`).toBe(false);
        expect(near(lines, { x, z })).toBeGreaterThan(2);
      }
    const { house, trench, plant, bays, huts, rollers } = SITE;
    for (const s of [house, trench, plant, bays, huts, ...rollers])
      for (let u = -0.5; u <= 0.5; u += 0.1)
        for (let v = -0.5; v <= 0.5; v += 0.1)
          expect(surfaceAt(s.x + u * s.width, s.z + v * s.depth)).toBe('grass');
  });

  it('keeps tracks and streets clear', () => {
    const scenery = createScenery(network);
    const mesh = scenery.object.children.find((m) => m.name === 'site') as Mesh;
    const position = mesh.geometry.getAttribute('position');
    const wrong: string[] = [];
    for (let i = 0; i < position.count; i++) {
      const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
      if (!isInSite(x, z)) wrong.push(`outside ${x} ${y} ${z}`);
      if (y > 0.12 && y < 2.4 && surfaceAt(x, z) !== 'grass') wrong.push(`street ${x} ${y} ${z}`);
    }
    expect(wrong.slice(0, 5)).toEqual([]);
    scenery.dispose();
  });

  it('is visited by cars from the city, and its own trucks stay', () => {
    const traffic = new Traffic(network, 6);
    const trucks = ['a', 'b', 'c', 'd'];
    for (const id of trucks) traffic.add(id, 2.55, { home: 'site' });
    const cars = Array.from({ length: 16 }, (_, i) => `car${i}`);
    for (const id of cars) traffic.add(id, 2.2);
    const been = new Set<string>();
    const back = new Set<string>();
    for (let i = 0; i < 30 * 900; i++) {
      // A train every now and then.
      if (i % 900 === 0) traffic.setCrossingClosed(LAYOUT.overpasses[0]!.id, true);
      if (i % 900 === 300) traffic.setCrossingClosed(LAYOUT.overpasses[0]!.id, false);
      traffic.step(1 / 30);
      for (const id of trucks) {
        const { x, z } = traffic.pose(id)!;
        expect(isInSite(x, z)).toBe(true);
      }
      for (const id of cars) {
        const { lane } = traffic.get(id)!;
        if (lane.site) been.add(id);
        else if (been.has(id)) back.add(id);
      }
    }
    expect(back.size).toBeGreaterThan(10);
    for (const id of trucks) expect(traffic.get(id)!.travelled).toBeGreaterThan(15 * 60);
  });

  it('is full of life that stays there', () => {
    const crossings = { setCrossingClosed() {}, isCrossingOccupied: () => false };
    const life = createLife(LAYOUT, new Effects(), crossings);
    const here = life.targets.filter(
      ({ position: p, follow }) => isInSite(p.x, p.z) && !follow && p.y < 9,
    );
    expect(here.length).toBeGreaterThan(40);
    const strays = new Set<string>();
    for (let i = 0; i < 60 * 40; i++) {
      if (i % 25 === 0) here[(i / 25) % here.length]!.tap();
      life.update(1 / 60);
      here.forEach(({ position: p }, k) => {
        if (!Number.isFinite(p.x + p.y + p.z)) throw new Error(`target ${k} is nowhere`);
        if (!isInSite(p.x, p.z)) strays.add(`${k}: ${p.x.toFixed(1)}, ${p.y.toFixed(1)}`);
      });
    }
    // Birds, planes and people out for a walk come and go.
    expect([...new Set([...strays].map((s) => s.split(':')[0]))].length).toBeLessThan(5);
    life.dispose();
  });
});
