import { Fireworks } from '../src/client/town/life/night.ts';
import { Mesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Effects } from '../src/client/town/effects.ts';
import { LAYOUT } from '../src/client/town/layout.ts';
import type { Site, TapTarget } from '../src/client/town/layoutTypes.ts';
import { Bits } from '../src/client/town/life/bits.ts';
import type { World } from '../src/client/town/life/common.ts';
import type { Part } from '../src/client/town/life/stage.ts';
import { Stage } from '../src/client/town/life/stage.ts';
import { buildZoo, buildZooWest } from '../src/client/town/life/zoo.ts';
import { edgeDistance, type Half, isInside, planZoo } from '../src/client/town/life/zooPlan.ts';
import { zooNotes, ZOO_SOUNDS } from '../src/client/town/life/zooSounds.ts';
import { bridgeHeight, DECK, zooBridges } from '../src/client/town/zooBridges.ts';
import { Mood } from '../src/client/town/mood.ts';
import { createRandom } from '../src/client/town/random.ts';

const FRAME = 1 / 60;

/** One half of the zoo by itself, without the rest of the city. */
function openGates(site: Site, half: Half = 'east') {
  const stage = new Stage();
  const random = createRandom(11);
  const bits = new Bits(stage, random);
  const before = stage.parts.length;
  const targets: (TapTarget & { part: Part })[] = [];
  const world: World = {
    stage,
    during: null,
    fireworks: new Fireworks(new Stage(undefined, true), () => 0.5),
    glow: new Stage(undefined, true),
    mood: new Mood(),
    bits,
    effects: new Effects(),
    layout: {
      ...LAYOUT,
      sites: { ...LAYOUT.sites, zoo: site },
      zooWest: half === 'west' ? site : null,
    },
    locks: [],
    crossings: { setCrossingClosed() {}, isCrossingOccupied: () => false },
    overpasses: [],
    pace: () => 1,
    random,
    tappable(part, height, radius, tap) {
      const target = { position: new Vector3(0, height, 0), radius, tap, part };
      targets.push(target);
      return target;
    },
    play() {},
  };
  const zoo = half === 'west' ? buildZooWest(world, [])! : buildZoo(world);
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

const WEST = LAYOUT.zooWest!;
const HALVES: [Half, Site][] = [
  ['east', LAYOUT.sites.zoo],
  ['west', WEST],
];
const SITES: [string, Site, Half?][] = [
  ['the real site in the west', WEST, 'west'],
  ['the real site', LAYOUT.sites.zoo],
  ['the smallest site', { x: 0, z: 0, turn: 0, width: 24, depth: 17, y: 0 }],
  ['a turned, larger site', { x: 40, z: -70, turn: 0.4, width: 29, depth: 19, y: 0.2 }],
  ['a site seen from its other side', { x: -9, z: 5, turn: 2, width: 25, depth: 18, y: 1 }],
];

describe.each(SITES)('the zoo on %s', (_name, site, half = 'east') => {
  it('gives every animal a home within its enclosure, apart from its neighbors', () => {
    for (const near of [1, -1] as const) {
      const plan = planZoo(site.width, site.depth, near, half);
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
    const { zoo, step, check, targets, random } = openGates(site, half);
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
    const { zoo, step, check, targets } = openGates(site, half);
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

it.each(HALVES)('has at least twenty kinds in the %s, and each one can be tapped', (half, site) => {
  const { zoo, targets } = openGates(site, half);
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

it.each(HALVES)('reacts at once to a tap in the %s', (half, site) => {
  const { zoo, targets, step } = openGates(site, half);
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

it.each(HALVES)('feeds everybody in the %s without upsetting anything', (half, site) => {
  const { zoo, step, check } = openGates(site, half);
  for (let round = 0; round < 3; round++) {
    zoo.feasts.forEach((feast, i) => feast((i % 9) * 0.16));
    for (let i = 0; i < 400; i++) step(FRAME);
    check();
  }
});

it.each(HALVES)('stays small enough for a phone in the %s', (half, site) => {
  const { stage, zoo } = openGates(site, half);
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

it('has bridges that clear every train', () => {
  const bridges = zooBridges(LAYOUT.sites.zoo, WEST);
  expect(bridges).toHaveLength(2);
  for (const bridge of bridges) {
    expect(bridgeHeight(bridge, bridge.east.x)).toBe(0);
    expect(bridgeHeight(bridge, bridge.west.x)).toBeCloseTo(0);
    let crossed = 0;
    for (const line of [LAYOUT.railway, LAYOUT.rails.sTrain.points])
      for (const p of line) {
        if (p.x < bridge.west.x || p.x > bridge.east.x) continue;
        const t = (bridge.east.x - p.x) / (bridge.east.x - bridge.west.x);
        if (Math.abs(p.z - bridge.east.z - (bridge.west.z - bridge.east.z) * t) > 1) continue;
        crossed++;
        for (const side of [-0.9, 0, 0.9])
          expect(bridgeHeight(bridge, p.x + side)).toBeGreaterThan(DECK - 0.05);
      }
    expect(crossed).toBeGreaterThan(1);
  }
});

it('lets the visitors walk around both halves', () => {
  const stage = new Stage();
  const random = createRandom(5);
  const roots: Part[] = [];
  const world: World = {
    stage,
    during: null,
    fireworks: new Fireworks(new Stage(undefined, true), () => 0.5),
    glow: new Stage(undefined, true),
    mood: new Mood(),
    bits: new Bits(stage, random),
    effects: new Effects(),
    layout: LAYOUT,
    locks: [],
    crossings: { setCrossingClosed() {}, isCrossingOccupied: () => false },
    overpasses: [],
    pace: () => 1,
    random,
    tappable(part, height, radius, tap) {
      if (height === 0.5 && radius === 0.32) roots.push(part);
      return { position: new Vector3(), radius, tap };
    },
    play() {},
  };
  const zoo = buildZoo(world);
  stage.build();
  const seen = { east: false, west: false, high: false };
  const at = new Vector3();
  for (let i = 0; i < 12_000; i++) {
    for (const update of zoo.updates) update(0.05, i * 0.05);
    if (i % 20) continue;
    stage.update();
    roots[0]!.locate(at);
    if (at.x > -34) seen.east = true;
    if (at.x < -50) seen.west = true;
    if (at.x < -40 && at.x > -44) {
      seen.high = true;
      expect(at.y).toBeGreaterThan(DECK - 0.1);
    } else if (at.x > -35 || at.x < -49.5) expect(at.y).toBeLessThan(1);
  }
  expect(seen).toEqual({ east: true, west: true, high: true });
});
