import * as THREE from 'three';
import type { Season } from '../../../shared/climate.ts';
import { HILL, hillHeight } from '../scenery/landmarks.ts';
import { SPOTS } from '../seasonSpots.ts';
import { grazing } from './animals.ts';
import {
  BRIGHT,
  Hop,
  newVector,
  pick,
  TO_CAMERA,
  Wander,
  type Actor,
  type World,
} from './common.ts';
import { Person, randomLook } from './person.ts';
import { sculpt, type Sculpt } from './sculpt.ts';
import { playGlide, playGlitter, playSoft, playSqueak } from './seasonSounds.ts';
import type { Part } from './stage.ts';

const EYE = 0x2b2430;
const SNOW = 0xffffff;
const spot = newVector();
type Spot = { x: number; z: number };
/** Outside the sidewalks. */
const GRASS = 0.02;

/** What people and animals do in one season only. */
export function createSeasons(world: World): Actor {
  if (!world.during) return { update() {} };
  const plan: readonly [Season, readonly ((world: World) => Actor)[]][] = [
    ['spring', [createLambs, createRabbits]],
    ['summer', [createPools, createSprinkler]],
    ['autumn', [createKites, createLeafHeaps, createHedgehogs]],
    ['winter', [createSkaters, createSnowmen, createSledges]],
  ];
  const all = plan.map(([season, creators]) => ({
    season,
    actors: creators.map((create) => create(world.during!(season))),
  }));
  return {
    update(dt, time) {
      for (const { season, actors } of all)
        if (world.mood.share[season] > 0) for (const actor of actors) actor.update(dt, time);
    },
  };
}

const child = (world: World, parent: Part | null, size = 1) =>
  new Person(world, { ...randomLook(world.random, true), hat: 'none' }, parent, size);

// Spring

function createLambs(world: World): Actor {
  const { farm } = world.layout.sites;
  const root = world.stage.part(null).at(farm.x, farm.y, farm.z).turn(0, farm.turn, 0);
  const homes = [
    [-0.34, 0.3],
    [-0.2, 0.36],
    [-0.1, 0.24],
    [-0.02, 0.38],
    [0.3, 0.1],
  ] as const;
  const lambs = homes.map(([x, z], i) =>
    grazing(
      world,
      'sheep',
      root,
      0.55,
      { x: x * farm.width, z: z * farm.depth, rx: 0.5, rz: 0.3 },
      `lamb${i}`,
    ),
  );
  return {
    update(dt) {
      for (const lamb of lambs) lamb(dt);
    },
  };
}

function rabbit(color: number): { body: Sculpt; ears: Sculpt } {
  const inner = 0xffb3c7;
  return {
    body: sculpt()
      .ball(0.16, color, 0, 0.16, -0.04, [0.9, 0.95, 1.2], 8)
      .ball(0.125, color, 0, 0.29, 0.13, undefined, 8)
      .ball(0.07, SNOW, 0, 0.18, -0.24, undefined, 6)
      .ball(0.05, SNOW, 0, 0.26, 0.235, [1.2, 0.8, 0.7], 6)
      .dot(0.018, 0xff7f9d, 0, 0.29, 0.27)
      .dot(0.025, EYE, -0.075, 0.32, 0.215, [0.8, 1.3, 0.8])
      .dot(0.025, EYE, 0.075, 0.32, 0.215, [0.8, 1.3, 0.8])
      .ball(0.055, color, -0.08, 0.04, 0.09, [0.8, 0.6, 1.5], 5)
      .ball(0.055, color, 0.08, 0.04, 0.09, [0.8, 0.6, 1.5], 5),
    ears: sculpt()
      .ball(0.045, color, -0.05, 0.13, 0, [0.9, 3, 0.6], 6)
      .ball(0.045, color, 0.05, 0.13, 0, [0.9, 3, 0.6], 6)
      .ball(0.03, inner, -0.05, 0.13, 0.017, [0.8, 3, 0.5], 5)
      .ball(0.03, inner, 0.05, 0.13, 0.017, [0.8, 3, 0.5], 5),
  };
}

/** Rabbits that hop around between painted eggs. */
function createRabbits(world: World): Actor {
  const { stage, bits, random } = world;
  const colors = [0xb98a62, 0xf3e6d3, 0x9a8f8c, 0x7d5a44];
  const homes: Spot[] = [SPOTS.east, SPOTS.fair, SPOTS.quarter, SPOTS.castle, SPOTS.metro];
  const nest = (at: Spot) => {
    const s = sculpt().tube(0.32, 0.24, 0.14, 0xd9b566, 0, 0.07, 0, undefined, 9);
    for (let i = 0; i < 5; i++) {
      const a = i * 1.26;
      const r = i < 4 ? 0.15 : 0;
      s.ball(
        0.085,
        BRIGHT[(i * 3) % 8]!,
        Math.sin(a) * r,
        0.2,
        Math.cos(a) * r,
        [0.85, 1.2, 0.85],
        7,
      );
      s.tube(0.078, 0.078, 0.025, SNOW, Math.sin(a) * r, 0.2, Math.cos(a) * r, undefined, 7, true);
    }
    const part = stage.part(s, { shadow: true }).at(at.x + 0.5, GRASS, at.z + 0.5);
    const hop = new Hop(1.6);
    world.tappable(part, 0.2, 0.35, () => {
      hop.bounce();
      playGlitter('eggs');
      for (let i = 0; i < 4; i++) bits.splash(part.x, 0.4, part.z, 3, 2.6, 1, BRIGHT[i * 2]!);
    });
    return { part, hop };
  };
  const nests = homes.map(nest);
  const rabbits = homes.flatMap((home, h) =>
    Array.from({ length: h % 2 ? 2 : 1 }, (_, i) => {
      const { body, ears } = rabbit(pick(colors, random));
      const root = stage.part(null);
      const part = stage.part(body, { parent: root, shadow: true });
      const ear = stage.part(ears, { parent: part }).at(0, 0.36, 0.1);
      const wander = new Wander(
        { x: home.x - 0.2, z: home.z - 0.3, rx: 0.8, rz: 0.7 },
        0.8,
        random,
        2.6,
      );
      const hop = new Hop(2.8);
      const size = i ? 0.95 : 1.3;
      const one = { root, part, ear, wander, hop, size, happy: 0 };
      world.tappable(root, 0.25, 0.35, () => {
        hop.bounce();
        one.happy = 1;
        wander.stay(1);
        playSqueak(`rabbit${h}`);
        bits.heart(root.x, 0.8, root.z, 1);
      });
      return one;
    }),
  );
  return {
    update(dt, time) {
      for (const { part, hop } of nests) {
        hop.update(dt);
        hop.apply(part, GRASS);
      }
      rabbits.forEach((one, i) => {
        const { root, part, ear, wander, hop, size } = one;
        wander.update(dt);
        hop.update(dt);
        one.happy = Math.max(0, one.happy - dt);
        const jump = wander.moving ? Math.abs(Math.sin(wander.walked * 7)) : 0;
        root.at(wander.x, GRASS + jump * 0.16, wander.z);
        root.ry = one.happy > 0 ? TO_CAMERA : wander.heading;
        hop.apply(root, root.y, size);
        part.rx = wander.moving ? Math.cos(wander.walked * 7) * -0.2 : 0;
        ear.rx = -0.25 - jump * 0.6 + (Math.sin(time * 0.9 + i * 2) > 0.94 ? 0.35 : 0);
      });
    },
  };
}

// Summer

/** Paddling pools with children who splash. */
function createPools(world: World): Actor {
  const { stage, bits, random } = world;
  const pools = [SPOTS.east, SPOTS.fair, SPOTS.metro].map((at, k) => {
    const root = stage.part(null).at(at.x, GRASS, at.z);
    const s = sculpt();
    const R = 0.95;
    [BRIGHT[(k * 2 + 2) % 8]!, 0xfff6d8, BRIGHT[(k * 2 + 1) % 8]!].forEach((color, i) =>
      s.ring(R, 0.11, color, 0, 0.1 + i * 0.13, 0, [Math.PI / 2, 0, 0], 20),
    );
    s.disc(R, 0x5cc8f2, 0, 0.3, 0).disc(R * 0.7, 0x86dbfa, 0.05, 0.306, 0.05);
    stage.part(s, { parent: root, shadow: true });
    const duck = stage.part(
      sculpt()
        .ball(0.13, 0xffd93d, 0, 0.06, 0, [0.9, 0.8, 1.2], 7)
        .ball(0.09, 0xffd93d, 0, 0.2, 0.09, undefined, 7)
        .ball(0.04, 0xff8c2e, 0, 0.18, 0.18, [1.1, 0.5, 1], 5)
        .dot(0.018, EYE, -0.045, 0.23, 0.16)
        .dot(0.018, EYE, 0.045, 0.23, 0.16),
      { parent: root },
    );
    const kids = [0.6, 2.6, 4.5].map((a, i) => {
      const kid = child(world, root);
      kid.root.at(Math.sin(a) * 0.55, 0.06, Math.cos(a) * 0.55).turn(0, a + Math.PI, 0);
      return { kid, a, next: 1 + i * 1.3 };
    });
    const splash = (x: number, z: number, n = 8) => {
      root.locate(spot, x, 0.4, z);
      bits.splash(spot.x, spot.y, spot.z, n, 2.6, 0.9);
    };
    let party = 0;
    world.tappable(root, 0.35, 1.1, () => {
      party = 2.5;
      for (const { kid } of kids) kid.cheer();
      splash(0, 0, 18);
      world.play('splash', `pool${k}`);
      world.play('giggle', `pool${k}`);
    });
    return {
      update(dt: number, time: number) {
        party = Math.max(0, party - dt);
        duck.at(
          Math.sin(time * 0.3 + k) * 0.25,
          0.3 + Math.sin(time * 2.5) * 0.02,
          Math.cos(time * 0.4) * 0.22,
        );
        duck.ry = time * 0.3;
        for (const one of kids) {
          one.kid.sit(dt, party > 0);
          one.kid.root.y = 0.08 + (party > 0 ? Math.abs(Math.sin(time * 9 + one.a)) * 0.12 : 0);
          one.next -= dt * (party > 0 ? 5 : 1);
          if (one.next > 0) continue;
          one.next = 2.5 + random() * 3;
          splash(Math.sin(one.a) * 0.3, Math.cos(one.a) * 0.3);
        }
      },
    };
  });
  return {
    update(dt, time) {
      for (const pool of pools) pool.update(dt, time);
    },
  };
}

/** A lawn sprinkler with a child that runs around it. */
function createSprinkler(world: World): Actor {
  const { stage, bits } = world;
  const { x, z } = SPOTS.quarter;
  const root = stage.part(null).at(x, GRASS, z);
  const head = stage.part(
    sculpt()
      .tube(0.1, 0.16, 0.12, BRIGHT[0], 0, 0.06, 0)
      .tube(0.03, 0.03, 0.3, 0xffd23f, 0, 0.22, 0)
      .bar([-0.28, 0.34, 0], [0.28, 0.34, 0], 0.035, 0xffd23f),
    { parent: root, shadow: true },
  );
  const kids = [child(world, root), child(world, root)];
  let fast = 0;
  let drop = 0;
  let turn = 0;
  let run = 0;
  world.tappable(root, 0.4, 0.8, () => {
    fast = 3;
    for (const kid of kids) kid.cheer();
    world.play('whee', 'sprinkler');
    world.play('splash', 'sprinkler');
  });
  return {
    update(dt) {
      fast = Math.max(0, fast - dt);
      turn += dt * (fast > 0 ? 9 : 3);
      head.ry = turn;
      const step = dt * 0.9;
      run += step;
      kids.forEach((kid, i) => {
        const a = run + i * Math.PI;
        kid.root.x = Math.sin(a) * 0.95;
        kid.root.z = Math.cos(a) * 0.95;
        kid.walk(dt, step * 0.95, a + Math.PI / 2);
      });
      drop -= dt;
      if (drop > 0) return;
      drop = fast > 0 ? 0.03 : 0.09;
      for (const side of [0, Math.PI]) {
        const a = turn + Math.PI / 2 + side;
        root.locate(spot, Math.sin(a) * 0.5, 0.5, Math.cos(a) * 0.5);
        bits.splash(spot.x, spot.y, spot.z, 1, fast > 0 ? 3.4 : 2.2, 1.2);
      }
    },
  };
}

// Autumn

function kiteShape(a: number, b: number): Sculpt {
  const s = sculpt();
  const half = (color: number, points: [number, number][]) =>
    s.add(
      new THREE.ShapeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)))),
      color,
    );
  half(a, [
    [0, 0],
    [0.42, 0],
    [0, 0.45],
  ]);
  half(b, [
    [0, 0],
    [0, 0.45],
    [-0.42, 0],
  ]);
  half(b, [
    [0, 0],
    [0, -0.7],
    [0.42, 0],
  ]);
  half(a, [
    [0, 0],
    [-0.42, 0],
    [0, -0.7],
  ]);
  s.dot(0.045, EYE, -0.13, 0.06, 0.02, [1, 1.3, 0.4]);
  s.dot(0.045, EYE, 0.13, 0.06, 0.02, [1, 1.3, 0.4]);
  s.ring(0.1, 0.02, EYE, 0, -0.06, 0.02, [0, 0, Math.PI], 8, Math.PI);
  return s;
}

/** Children who fly a kite, with a friendly face and a long tail. */
function createKites(world: World): Actor {
  const { stage, bits, mood } = world;
  const kites = [SPOTS.east, SPOTS.fair, SPOTS.metro, SPOTS.hill].map((at, k) => {
    const kid = child(world, null);
    kid.root.at(at.x, 0, at.z);
    kid.ground = GRASS;
    const colors = [BRIGHT[(k * 3) % 8]!, BRIGHT[(k * 3 + 1) % 8]!] as const;
    const kite = stage.part(kiteShape(...colors)).scale(1.7);
    const tail = Array.from({ length: 5 }, (_, i) =>
      stage
        .part(
          sculpt()
            .cone(0.09, 0.13, colors[i % 2]!, -0.07, 0, 0, [0, 0, -Math.PI / 2], 4)
            .cone(0.09, 0.13, colors[i % 2]!, 0.07, 0, 0, [0, 0, Math.PI / 2], 4),
        )
        .scale(1.2),
    );
    const string = stage.part(sculpt().box(0.018, 0.018, 1, SNOW, 0, 0, 0.5));
    const one = { trick: 0 };
    const tap = () => {
      if (one.trick <= 0) one.trick = 2.4;
      kid.cheer();
      playGlide(`kite${k}`, 1 + k * 0.12);
      bits.heart(kid.root.x, 1.3, kid.root.z, 1);
    };
    world.tappable(kid.root, 0.5, 0.4, tap);
    world.tappable(kite, 0, 0.9, tap);
    return {
      update(dt: number, time: number) {
        one.trick = Math.max(0, one.trick - dt);
        const t = time * (0.7 + mood.weather.wind * 0.4) + k * 1.9;
        const loop = one.trick > 0 ? (1 - one.trick / 2.4) * Math.PI * 4 : 0;
        // The wind blows to the upper left on the screen, so that it never hangs before the child.
        const x = at.x - 1.9 + Math.sin(t) * 0.5 + Math.sin(loop) * 0.9;
        const z = at.z - 1.2 + Math.cos(t * 0.8) * 0.4 - Math.sin(loop) * 0.9;
        const y = 4.3 + Math.sin(t * 1.3) * 0.35 + (1 - Math.cos(loop)) * 0.6;
        kite.at(x, y, z).turn(-0.35, TO_CAMERA, Math.sin(t * 1.6) * 0.3 - loop);
        kid.walk(dt, 0, TO_CAMERA + Math.PI * 0.9);
        // Arms up, holding the string.
        kid.arms[1].turn(-2.4, 0, 0.2);
        const from = kid.arms[1].locate(spot, 0, -0.22, 0);
        const [dx, dy, dz] = [x - from.x, y - from.y, z - from.z];
        const flat = Math.hypot(dx, dz);
        string.at(from.x, from.y, from.z).turn(-Math.atan2(dy, flat), Math.atan2(dx, dz), 0);
        string.sz = Math.hypot(flat, dy);
        const down = Math.sin(t * 1.6) * 0.3 - loop;
        tail.forEach((bow, i) => {
          const far = 1.25 + i * 0.3;
          const side = Math.sin(down) * far + Math.sin(t * 5 - i) * 0.09 * i;
          bow.at(x + Math.SQRT1_2 * side, y - Math.cos(down) * far * 0.95, z - Math.SQRT1_2 * side);
          bow.turn(0, TO_CAMERA, Math.sin(t * 5 - i) * 0.5);
        });
      },
    };
  });
  return {
    update(dt, time) {
      for (const kite of kites) kite.update(dt, time);
    },
  };
}

const LEAVES = [0xe8642c, 0xf2a52c, 0xc8432f, 0xf7cf3a] as const;

/** Heaps of leaves with a child in them, that pops up when tapped, and someone with a rake. */
function createLeafHeaps(world: World): Actor {
  const { stage, bits, random } = world;
  const heaps = [SPOTS.quarter, SPOTS.football, SPOTS.south].map((at, k) => {
    const s = sculpt().dome(0.62, LEAVES[k % 4]!, 0, -0.12, 0, 0.5, undefined, 9);
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4;
      const r = 0.1 + i * 0.024;
      s.dot(
        0.13,
        LEAVES[i % 4]!,
        Math.cos(a) * r,
        Math.max(0.03, 0.52 - (r / 0.62) ** 2 * 0.42),
        Math.sin(a) * r,
        [1.2, 0.5, 1],
      );
    }
    const heap = stage.part(s, { shadow: true }).at(at.x, GRASS, at.z);
    const kid = child(world, null);
    kid.root.at(at.x, 0, at.z);
    const hop = new Hop(1.4);
    let out = 0;
    let peek = 2 + k * 2;
    world.tappable(heap, 0.35, 0.65, () => {
      hop.bounce();
      out = 2.6;
      kid.cheer();
      playSoft(`leaves${k}`);
      world.play('giggle', `leaves${k}`);
      for (let i = 0; i < 4; i++) bits.splash(at.x, 0.5, at.z, 7, 3.6, 1.8, LEAVES[i]!);
    });
    let depth = -0.75;
    return (dt: number) => {
      hop.update(dt);
      hop.apply(heap, GRASS);
      out = Math.max(0, out - dt);
      peek -= dt;
      if (peek < -1.5) peek = 5 + random() * 6;
      const goal = out > 0 ? 0.1 : peek < 0 ? -0.2 : -0.75;
      depth += (goal - depth) * (1 - Math.exp(-8 * dt));
      kid.ground = depth;
      kid.walk(dt, 0, TO_CAMERA);
      kid.root.visible = depth > -0.7;
    };
  });
  // Someone rakes next to the first one.
  const raker = new Person(world, { ...randomLook(random, false), hat: 'cap', dress: false });
  const { x, z } = SPOTS.quarter;
  raker.root.at(x - 0.95, 0, z + 0.4);
  raker.ground = GRASS;
  const rake = sculpt()
    .bar([0, 0, 0], [0, 1.05, 0], 0.02, 0xc98d57, 5)
    .box(0.36, 0.04, 0.04, 0x3f9b5b, 0, 0, 0);
  for (let i = 0; i < 5; i++) rake.box(0.02, 0.1, 0.02, 0x3f9b5b, (i - 2) * 0.08, -0.05, 0.02);
  const tool = stage.part(rake, { parent: raker.root, shadow: true });
  world.tappable(raker.root, 0.6, 0.35, () => {
    raker.cheer();
    world.play('hello', 'raker');
  });
  return {
    update(dt, time) {
      for (const heap of heaps) heap(dt);
      raker.walk(dt, 0, 1.2);
      const pull = Math.sin(time * 2.4);
      tool.at(0.1, 0.12, 0.5 + pull * 0.14).turn(-0.62 - pull * 0.1, 0, 0);
      if (raker.cheering <= 0)
        for (const [i, arm] of raker.arms.entries())
          arm.turn(-0.9 + pull * 0.25, 0, i ? -0.25 : 0.25);
    },
  };
}

/** Hedgehogs that roll up, and a squirrel with an acorn. */
function createHedgehogs(world: World): Actor {
  const { stage, bits, random } = world;
  const hogs = [SPOTS.castle, SPOTS.hill, SPOTS.metro, SPOTS.east].map((home, k) => {
    const root = stage.part(null);
    const body = sculpt()
      .ball(0.2, 0x8a6547, 0, 0.17, -0.02, [0.95, 0.85, 1.15], 8)
      .ball(0.115, 0xe9c9a0, 0, 0.13, 0.17, [0.9, 0.85, 1.2], 7)
      .dot(0.035, EYE, 0, 0.14, 0.32)
      .dot(0.024, EYE, -0.06, 0.18, 0.25)
      .dot(0.024, EYE, 0.06, 0.18, 0.25);
    for (let i = 0; i < 22; i++) {
      const a = i * 2.4;
      const up = 0.15 + (i / 22) * 0.85;
      const r = Math.sqrt(1 - up * up);
      const [nx, ny, nz] = [Math.cos(a) * r, up, Math.sin(a) * r - 0.12];
      body.cone(
        0.035,
        0.13,
        i % 2 ? 0x5c4130 : 0x6f4f3a,
        nx * 0.2,
        0.15 + ny * 0.17,
        nz * 0.23 - 0.02,
        [nz * 1.2 - 0.3, 0, -nx * 1.2],
        4,
      );
    }
    const part = stage.part(body, { parent: root, shadow: true });
    const wander = new Wander(
      { x: home.x + 0.3, z: home.z + 0.4, rx: 0.6, rz: 0.5 },
      0.22,
      random,
      3,
    );
    const one = { rolled: 0 };
    world.tappable(root, 0.2, 0.38, () => {
      one.rolled = 1.8;
      wander.stay(2);
      playSqueak(`hog${k}`);
      bits.heart(root.x, 0.6, root.z, 1);
    });
    return (dt: number, time: number) => {
      wander.update(dt);
      one.rolled = Math.max(0, one.rolled - dt);
      root.at(wander.x, GRASS, wander.z).scale(1.35);
      root.ry = one.rolled > 0 ? TO_CAMERA : wander.heading;
      part.rx = one.rolled > 0 ? (1.8 - one.rolled) * ((Math.PI * 4) / 1.8) : 0;
      part.y = one.rolled > 0 ? Math.sin((one.rolled / 1.8) * Math.PI) * 0.35 : 0;
      part.rz = wander.moving ? Math.sin(time * 14) * 0.08 : 0;
    };
  });
  return {
    update(dt, time) {
      for (const hog of hogs) hog(dt, time);
    },
  };
}

// Winter

/** Skaters on the pond; one of them still needs a chair to hold on to. */
function createSkaters(world: World): Actor {
  const { stage, bits, random, layout } = world;
  const { pond } = layout.sites;
  const root = stage.part(null).at(pond.x, pond.y, pond.z).turn(0, pond.turn, 0);
  const rx = pond.width * 0.42;
  const rz = pond.depth * 0.4;
  // Tracks on the ice.
  const lines = sculpt();
  for (const [r, from] of [
    [0.45, 0.3],
    [0.72, 2.2],
    [0.6, 4],
  ] as const)
    for (let i = 0; i < 9; i++) {
      const a = from + i * 0.16;
      lines.box(
        0.02,
        0.004,
        rz * r * 0.2,
        0xffffff,
        Math.sin(a) * rx * r,
        0.045,
        Math.cos(a) * rz * r,
        [0, a + Math.PI / 2, 0],
      );
    }
  stage.part(lines, { parent: root });
  const skaters = [0, 1, 2, 3, 4].map((i) => {
    const person =
      i % 2
        ? child(world, root)
        : new Person(world, { ...randomLook(random, false), hat: 'none' }, root);
    person.ground = 0.05;
    if (i === 1)
      stage
        .part(
          sculpt()
            .box(0.3, 0.05, 0.28, 0xc98d57, 0, 0.3, 0)
            .box(0.3, 0.34, 0.05, 0xc98d57, 0, 0.5, 0.13)
            .bar([-0.12, 0, -0.1], [-0.12, 0.3, -0.1], 0.025, 0x9b6a3c, 4)
            .bar([0.12, 0, -0.1], [0.12, 0.3, -0.1], 0.025, 0x9b6a3c, 4)
            .bar([-0.12, 0, 0.12], [-0.12, 0.3, 0.12], 0.025, 0x9b6a3c, 4)
            .bar([0.12, 0, 0.12], [0.12, 0.3, 0.12], 0.025, 0x9b6a3c, 4),
          { parent: person.root, shadow: true },
        )
        .at(0, 0, 0.42);
    const one = {
      person,
      way: i * 1.26,
      r: [0.74, 0.4, 0.62, 0.8, 0.28][i]!,
      pace: [0.9, 0.35, 0.75, 1.1, 0.6][i]!,
      spin: 0,
    };
    world.tappable(person.root, 0.5, 0.36, () => {
      if (one.spin <= 0) one.spin = 1.9;
      world.play('whee', `skater${i}`);
      person.root.locate(spot, 0, 0.05, 0);
      bits.splash(spot.x, spot.y, spot.z, 9, 1.8, 1.3, 0xeaf6ff);
    });
    return one;
  });
  return {
    update(dt, time) {
      skaters.forEach((one, i) => {
        const { person } = one;
        one.spin = Math.max(0, one.spin - dt);
        const speed = one.spin > 0 ? one.pace * 0.25 : one.pace;
        one.way += (speed * dt) / (one.r * 2.2);
        const a = one.way;
        const x = Math.sin(a) * rx * one.r;
        const z = Math.cos(a) * rz * one.r;
        person.root.x = x;
        person.root.z = z;
        const heading = Math.atan2(Math.cos(a) * rx, -Math.sin(a) * rz);
        person.walk(dt, 0, heading);
        const glide = Math.sin(time * 2.6 + i * 2);
        if (one.spin > 0) {
          person.root.ry = heading + (1.9 - one.spin) * 11;
          for (const [k, arm] of person.arms.entries()) arm.turn(0, 0, k ? 2.9 : -2.9);
          return;
        }
        // Long strokes, from one leg to the other.
        person.body.rz = glide * 0.13;
        person.body.rx = 0.16;
        person.legs[0].turn(Math.max(0, glide) * 0.7, 0, -Math.max(0, glide) * 0.35);
        person.legs[1].turn(Math.max(0, -glide) * 0.7, 0, Math.max(0, -glide) * 0.35);
        if (i === 1) for (const arm of person.arms) arm.turn(-1.3, 0, 0);
        else {
          person.arms[0].turn(glide * 0.5, 0, -0.9);
          person.arms[1].turn(-glide * 0.5, 0, 0.9);
        }
      });
    },
  };
}

/** Snowmen, each with a child that builds it. A tap makes them dance and lift their hat. */
function createSnowmen(world: World): Actor {
  const { stage, bits } = world;
  const men = [SPOTS.east, SPOTS.fair, SPOTS.quarter, SPOTS.metro, SPOTS.football].map((at, k) => {
    const root = stage.part(null).at(at.x, GRASS, at.z).turn(0, TO_CAMERA, 0);
    const scarf = BRIGHT[(k * 3 + 1) % 8]!;
    const low = stage.part(
      sculpt()
        .ball(0.42, SNOW, 0, 0.34, 0, [1, 0.9, 1], 10)
        .ball(0.31, SNOW, 0, 0.86, 0, [1, 0.95, 1], 10)
        .dot(0.035, EYE, 0, 0.78, 0.3)
        .dot(0.035, EYE, 0, 0.92, 0.3)
        .bar([-0.26, 0.92, 0], [-0.62, 1.16, 0.06], 0.022, 0x7a5236, 4)
        .bar([-0.5, 1.08, 0.04], [-0.62, 1.02, 0.1], 0.016, 0x7a5236, 3)
        .bar([0.26, 0.92, 0], [0.62, 1.16, 0.06], 0.022, 0x7a5236, 4)
        .bar([0.5, 1.08, 0.04], [0.62, 1.02, 0.1], 0.016, 0x7a5236, 3)
        .tube(0.2, 0.23, 0.1, scarf, 0, 1.12, 0, undefined, 9)
        .box(0.1, 0.3, 0.05, scarf, 0.13, 0.98, 0.25, [-0.15, 0, 0.12]),
      { parent: root, shadow: true },
    );
    const head = stage
      .part(
        sculpt()
          .ball(0.24, SNOW, 0, 0.14, 0, undefined, 10)
          .cone(0.05, 0.3, 0xff8a2b, 0, 0.12, 0.35, [Math.PI / 2, 0, 0], 6)
          .dot(0.036, EYE, -0.09, 0.22, 0.21)
          .dot(0.036, EYE, 0.09, 0.22, 0.21)
          .ring(0.1, 0.017, EYE, 0, 0.09, 0.215, [-0.2, 0, Math.PI], 8, Math.PI),
        { parent: low, shadow: true },
      )
      .at(0, 1.13, 0);
    const color = BRIGHT[(k * 3 + 2) % 8]!;
    const hat = stage
      .part(
        k % 2
          ? sculpt()
              .tube(0.26, 0.26, 0.04, 0x3a3550, 0, 0, 0, undefined, 10)
              .tube(0.17, 0.17, 0.28, 0x3a3550, 0, 0.15, 0, undefined, 10)
              .tube(0.175, 0.175, 0.06, color, 0, 0.06, 0, undefined, 10)
          : sculpt()
              .tube(0.16, 0.21, 0.24, color, 0, 0.1, 0, undefined, 10)
              .ring(0.2, 0.05, BRIGHT[(k * 3 + 4) % 8]!, 0, 0, 0, [Math.PI / 2, 0, 0], 10),
        { parent: head },
      )
      .at(0, 0.33, -0.02);
    const kid = child(world, null);
    kid.root.at(at.x + 0.95, 0, at.z - 0.35);
    kid.ground = GRASS;
    const one = { dance: 0, hop: new Hop(1.9) };
    const tap = () => {
      one.dance = 2.5;
      one.hop.bounce();
      kid.cheer();
      playSoft(`snowman${k}`);
      bits.splash(at.x, 1.2, at.z, 14, 2.6, 1.4, SNOW);
    };
    world.tappable(root, 0.4, 0.5, tap);
    world.tappable(root, 1.1, 0.4, tap);
    world.tappable(kid.root, 0.45, 0.3, () => {
      kid.cheer();
      world.play('giggle', `builder${k}`);
    });
    return (dt: number, time: number) => {
      one.dance = Math.max(0, one.dance - dt);
      one.hop.update(dt);
      one.hop.apply(root, GRASS);
      const d = Math.min(1, one.dance);
      low.rz = Math.sin(time * 10) * 0.16 * d;
      head.ry = Math.sin(time * 5) * 0.5 * d + Math.sin(time * 0.6 + k) * 0.25;
      hat.y = 0.33 + Math.abs(Math.sin(time * 8)) * 0.3 * d;
      kid.walk(dt, 0, TO_CAMERA + 0.9 + Math.sin(time * 0.5 + k) * 0.5);
    };
  });
  return {
    update(dt, time) {
      for (const man of men) man(dt, time);
    },
  };
}

/** Children who sledge down the hill, walk back up and go again. */
function createSledges(world: World): Actor {
  const { stage, bits } = world;
  // Straight down on the side of the hill that faces the camera.
  const top = { x: HILL.x + 1.4, z: HILL.z + 1.2 };
  const foot = { x: HILL.x + 5.4, z: HILL.z + 1.9 };
  const sledges = [0, 1].map((i) => {
    const color = BRIGHT[i ? 1 : 0];
    const root = stage.part(
      sculpt()
        .box(0.36, 0.05, 0.75, color, 0, 0.16, 0)
        .bar([-0.15, 0.03, -0.38], [-0.15, 0.03, 0.36], 0.025, 0xb07a4a, 4)
        .bar([0.15, 0.03, -0.38], [0.15, 0.03, 0.36], 0.025, 0xb07a4a, 4)
        .bar([-0.15, 0.03, 0.36], [-0.15, 0.24, 0.48], 0.025, 0xb07a4a, 4)
        .bar([0.15, 0.03, 0.36], [0.15, 0.24, 0.48], 0.025, 0xb07a4a, 4),
      { shadow: true },
    );
    const kid = child(world, root);
    const one = { t: i * 4.5, whee: 0 };
    kid.root.at(0, 0.02, -0.08);
    world.tappable(root, 0.5, 0.5, () => {
      one.whee = 1.5;
      kid.cheer();
      world.play('whee', `sledge${i}`);
      bits.splash(root.x, root.y + 0.2, root.z, 12, 2.4, 1.4, SNOW);
    });
    return { root, kid, one };
  });
  const DOWN = 2.6;
  const WAIT = 1.2;
  const UP = 5;
  const ROUND = DOWN + WAIT + UP;
  const height = (x: number, z: number) => hillHeight(x, z) + GRASS;
  return {
    update(dt) {
      sledges.forEach(({ root, kid, one }, i) => {
        one.t = (one.t + dt) % ROUND;
        const down = one.t < DOWN;
        const s = down ? (one.t / DOWN) ** 1.7 : 1 - Math.max(0, one.t - DOWN - WAIT) / UP;
        const side = i ? 0.55 : -0.55;
        const at = (u: number) => {
          const x = top.x + (foot.x - top.x) * u - side * 0.2;
          const z = top.z + (foot.z - top.z) * u + side;
          return { x, y: height(x, z), z };
        };
        const p = at(s);
        const q = at(s + 0.04);
        const way = Math.atan2(q.x - p.x, q.z - p.z);
        const slope = Math.atan2(q.y - p.y, Math.hypot(q.x - p.x, q.z - p.z));
        root.at(p.x, p.y, p.z);
        // On the way back the child walks in front and pulls it along.
        const back = one.t > DOWN + WAIT;
        root.turn(back ? slope : -slope, back ? way + Math.PI : way, 0);
        if (back) {
          kid.root.at(0, 0, 0.75);
          kid.walk(dt, (dt / UP) * 4, 0);
          kid.root.at(0, 0, 0.75);
        } else {
          kid.root.at(0, 0.02, -0.08).turn(0, 0, 0).scale(kid.size);
          kid.sit(dt, down && one.t > 0.4);
          if (down && one.t > 1.2 && Math.floor(one.t * 14) !== Math.floor((one.t - dt) * 14))
            bits.splash(p.x, p.y + 0.05, p.z, 2, 1.2, 0.8, SNOW);
        }
      });
    },
  };
}
