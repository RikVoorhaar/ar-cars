import { Mesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Effects } from '../src/client/town/effects.ts';
import { LAYOUT } from '../src/client/town/layout.ts';
import type { Site, TapTarget } from '../src/client/town/layoutTypes.ts';
import { Bits } from '../src/client/town/life/bits.ts';
import type { World } from '../src/client/town/life/common.ts';
import type { Part } from '../src/client/town/life/stage.ts';
import { Stage } from '../src/client/town/life/stage.ts';
import { buildZoo } from '../src/client/town/life/zoo.ts';
import { edgeDistance, isInside, planZoo } from '../src/client/town/life/zooPlan.ts';
import { zooNotes, ZOO_SOUNDS } from '../src/client/town/life/zooSounds.ts';
import { createRandom } from '../src/client/town/random.ts';

const FRAME = 1 / 60;

/** The zoo by itself, without the rest of the city. */
function openGates(site: Site) {
  const stage = new Stage();
  const random = createRandom(11);
  const bits = new Bits(stage, random);
  const before = stage.parts.length;
  const targets: (TapTarget & { part: Part })[] = [];
  const world: World = {
    stage,
    bits,
    effects: new Effects(),
    layout: { ...LAYOUT, sites: { ...LAYOUT.sites, zoo: site } },
    crossings: { setCrossingClosed() {}, isCrossingOccupied: () => false },
    random,
    tappable(part, height, radius, tap) {
      const target = { position: new Vector3(0, height, 0), radius, tap, part };
      targets.push(target);
      return target;
    },
    play() {},
  };
  const zoo = buildZoo(world);
  stage.build();
  let time = 0;
  const step = (dt: number) => {
    time += dt;
    for (const update of zoo.updates) update(dt, time);
    bits.update(dt);
    stage.update();
  };
  step(0);
  const inside = new Vector3();
  const check = () => {
    for (const { part, position } of targets) {
      part.locate(inside, 0, position.y, 0);
      expect(Number.isFinite(inside.x + inside.y + inside.z)).toBe(true);
      expect(Math.hypot(inside.x - site.x, inside.z - site.z)).toBeLessThan(
        Math.hypot(site.width, site.depth) / 2 + 1,
      );
      expect(inside.y).toBeGreaterThan(site.y - 1);
      expect(inside.y).toBeLessThan(site.y + 5);
    }
    for (const part of stage.parts.slice(before))
      for (const value of part.world) if (!Number.isFinite(value)) throw new Error('lost a part');
  };
  return { zoo, stage, targets, step, check, random };
}

const SITES: [string, Site][] = [
  ['the real site', LAYOUT.sites.zoo],
  ['the smallest site', { x: 0, z: 0, turn: 0, width: 24, depth: 17, y: 0 }],
  ['a turned, larger site', { x: 40, z: -70, turn: 0.4, width: 29, depth: 19, y: 0.2 }],
  ['a site seen from its other side', { x: -9, z: 5, turn: 2, width: 25, depth: 18, y: 1 }],
];

describe.each(SITES)('the zoo on %s', (_name, site) => {
  it('gives every animal a home within its enclosure, apart from its neighbors', () => {
    for (const near of [1, -1] as const) {
      const plan = planZoo(site.width, site.depth, near);
      const around = Array.from({ length: 36 }, (_, i) => (i / 36) * Math.PI * 2);
      const homes = Object.entries(plan.homes);
      for (const [, h] of homes)
        for (const a of around) {
          const x = h.x + Math.cos(a) * h.rx;
          const z = h.z + Math.sin(a) * h.rz;
          const { outline } = plan.rooms[h.room];
          expect(isInside(outline, x, z)).toBe(true);
          expect(edgeDistance(outline, x, z)).toBeGreaterThan(h.radius - 0.06);
        }
      for (const [name, h] of homes)
        for (const [other, k] of homes) {
          if (other <= name || k.room !== h.room) continue;
          for (const a of around)
            for (const b of around)
              expect(
                Math.hypot(
                  h.x + Math.cos(a) * h.rx - k.x - Math.cos(b) * k.rx,
                  h.z + Math.sin(a) * h.rz - k.z - Math.sin(b) * k.rz,
                ),
              ).toBeGreaterThan(h.radius + k.radius - 0.1);
        }
      // Enclosures leave the promenade free, and each other.
      const rooms = Object.values(plan.rooms);
      for (const room of rooms) {
        for (const [x, z] of plan.promenade) {
          expect(isInside(room.outline, x, z)).toBe(false);
          expect(edgeDistance(room.outline, x, z)).toBeGreaterThan(0.3);
        }
        for (const other of rooms)
          if (other !== room)
            for (const [x, z] of room.outline) expect(isInside(other.outline, x, z)).toBe(false);
        for (const [x, z] of room.outline) {
          expect(Math.abs(x)).toBeLessThan(site.width / 2);
          expect(Math.abs(z)).toBeLessThan(site.depth / 2);
        }
      }
    }
  });

  it('keeps the animals at home and apart for a long time', () => {
    const { zoo, step, check, targets, random } = openGates(site);
    const { residents, plan } = zoo;
    let closest = Infinity;
    for (let i = 0; i < 9000; i++) {
      step(random() * 0.1);
      if (random() < 0.05) targets[Math.floor(random() * targets.length)]!.tap();
      if (i % 10) continue;
      for (const r of residents) {
        if (!r.home) continue;
        const h = plan.homes[r.home];
        const out = Math.hypot((r.root.x - h.x) / h.rx, (r.root.z - h.z) / h.rz);
        expect(out).toBeLessThan(1.001);
      }
      for (let a = 0; a < residents.length; a++)
        for (let b = a + 1; b < residents.length; b++) {
          const p = residents[a]!;
          const q = residents[b]!;
          // Parrots fly above each other.
          if (p.kind === 'parrot' && q.kind === 'parrot') continue;
          const d = Math.hypot(p.root.x - q.root.x, p.root.z - q.root.z);
          // Monkeys are parts of their ropes.
          if (p.kind !== 'monkey' && q.kind !== 'monkey')
            closest = Math.min(closest, d - p.radius - q.radius);
        }
      if (i % 500 === 0) check();
    }
    expect(closest).toBeGreaterThan(-0.12);
  });

  it('survives a thousand taps on everything and odd frame times', () => {
    const { zoo, step, check, targets } = openGates(site);
    for (const target of targets) for (let i = 0; i < 1000; i++) target.tap();
    for (let i = 0; i < 200; i++) {
      for (const target of targets) target.tap();
      step(FRAME);
    }
    check();
    for (const dt of [0, 0.1, 1e-9, 0.1, 0]) step(dt);
    check();
    // Everybody calms down: feet on the ground and the right way up.
    for (let i = 0; i < 1500; i++) step(FRAME);
    check();
    for (const r of zoo.residents) if (r.home) expect(Math.abs(r.root.y)).toBeLessThan(0.6);
  });
});

it('has at least twenty kinds of animals, and each one can be tapped', () => {
  const { zoo, targets } = openGates(LAYOUT.sites.zoo);
  const kinds = new Set(zoo.residents.map((r) => r.kind));
  expect(kinds.size).toBeGreaterThanOrEqual(20);
  for (const r of zoo.residents) {
    const reachable = targets.some(({ part }) => {
      for (let p: Part | null = part; p; p = p.parent) if (p === r.root) return true;
      return false;
    });
    expect(reachable, r.id).toBe(true);
  }
});

it('reacts at once to a tap', () => {
  const { zoo, targets, step } = openGates(LAYOUT.sites.zoo);
  const inside = new Set(zoo.residents.map((r) => r.root));
  for (const target of targets) {
    if (!inside.has(target.part)) continue;
    for (let i = 0; i < 30; i++) step(FRAME);
    const below = (p: Part | null): boolean => !!p && (p === target.part || below(p.parent));
    const parts = zoo.world.stage.parts.filter((p) => below(p));
    const pose = () => parts.map((p) => [...p.world]);
    step(FRAME);
    const calm = pose();
    target.tap();
    for (let i = 0; i < 10; i++) step(FRAME);
    const change = pose().reduce(
      (sum, w, i) => sum + w.reduce((s, v, k) => s + Math.abs(v - calm[i]![k]!), 0),
      0,
    );
    const who = zoo.residents.find((r) => r.root === target.part)!.id;
    expect(change, who).toBeGreaterThan(0.2);
  }
});

it('feeds everybody without upsetting anything', () => {
  const { zoo, step, check } = openGates(LAYOUT.sites.zoo);
  for (let round = 0; round < 3; round++) {
    zoo.feasts.forEach((feast, i) => feast((i % 9) * 0.16));
    for (let i = 0; i < 400; i++) step(FRAME);
    check();
  }
});

it('stays small enough for a phone', () => {
  const { stage, zoo } = openGates(LAYOUT.sites.zoo);
  const empty = new Stage();
  new Bits(empty, createRandom(1));
  empty.build();
  expect(stage.triangles - empty.triangles).toBeLessThan(46_000);
  let shadows = 0;
  stage.object.traverse((o) => {
    if (o instanceof Mesh && o.castShadow) shadows += o.geometry.index!.count / 3;
  });
  expect(shadows).toBeLessThan(30_000);
  expect(zoo.world.stage.object.children.length).toBeLessThanOrEqual(2);
});

it('has short sounds that are neither shrill nor loud', () => {
  for (const kind of ZOO_SOUNDS)
    for (const higher of [-3, 0, 8]) {
      const notes = zooNotes(kind, higher);
      expect(notes.length).toBeGreaterThan(0);
      for (const n of notes) {
        expect(n.frequency).toBeGreaterThan(45);
        expect(n.frequency).toBeLessThan(3500);
        expect(n.at + n.length).toBeLessThan(1.6);
        const together = notes
          .filter((m) => m.at <= n.at && m.at + m.length > n.at)
          .reduce((sum, m) => sum + (m.gain ?? 0.3) * (m.pluck ? 0.6 : 1), 0);
        expect(together, kind).toBeLessThan(1.1);
      }
    }
});
