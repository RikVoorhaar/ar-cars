import { Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { Effects } from '../src/client/town/effects.ts';
import { LAYOUT } from '../src/client/town/layout.ts';
import { createLife } from '../src/client/town/life/createLife.ts';
import { createNetwork, overlapDepth } from '../src/client/town/network.ts';
import { isRiver } from '../src/client/town/plan.ts';
import { covers } from '../src/client/town/scenery/ground.ts';
import { createScenery } from '../src/client/town/scenery.ts';
import { isInSpooky, isSpookyPaved, SPOOKY } from '../src/client/town/spooky.ts';
import { Traffic } from '../src/client/town/traffic.ts';

const { line, streets, nodes, houses, graveyards, pumpkins, platform, walkways, promenade } =
  SPOOKY;
const crossings = { setCrossingClosed() {}, isCrossingOccupied: () => false };
type Flat = { x: number; z: number };
const near = (points: readonly Flat[], p: Flat) =>
  Math.min(...points.map((q) => Math.hypot(q.x - p.x, q.z - p.z)));
const solid = [
  ...houses,
  ...graveyards,
  ...pumpkins,
  platform,
  { ...SPOOKY.mansion, turn: 0 },
  { ...SPOOKY.stationHouse, turn: 0 },
];

describe('the Halloween neighborhood', () => {
  it('lies on dry land across the tracks', () => {
    for (const p of line.points) {
      expect(isRiver(p.x, p.z, 0.8)).toBe(false);
      expect(isInSpooky(p.x, p.z)).toBe(true);
      expect(isSpookyPaved(p.x, p.z, 0.9)).toBe(false);
      expect(near(LAYOUT.rails.sTrain.points, p)).toBeGreaterThan(3);
      expect(solid.some((s) => covers(s, p.x, p.z, 0.75))).toBe(false);
    }
    expect(line.stations).toHaveLength(1);
  });

  it('gives everything a place of its own', () => {
    solid.forEach((a, i) => {
      for (let u = -0.5; u <= 0.5; u += 0.1)
        for (let v = -0.5; v <= 0.5; v += 0.1) {
          const [du, dv] = [u * a.width, v * a.depth];
          const x = a.x + du * Math.cos(a.turn) + dv * Math.sin(a.turn);
          const z = a.z - du * Math.sin(a.turn) + dv * Math.cos(a.turn);
          expect(isSpookyPaved(x, z), `${i}: ${x}, ${z}`).toBe(false);
          expect(near(LAYOUT.rails.sTrain.points, { x, z })).toBeGreaterThan(0.85);
          expect(solid.some((b, k) => k !== i && covers(b, x, z))).toBe(false);
        }
    });
  });

  it('keeps tracks, streets and sidewalks clear', () => {
    const scenery = createScenery(createNetwork());
    const wrong: string[] = [];
    const paths = [...walkways, promenade].flatMap(({ points }) =>
      points.flatMap((a, i) => {
        const b = points[(i + 1) % points.length]!;
        const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.25);
        return Array.from({ length: n }, (_, k) => ({
          x: a.x + ((b.x - a.x) * k) / n,
          z: a.z + ((b.z - a.z) * k) / n,
        }));
      }),
    );
    for (const p of paths) expect(isSpookyPaved(p.x, p.z)).toBe(true);
    for (const mesh of scenery.object.children as Mesh[]) {
      if (mesh.name !== 'spooky') continue;
      const position = mesh.geometry.getAttribute('position');
      for (let i = 0; i < position.count; i++) {
        const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
        if (y > 0.12 && y < 1.6 && near(line.points, { x, z }) < 0.8) wrong.push(`track ${x} ${z}`);
        if (y > 0.12 && y < 1 && near(paths, { x, z }) < 0.18) wrong.push(`walk ${x} ${z}`);
        if (y > 0.12 && y < 1.6 && isSpookyPaved(x, z, -0.56)) wrong.push(`street ${x} ${z}`);
      }
    }
    expect(wrong.slice(0, 10)).toEqual([]);
    scenery.dispose();
  });

  it('keeps witches and the bone car moving, without bumping into each other', () => {
    const traffic = new Traffic(createNetwork(nodes, streets), 5);
    const cars = ['a', 'b', 'c', 'd', 'e'].map((id, i) => ({ id, length: i ? 1.8 : 2.2 }));
    for (const { id, length } of cars) traffic.add(id, length);
    for (let i = 0; i < 60 * 240; i++) {
      if (i % 400 === 0) traffic.boost(cars[(i / 400) % 5]!.id);
      traffic.step(1 / 60);
      if (i % 6) continue;
      cars.forEach((a, k) => {
        for (const b of cars.slice(k + 1)) {
          const [p, q] = [traffic.pose(a.id)!, traffic.pose(b.id)!];
          expect(overlapDepth(p, a.length, 0.9, q, b.length, 0.9)).toBeLessThan(0.02);
        }
      });
    }
    for (const { id } of cars) expect(traffic.get(id)!.travelled).toBeGreaterThan(300);
  });

  it('is full of life that stays there', () => {
    const life = createLife(LAYOUT, new Effects(), crossings);
    const here = life.targets.filter((t) => isInSpooky(t.position.x, t.position.z));
    expect(here.length).toBeGreaterThan(70);
    expect(here.filter((t) => t.follow)).toHaveLength(4);
    for (let i = 0; i < 60 * 40; i++) {
      if (i % 90 === 0) here[(i / 90) % here.length]!.tap();
      life.update(1 / 60);
      for (const { position: p } of here) {
        expect(Number.isFinite(p.x + p.y + p.z)).toBe(true);
        if (!isInSpooky(p.x, p.z)) throw new Error(`left for ${p.x}, ${p.z}`);
      }
    }
    for (const target of here) target.tap();
    life.update(1 / 60);
    life.dispose();
  });
});
