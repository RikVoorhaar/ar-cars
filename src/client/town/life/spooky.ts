import type * as THREE from 'three';
import { pitch, playNotes } from '../../audio.ts';
import { createNetwork } from '../network.ts';
import type { SpookyTown } from '../spooky.ts';
import { Traffic } from '../traffic.ts';
import { ease, Hop, newVector, smoothstep, TO_CAMERA, Wander } from './common.ts';
import type { Actor, World } from './common.ts';
import { createDusk } from './dusk.ts';
import { Consist, type CarPlan } from './railConsist.ts';
import { RailRun } from './railRun.ts';
import { trackShape } from './railTrack.ts';
import { headlights, lantern as shineLantern } from './shine.ts';
import { sculpt } from './sculpt.ts';
import {
  batShape,
  batWing,
  BONE_CAR,
  boneCar,
  boneWheel,
  catTail,
  ghostShape,
  lantern,
  pumpkinTrain,
  skeletonTrain,
  spookyCat,
  witchShape,
} from './spookyShapes.ts';
import { createPromenade } from './spookyFolk.ts';
import type { Part } from './stage.ts';
import { createStrollers } from './walkers.ts';

type Update = (dt: number, time: number) => void;

const CRUISE = 2.5;
const COUPLING = 0.16;
/** Children on the sidewalks around the two blocks. */
const CHILDREN = 9;

/** A few dry knocks, as on a xylophone made of ribs. */
export function playBones(key: string, turn: number): void {
  const tune = [0, 3, 7, 10, 7, 3, 12];
  playNotes(
    `spooky:bones${key}`,
    tune.slice(turn % 2, 5 + (turn % 3)).map((n, i) => ({
      at: i * 0.085,
      length: 0.16,
      frequency: pitch(n + 12 + (turn % 3) * 2),
      type: 'triangle',
      gain: 0.5,
      attack: 0.002,
      pluck: true,
    })),
  );
}
/** The beginning of something for a very big organ. */
const playOrgan = () =>
  playNotes(
    'spooky:organ',
    [
      [0, 9, 0.14],
      [0.15, 7, 0.14],
      [0.3, 9, 0.75],
      [1.15, 7, 0.13],
      [1.29, 5, 0.13],
      [1.43, 4, 0.13],
      [1.57, 2, 0.13],
      [1.71, 1, 0.35],
      [2.08, 2, 0.8],
    ].flatMap(([at, n, length]) =>
      [-12, 0, 12].map((octave) => ({
        at: at!,
        length: length!,
        frequency: pitch(n! + octave),
        type: 'triangle' as const,
        gain: 0.2,
        attack: 0.02,
      })),
    ),
  );

/** Two trains that chase each other around the neighborhood and never catch up. */
function createTrains(world: World, { line }: SpookyTown): Update {
  const { stage, bits, effects } = world;
  const plans: CarPlan[][] = [skeletonTrain(), pumpkinTrain()];
  const length = plans[0]!.reduce((sum, p) => sum + p.length + COUPLING, -COUPLING);
  const run = new RailRun(line, {
    trains: 2,
    length,
    cruise: CRUISE,
    accelerate: 0.8,
    brake: 0.8,
    dwell: 5,
  });
  stage.part(trackShape(run.track, { sleeper: 0xe6decb, bed: 0x57506a })).clear();
  const spot = newVector();
  const trains = run.trains.map((state, index) => {
    const bones = index === 0;
    const consist = new Consist(world, plans[index]!, COUPLING);
    let taps = 0;
    let smoke = 0;
    consist.tappable(world, true, (car) => {
      run.rush(state);
      consist.ripple(car);
      consist.waving = 3;
      const at = consist.cars[car]!.root.locate(spot, 0, 1.6, 0);
      if (bones) playBones('train', taps);
      else {
        world.play('whistle', 'pumpkin');
        consist.party = 1.6;
      }
      if (taps++ % 2) bits.note(at.x, at.y, at.z, 3);
      else
        for (let i = 0; i < 5; i++)
          bits.puff(at.x, at.y, at.z, 0.26, bones ? 0xb79bff : 0xffb35c, 0.8);
      effects.sparkle(at);
    });
    return {
      state,
      consist,
      puff(dt: number) {
        smoke -= dt * (state.speed + 0.2);
        if (smoke > 0) return;
        smoke = 1.1;
        const at = consist.cars[0]!.root.locate(spot, 0, 1.7, bones ? 0.42 : -0.02);
        bits.puff(at.x, at.y, at.z, 0.2, bones ? 0xcdb8ff : 0xffc98a, 0.15);
      },
    };
  });
  return (dt, time) => {
    run.update(dt * world.pace());
    for (const { state, consist, puff } of trains) {
      consist.station(dt, state.wait);
      consist.update(dt, time, run.track, state.s, state.speed / CRUISE);
      puff(dt);
    }
  };
}

/** Witches and a car made of bones, which stick to the rules of the road. */
function createTraffic(world: World, { nodes, streets }: SpookyTown): Update {
  const { stage, bits, effects, random, tappable, play } = world;
  const traffic = new Traffic(createNetwork(nodes, streets), Math.floor(random() * 2 ** 32));
  const spot = newVector();
  const updates: Update[] = [];
  /** Moves a part with its place in the traffic; hands over how far it went. */
  const drive = (
    id: string,
    length: number,
    root: Part,
    then: (moved: number, dt: number, time: number) => void,
  ) => {
    traffic.add(id, length);
    let travelled = 0;
    root.visible = false;
    updates.push((dt, time) => {
      const pose = traffic.pose(id);
      const car = traffic.get(id);
      root.visible = !!pose;
      if (!pose || !car) return;
      root.x = pose.x;
      root.z = pose.z;
      root.ry = Math.atan2(pose.hx, pose.hz);
      then(car.travelled - travelled, dt, time);
      travelled = car.travelled;
    });
  };

  for (let i = 0; i < 4; i++) {
    const id = `witch${i}`;
    const root = stage.part(null);
    const witch = stage.part(witchShape(i), { parent: root, shadow: true });
    shineLantern(world, witch, 0.6, [0xffd257, 0xb79bff, 0x9be38b][i % 3]).at(0, 0.3, 0.8);
    let loop = 0;
    let trail = 0;
    let lean = 0;
    let heading = 0;
    tappable(root, 0.95, 0.6, () => {
      traffic.boost(id);
      // Once around, broom and all.
      if (loop <= 0) loop = 1;
      trail = 2.5;
      play('cackle', id);
      effects.sparkle(root.locate(spot, 0, 1.4, 0));
    });
    drive(id, 1.8, root, (moved, dt, time) => {
      loop = Math.max(0, loop - dt / 0.95);
      const t = smoothstep(1 - loop);
      const turning = Math.sin(root.ry - heading) / Math.max(dt, 1e-3);
      heading = root.ry;
      lean = ease(lean, Math.max(-0.45, Math.min(0.45, -turning * 0.22)), 5, dt);
      const rise = loop > 0 ? Math.sin(Math.PI * t) * 1.5 : 0;
      witch.y = 0.22 + Math.sin(time * 2.2 + i * 1.7) * 0.08 + rise;
      witch.rx = loop > 0 ? -t * Math.PI * 2 : Math.sin(time * 1.7 + i) * 0.05;
      witch.rz = lean;
      if (trail > 0 && moved > 0) {
        const before = trail;
        trail -= dt;
        if (Math.floor(before * 9) !== Math.floor(trail * 9)) {
          const at = witch.locate(spot, 0, 0.3, -0.9);
          bits.puff(at.x, at.y, at.z, 0.16, [0xffd257, 0xb79bff, 0x9be38b][i % 3]!, 0.12);
        }
      }
    });
  }

  const root = stage.part(null);
  const body = stage.part(boneCar(), { parent: root, shadow: true });
  headlights(world, body, { front: 0.95, y: 0.45 });
  const wheels = [-0.44, 0.44].flatMap((x) =>
    [-0.68, 0.62].map((z) => stage.part(boneWheel(), { parent: root }).at(x, 0.26, z)),
  );
  const hop = new Hop(2.6);
  let rattle = 0;
  let taps = 0;
  tappable(root, 0.7, 0.8, () => {
    traffic.boost('bone-car');
    hop.bounce();
    rattle = 1.4;
    playBones('car', taps++);
    const at = root.locate(spot, 0, 1.2, 0);
    bits.note(at.x, at.y, at.z, 2);
    effects.sparkle(at);
  });
  drive('bone-car', BONE_CAR, root, (moved, dt, time) => {
    hop.update(dt);
    hop.apply(body);
    rattle = Math.max(0, rattle - dt);
    body.rz = Math.sin(time * 34) * 0.05 * Math.min(1, rattle);
    for (const wheel of wheels) wheel.rx = (wheel.rx + moved / 0.26) % (Math.PI * 2);
  });

  return (dt, time) => {
    traffic.step(dt);
    for (const update of updates) update(dt, time);
  };
}

/** Ghosts drift over the lawns and play peekaboo. */
function createGhosts(world: World, town: SpookyTown): Update {
  const { stage, bits, random, tappable, play } = world;
  const spot = newVector();
  const [old, south] = town.graveyards;
  const homes = [
    { x: old.x, z: old.z, rx: 2.8, rz: 1.5 },
    { x: old.x + 1, z: old.z - 0.5, rx: 2.4, rz: 1.6 },
    { x: south.x, z: south.z, rx: 4, rz: 0.8 },
    { x: town.mansion.x + 2.6, z: 44.6, rx: 2, rz: 0.8 },
    { x: -34, z: 37, rx: 1, rz: 0.8 },
    { x: -1, z: 44, rx: 1, rz: 2 },
  ];
  const updates = homes.map((home, i): Update => {
    const ghost = stage.part(ghostShape([0xf4f7ff, 0xe6f4ff, 0xf6ecff][i % 3]), { shadow: true });
    const wander = new Wander(home, 0.45, random, 2.5);
    const size = i % 3 === 1 ? 0.75 : 1.05;
    /** Seconds since the last tap: it swells, is gone for a moment, and appears again. */
    let since = Infinity;
    tappable(ghost, 0.4, 0.45, () => {
      if (since < 2.6) return;
      since = 0;
      wander.stay(3);
      play('boo', `ghost${i}`);
    });
    return (dt, time) => {
      wander.update(dt);
      const before = since;
      since += dt;
      const gone = since > 0.95 && since < 1.9;
      if (before <= 0.95 && since > 0.95)
        for (let k = 0; k < 4; k++) {
          const at = ghost.locate(spot, 0, 0.5, 0);
          bits.puff(at.x, at.y, at.z, 0.34, 0xeaf0ff, 0.6);
        }
      if (before <= 1.9 && since > 1.9) play('giggle', `ghost${i}`);
      const swell = since < 0.95 ? 1 + Math.sin((since / 0.95) * Math.PI * 0.5) * 0.7 : 1;
      const back = since > 1.9 && since < 2.4 ? smoothstep((since - 1.9) / 0.5) : 1;
      ghost.at(wander.x, 0.35 + Math.sin(time * 1.6 + i * 2) * 0.16, wander.z);
      ghost.scale(gone ? 0.001 : size * swell * back);
      const facing = since < 3.5;
      // They have no feet to turn, so mostly they show their faces.
      ghost.ry =
        TO_CAMERA + (facing ? Math.sin(time * 3) * 0.12 : Math.sin(time * 0.5 + i * 2) * 0.8);
      if (since < 0.95) ghost.rz = Math.sin(time * 22) * 0.12;
      else ghost.rz = Math.sin(time * 1.3 + i) * 0.1;
    };
  });
  return (dt, time) => updates.forEach((update) => update(dt, time));
}

/** Black cats, wherever a cat should not be. */
function createCats(world: World, town: SpookyTown): Update {
  const { stage, tappable, play } = world;
  const roof = (k: number) => {
    const house = town.houses[k]!;
    return {
      x: house.x,
      y: house.y + house.height + 0.62 * Math.min(house.width, house.depth),
      z: house.z,
    };
  };
  const { platform, pumpkins, crypt } = town;
  const places = [
    { x: platform.x + 2.7, y: platform.y + 0.27, z: platform.z - 0.1 },
    { ...roof(1), x: roof(1).x + 0.3 },
    { ...roof(7), x: roof(7).x + 0.35 },
    { x: crypt.x + 0.25, y: crypt.y + 1.45, z: crypt.z },
    { x: pumpkins[0].x + 2.9, y: pumpkins[0].y, z: pumpkins[0].z + 0.6 },
    { x: -9.2, y: -0.05, z: 53.4 },
    { x: -31.5, y: -0.05, z: 53.6 },
  ];
  const updates = places.map(({ x, y, z }, i): Update => {
    const root = stage
      .part(null)
      .at(x, y, z)
      .turn(0, TO_CAMERA + (i % 3) * 0.35 - 0.35, 0);
    const cat = stage.part(spookyCat(), { parent: root, shadow: true });
    const tail = stage.part(catTail(), { parent: cat }).at(0.05, 0.12, -0.2);
    const hop = new Hop(2.7);
    let arch = 0;
    tappable(root, 0.35, 0.34, () => {
      hop.bounce();
      arch = 1.2;
      play('meow', `spooky${i}`);
    });
    return (dt, time) => {
      hop.update(dt);
      arch = Math.max(0, arch - dt);
      hop.apply(cat, 0, 1.15 + Math.min(0.2, arch * 0.4));
      cat.rz = arch > 0 ? Math.sin(time * 18) * 0.08 : Math.sin(time * 0.7 + i * 2) * 0.05;
      tail.rz = Math.sin(time * (arch > 0 ? 14 : 2.1) + i) * 0.45;
    };
  });
  return (dt, time) => updates.forEach((update) => update(dt, time));
}

/** The haunted house: bats around its tower, and an organ in the cellar. */
function createMansion(world: World, { mansion }: SpookyTown): Update {
  const { stage, bits, effects, tappable } = world;
  const tower = { x: mansion.x - mansion.width / 2 + 0.1, z: mansion.z + 0.65 };
  let fright = 0;
  const scare = () => {
    fright = 3;
    playOrgan();
    effects.sparkle(newVector().set(mansion.x + 0.6, 3.4, mansion.z + 1.1));
    for (let i = 0; i < 5; i++)
      bits.puff(mansion.x + 1.3, 4.2, mansion.z - 0.4, 0.4, 0xb79bff, 0.5);
  };
  const door = stage.part(null).at(mansion.x, mansion.y, mansion.z).fix();
  tappable(door, 1.2, 1.4, scare);
  tappable(stage.part(null).at(tower.x, 3.6, tower.z).fix(), 0, 0.9, scare);
  const bats = Array.from({ length: 6 }, (_, i) => {
    const bat = stage.part(batShape());
    const wings = ([-1, 1] as const).map((side) => stage.part(batWing(side), { parent: bat }));
    return { bat, wings, i };
  });
  let angle = 0;
  let wide = 1;
  return (dt, time) => {
    fright = Math.max(0, fright - dt);
    wide = ease(wide, fright > 0 ? 2.3 : 1, 3, dt);
    angle = (angle + dt * (fright > 0 ? 2.8 : 0.9)) % (Math.PI * 2);
    for (const { bat, wings, i } of bats) {
      const a = angle + (i / bats.length) * Math.PI * 2;
      const r = (1.25 + (i % 3) * 0.3) * wide;
      bat.at(
        tower.x + Math.cos(a) * r,
        4.3 + (i % 3) * 0.45 + Math.sin(time * 2 + i * 1.3) * 0.25,
        tower.z + Math.sin(a) * r,
      );
      bat.ry = -a;
      bat.scale(1.25);
      const flap = Math.sin(time * 17 + i * 2) * 0.65;
      wings[0]!.rz = -flap;
      wings[1]!.rz = flap;
    }
  };
}

/** Somebody comes out of the roof or the ground when it is tapped. */
function createSurprises(world: World, town: SpookyTown): Update {
  const { stage, bits, tappable, play } = world;
  const updates: Update[] = [];

  // One ghost lives in all the houses.
  const SHOW = 2.2;
  const lodger = stage.part(ghostShape());
  lodger.visible = false;
  let home = town.houses[0]!;
  let left = 0;
  town.houses.forEach((house, i) => {
    const roof = stage.part(null).at(house.x, house.y, house.z).fix();
    tappable(roof, house.height * 0.7, 0.85, () => {
      home = house;
      left = SHOW;
      play(i % 3 === 2 ? 'giggle' : 'boo', `lodger${i}`);
      bits.puff(house.x, house.y + house.height + 0.9, house.z, 0.4, 0xeaf0ff, 0.4);
    });
  });
  updates.push((dt, time) => {
    lodger.visible = left > 0;
    if (left <= 0) return;
    left -= dt;
    const out = Math.min(smoothstep((SHOW - left) * 4), smoothstep(left * 4));
    lodger.at(home.x, home.y + home.height + out * 1.05, home.z);
    lodger.turn(0, TO_CAMERA + Math.sin(time * 5) * 0.25, Math.sin(time * 8) * 0.12);
    lodger.scale(1.1 * Math.max(0.01, out));
  });

  // Hands that wave from the graves, and more of them after a tap.
  town.graves.forEach(({ x, y, z }, i) => {
    if (i % 3) return;
    const hand = stage.part(
      sculpt()
        .tube(0.045, 0.05, 0.34, 0x9cc97a, 0, -0.1, 0, undefined, 6)
        .ball(0.08, 0x9cc97a, 0, 0.1, 0, [1.1, 1, 0.6], 6)
        .bar([-0.05, 0.12, 0], [-0.08, 0.25, 0], 0.02, 0x9cc97a, 4)
        .bar([-0.015, 0.14, 0], [-0.02, 0.29, 0], 0.02, 0x9cc97a, 4)
        .bar([0.02, 0.14, 0], [0.035, 0.28, 0], 0.02, 0x9cc97a, 4)
        .bar([0.06, 0.09, 0], [0.13, 0.18, 0], 0.02, 0x9cc97a, 4)
        .tube(0.07, 0.075, 0.08, 0x6d5a8c, 0, -0.18, 0, undefined, 6),
    );
    let wave = 0;
    let next = 3 + i * 2.3;
    let up = 0;
    const plot = stage
      .part(null)
      .at(x, y, z + 0.2)
      .fix();
    tappable(plot, 0.3, 0.42, () => {
      wave = 2.6;
      play('groan', `grave${i}`);
      bits.puff(x, y + 0.15, z + 0.4, 0.25, 0x8d7763, 0.4);
    });
    updates.push((dt, time) => {
      next -= dt;
      if (next < 0) {
        next = 9 + (i % 5) * 2.5;
        wave = Math.max(wave, 1.8);
      }
      wave = Math.max(0, wave - dt);
      up = ease(up, wave > 0.25 ? 1 : 0, 7, dt);
      hand.visible = up > 0.03;
      hand.at(x, y - 0.3 + up * 0.52, z + 0.42);
      hand.turn(0, TO_CAMERA, Math.sin(time * 10) * 0.35 * up);
      hand.scale(1.35);
    });
  });

  // Pumpkins with a face, between the ones that are just pumpkins.
  const [near, far] = town.pumpkins;
  for (const [i, { x, y, z, r }] of [
    { x: near.x - near.width / 2 - 0.05, y: near.y, z: near.z + 1.15, r: 0.34 },
    { x: near.x + near.width / 2 + 0.1, y: near.y, z: near.z + 1.05, r: 0.28 },
    { x: far.x - far.width / 2 - 0.5, y: far.y, z: far.z + 0.6, r: 0.42 },
    { x: far.x + far.width / 2 + 0.6, y: far.y, z: far.z + 0.7, r: 0.36 },
    { x: town.platform.x - 3.5, y: town.platform.y, z: town.platform.z + 0.05, r: 0.27 },
    { x: town.mansion.x + 1, y: town.mansion.y, z: town.mansion.z + 1.7, r: 0.27 },
    { x: town.mansion.x - 0.75, y: town.mansion.y, z: town.mansion.z + 1.85, r: 0.27 },
  ].entries()) {
    const root = stage
      .part(null)
      .at(x, y + r * 0.78, z)
      .turn(0, TO_CAMERA - 0.15 + (i % 2) * 0.3, 0);
    const pumpkin = stage.part(lantern(sculpt(), r), { parent: root, shadow: true });
    const hop = new Hop(3);
    let spin = 0;
    tappable(root, 0.1, r + 0.12, () => {
      hop.bounce();
      spin = 1;
      play('giggle', `pumpkin${i}`);
    });
    updates.push((dt, time) => {
      hop.update(dt);
      hop.apply(pumpkin);
      spin = Math.max(0, spin - dt / 0.7);
      pumpkin.ry = smoothstep(1 - spin) * Math.PI * 2;
      const glow = 1.05 + Math.sin(time * 6 + i * 2) * 0.05 + spin * 0.3;
      pumpkin.red = pumpkin.green = pumpkin.blue = glow;
    });
  }
  return (dt, time) => updates.forEach((update) => update(dt, time));
}

/** Everything that moves in the Halloween neighborhood. Spooky, but nobody gets hurt. */
export function createSpooky(
  world: World,
  town: SpookyTown,
): Actor & { object: THREE.Object3D; dispose(): void } {
  const dusk = createDusk(town, world.mood);
  const updates: Update[] = [
    createTrains,
    createTraffic,
    createPromenade,
    createGhosts,
    createCats,
    createMansion,
    createSurprises,
  ].map((create) => create(world, town));
  const children = createStrollers(world, town.walkways, CHILDREN, 'trick');
  return {
    object: dusk.object,
    update(dt, time) {
      for (let i = 0; i < updates.length; i++) updates[i]!(dt, time);
      children.update(dt, time);
      dusk.update(time);
    },
    dispose: () => dusk.dispose(),
  };
}
