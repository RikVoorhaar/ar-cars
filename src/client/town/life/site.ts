import { createNetwork } from '../network.ts';
import { OVERPASS } from '../plan.ts';
import type { SiteTown } from '../site.ts';
import { Traffic } from '../traffic.ts';
import { clamp, ease, Hop, newVector, PALETTE, smoothstep, TO_CAMERA } from './common.ts';
import type { Actor, World } from './common.ts';
import { Person, randomLook } from './person.ts';
import { headlights, tailLights } from './shine.ts';
import { sculpt } from './sculpt.ts';
import {
  blade,
  bulldozer,
  chute,
  compactor,
  craneArm,
  craneTower,
  crawler,
  diggerBoom,
  diggerBucket,
  diggerCab,
  diggerStick,
  DIRT,
  drum,
  heapOfDirt,
  jackhammer,
  layerCab,
  pipe,
  rollerDrum,
  ROLLER_DRUMS,
  scoop,
  shovel,
  standingPipe,
  steamroller,
  stopSign,
  TIP,
  tipper,
  toilet,
  toiletDoor,
  truck,
  truckWheel,
  TRUCK_WHEELS,
  wheelbarrow,
  wheelieBin,
} from './siteShapes.ts';
import {
  playBackUp,
  playDrill,
  playFlush,
  playHammer,
  playHeyHo,
  playHoist,
  playMunch,
  playPipe,
  playPush,
  playRoller,
  playScoop,
  playSlosh,
  playTip,
} from './siteSounds.ts';
import type { Part, Stage } from './stage.ts';

type Update = (dt: number, time: number) => void;
const GROUND = -0.04;
const TURN = Math.PI * 2;
const PIPES = [
  PALETTE.red,
  PALETTE.orange,
  PALETTE.yellow,
  PALETTE.green,
  PALETTE.teal,
  PALETTE.blue,
  PALETTE.purple,
  PALETTE.pink,
] as const;

const addWheels = (stage: Stage, parent: Part, color: number) =>
  TRUCK_WHEELS.flatMap(([x, z, r]) =>
    [-x, x].map((side) => ({
      r,
      part: stage.part(truckWheel(r, color), { parent }).at(side, r, z),
    })),
  );

/** A digger fills a dump truck, which backs up, empties its bed on a heap and comes back. */
function createHaul(world: World, { haul, digger, pile, heap }: SiteTown): Update {
  const { stage, bits, effects, tappable } = world;
  const spot = newVector();
  const mound = (x: number, z: number, size: number) =>
    stage
      .part(
        sculpt()
          .cone(1.15, 1.1, DIRT, 0, 0.5, 0, undefined, 9)
          .cone(0.75, 0.65, 0xc99462, 0.75, 0.28, 0.45, undefined, 8)
          .cone(0.65, 0.5, 0xa97447, -0.65, 0.2, 0.55, undefined, 8),
        { shadow: true },
      )
      .at(x, GROUND, z)
      .scale(size);
  mound(pile.x, pile.z, 1.15);
  const target = mound(heap.x, heap.z, 0.95);

  const root = stage.part(null).at(haul.x, GROUND, haul.to);
  const body = stage.part(truck(PALETTE.orange, PALETTE.white), { parent: root, shadow: true });
  headlights(world, body, { front: 1.05 });
  tailLights(world, body, -1.05);
  const wheels = addWheels(stage, body, PALETTE.yellow);
  const bed = stage
    .part(tipper(PALETTE.orange), { parent: body, shadow: true })
    .at(0, TIP.y, TIP.z);
  const cargo = stage.part(heapOfDirt(), { parent: bed }).at(0, 0.12, 0);

  stage.part(crawler(1.3, 0.42), { shadow: true }).at(digger.x, GROUND, digger.z).fix();
  const cab = stage
    .part(diggerCab(PALETTE.yellow), { shadow: true })
    .at(digger.x, GROUND, digger.z);
  const boom = stage
    .part(diggerBoom(PALETTE.yellow), { parent: cab, shadow: true })
    .at(0.24, 0.74, 0.42);
  const stick = stage.part(diggerStick(), { parent: boom, shadow: true }).at(0, 0, 1.3);
  const bucket = stage.part(diggerBucket(), { parent: stick, shadow: true }).at(0, 0, 0.95);
  const dirt = stage.part(scoop(), { parent: bucket });

  /** Seconds: three scoops, back to the heap, tip, and forward again. */
  const [SCOOP, LOADED, AWAY, EMPTY, HOME] = [4, 12, 16, 20, 23.5];
  const toPile = Math.atan2(pile.x - digger.x, pile.z - digger.z);
  // The short way round goes past the camera.
  const toTruck = Math.atan2(haul.x - digger.x, haul.to - 0.35 - digger.z);
  let clock = 0;
  let rush = 0;
  let fill = 0;
  const hop = new Hop(2);
  const shake = new Hop(1.6);
  tappable(root, 0.7, 1.1, () => {
    rush = 4;
    hop.bounce();
    effects.sparkle(root.locate(spot, 0, 1.4, 0));
    if (clock > AWAY - 1 && clock < EMPTY) playTip('haul');
    else playBackUp('haul');
  });
  tappable(cab, 0.8, 1, () => {
    rush = 4;
    shake.bounce();
    playScoop('digger');
    bucket.locate(spot);
    bits.splash(spot.x, spot.y, spot.z, 8, 2.2, 1.1, DIRT);
  });
  return (dt) => {
    rush = Math.max(0, rush - dt);
    const before = clock;
    clock = (clock + dt * (rush > 0 ? 3 : 1)) % HOME;
    const loading = clock < LOADED;
    const t = loading ? (clock % SCOOP) / SCOOP : 0;
    // Dig, lift and turn, drop, and turn back.
    const down = loading ? smoothstep(t / 0.12) * (1 - smoothstep((t - 0.2) / 0.14)) : 0;
    const over = smoothstep((t - 0.3) / 0.25) * (1 - smoothstep((t - 0.75) / 0.25));
    const drop = smoothstep((t - 0.56) / 0.08) * (1 - smoothstep((t - 0.74) / 0.12));
    cab.ry = toPile + (toTruck - toPile) * over;
    boom.rx = -0.72 + down * 0.4 - over * 0.12;
    stick.rx = 1.35 + down * 0.15 - over * 0.25;
    bucket.rx = -0.35 + down * 0.5 + drop * 1.6;
    dirt.visible = loading && t > 0.17 && t < 0.6;
    const drops = (c: number) => (c < LOADED ? Math.floor(c / SCOOP - 0.6 + 1) : 0);
    if (loading && drops(clock) > drops(before)) {
      fill = drops(clock) / 3;
      root.locate(spot, 0, 1.05, -0.4);
      bits.puff(spot.x, spot.y, spot.z, 0.3, 0xd9b183);
    }
    shake.update(dt);
    shake.apply(cab, GROUND);

    const old = root.z;
    const back = smoothstep((clock - LOADED - 0.4) / (AWAY - LOADED - 0.8));
    const home = smoothstep((clock - EMPTY) / (HOME - EMPTY - 0.3));
    root.z = haul.to + (haul.from - haul.to) * (back - home);
    for (const { part, r } of wheels) part.rx = (part.rx + (root.z - old) / r) % TURN;
    const tip = smoothstep((clock - AWAY) / 1.3) * (1 - smoothstep((clock - EMPTY + 0.8) / 1.2));
    bed.rx = -tip * 0.95;
    if (clock > AWAY + 0.8 && clock < EMPTY) {
      const left = clamp(1 - (clock - AWAY - 0.8) / 1.4, 0, 1);
      if (left < fill && Math.floor(clock * 7) !== Math.floor(before * 7)) {
        bed.locate(spot, 0, 0.1, -0.1);
        bits.splash(spot.x, spot.y, spot.z - 0.2, 4, 0.8, 0.7, DIRT);
      }
      fill = Math.min(fill, left);
    }
    cargo.visible = fill > 0.02;
    cargo.sy = 0.25 + fill * 0.75;
    cargo.sx = cargo.sz = 0.8 + fill * 0.2;
    hop.update(dt);
    hop.apply(body);
    // The heap grows from each load, and sinks in between.
    const grown = clock > AWAY + 1 ? 1.08 : 0.95;
    target.sy = ease(target.sy, grown, 1.5, dt);
  };
}

/** Back and forth with a pile of earth in front of its blade. */
function createDozer(world: World, { dozer }: SiteTown): Update {
  const { stage, bits, tappable } = world;
  const spot = newVector();
  const root = stage
    .part(bulldozer(PALETTE.yellow), { shadow: true })
    .at(dozer.from, GROUND, dozer.z)
    .turn(0, Math.PI / 2, 0);
  const push = stage.part(blade(), { parent: root, shadow: true });
  const mound = stage.part(
    sculpt()
      .ball(0.5, DIRT, 0, 0, 0, [1.3, 0.85, 0.7], 8)
      .ball(0.3, 0xc99462, 0.35, 0.05, 0.2, undefined, 6)
      .ball(0.26, 0xa97447, -0.4, 0.02, 0.18, undefined, 6),
    { parent: root, shadow: true },
  );
  mound.at(0, 0.05, 1.5);
  let at = 0;
  let rush = 0;
  let smoke = 0;
  const hop = new Hop(2);
  const START = dozer.from + 1;
  const END = dozer.to - 1.4;
  const wasted = stage
    .part(
      sculpt()
        .cone(0.75, 0.6, DIRT, 0, 0.26, 0, undefined, 8)
        .cone(0.5, 0.4, 0xc99462, 0.2, 0.15, 0.55, undefined, 7),
      { shadow: true },
    )
    .at(dozer.to + 1, GROUND, dozer.z);
  tappable(root, 0.7, 1, () => {
    rush = 3.5;
    hop.bounce();
    playPush('dozer');
  });
  return (dt, time) => {
    rush = Math.max(0, rush - dt);
    at = (at + (dt / 13) * (rush > 0 ? 3 : 1)) % 1;
    // It pushes for longer than it takes to go back.
    const pushing = at < 0.58;
    const t = pushing ? smoothstep(at / 0.55) : 1 - smoothstep((at - 0.6) / 0.36);
    root.x = START + (END - START) * t;
    push.rx = ease(push.rx, pushing ? 0 : -0.2, 6, dt);
    const size = pushing ? 0.35 + t * 0.65 : 0;
    mound.visible = pushing;
    mound.scale(Math.max(0.05, size));
    wasted.sy = ease(wasted.sy, at > 0.5 && at < 0.7 ? 1.25 : 1, 3, dt);
    hop.update(dt);
    hop.apply(root, GROUND + (rush > 0 ? Math.abs(Math.sin(time * 34)) * 0.025 : 0));
    smoke -= dt * (rush > 0 ? 7 : 1.4);
    if (smoke > 0) return;
    smoke = 1;
    root.locate(spot, 0.2, 1.2, 0.42);
    bits.puff(spot.x, spot.y, spot.z, 0.16, 0xa7a9b4, 0.1);
  };
}

/** Steamrollers that make the asphalt flat. */
function createRollers(world: World, { rollers }: SiteTown): Update {
  const { stage, bits, tappable } = world;
  const updates = rollers.map((plot, i): Update => {
    const spot = newVector();
    const along = plot.width > plot.depth;
    const reach = Math.max(plot.width, plot.depth) / 2 - 1.2;
    const root = stage
      .part(steamroller([PALETTE.green, PALETTE.red][i]!, [PALETTE.red, PALETTE.blue][i]!), {
        shadow: true,
      })
      .at(plot.x, GROUND, plot.z)
      .turn(0, along ? Math.PI / 2 : 0, 0);
    const drums = ROLLER_DRUMS.map(([z, r]) => ({
      r,
      part: stage.part(rollerDrum(r), { parent: root, shadow: true }).at(0, r, z),
    }));
    let phase = i * 2;
    let rush = 0;
    let smoke = 0;
    let place = 0;
    const hop = new Hop(2);
    tappable(root, 0.9, 1, () => {
      rush = 4;
      hop.bounce();
      playRoller(`roller${i}`, i ? 1 : 1.12);
      root.locate(spot, 0, 1.7, 0.55);
      for (let k = 0; k < 4; k++) bits.puff(spot.x, spot.y + k * 0.15, spot.z, 0.35, 0xffffff);
    });
    return (dt) => {
      rush = Math.max(0, rush - dt);
      phase = (phase + dt * (rush > 0 ? 1.1 : 0.32)) % TURN;
      const next = Math.sin(phase) * reach;
      for (const { part, r } of drums) part.rx = (part.rx + (next - place) / r) % TURN;
      place = next;
      if (along) root.x = plot.x + place;
      else root.z = plot.z + place;
      hop.update(dt);
      hop.apply(root, GROUND);
      smoke -= dt * (rush > 0 ? 6 : 1.3);
      if (smoke > 0) return;
      smoke = 1;
      root.locate(spot, 0, 1.7, 0.55);
      bits.puff(spot.x, spot.y, spot.z, 0.24, 0xf4f6fb, 0.12);
    };
  });
  return (dt, time) => updates.forEach((update) => update(dt, time));
}

/** The big crane carries pipes to the house that is being built. */
function createCrane(world: World, { crane, pipes, house }: SiteTown): Update {
  const { stage, bits, tappable } = world;
  const HIGH = 6.2;
  const spot = newVector();
  const from = Math.atan2(pipes.x - crane.x, pipes.z - crane.z);
  const to = Math.atan2(house.x - crane.x, house.z - crane.z);
  const far = Math.hypot(pipes.x - crane.x, pipes.z - crane.z);
  const close = Math.hypot(house.x - crane.x, house.z - crane.z);
  const tower = stage.part(craneTower(HIGH), { shadow: true }).at(crane.x, GROUND, crane.z).fix();
  const arm = stage.part(craneArm(far + 0.8), { shadow: true }).at(crane.x, HIGH, crane.z);
  const trolley = stage.part(sculpt().box(0.32, 0.14, 0.32, PALETTE.red), { parent: arm });
  const cable = stage.part(sculpt().box(0.035, 1, 0.035, 0x4c5160, 0, -0.5, 0), {
    parent: trolley,
  });
  const load = stage.part(
    sculpt()
      .attach(pipe(0.15, 1.5, PALETTE.blue), 0, -0.55, 0.16)
      .attach(pipe(0.15, 1.5, PALETTE.pink), 0, -0.55, -0.16)
      .attach(pipe(0.15, 1.5, PALETTE.yellow), 0, -0.28, 0)
      .bar([-0.5, -0.2, 0], [0, 0, 0], 0.016, 0x4c5160, 3)
      .bar([0.5, -0.2, 0], [0, 0, 0], 0.016, 0x4c5160, 3)
      .ball(0.08, PALETTE.red, 0, 0, 0, undefined, 6),
    { parent: trolley, shadow: true },
  );
  let round = 0;
  let rush = 0;
  let sway = 0;
  let speed = 0;
  const tap = () => {
    rush = 3;
    speed += 2.4;
    playHoist('crane');
    load.locate(spot);
    bits.puff(spot.x, spot.y - 0.4, spot.z, 0.3, 0xffe9a8);
  };
  tappable(tower, 1.6, 0.9, tap);
  tappable(arm, 0.1, 0.9, tap);
  tappable(load, -0.4, 0.8, tap);

  // A stack of pipes where it picks them up.
  const stack = [
    [-0.36, 0.19],
    [0, 0.19],
    [0.36, 0.19],
    [-0.18, 0.5],
    [0.18, 0.5],
    [0, 0.81],
  ].map(([dz, y], i) => {
    const part = stage
      .part(pipe(0.18, 2, PIPES[i]!), { shadow: true })
      .at(pipes.x, GROUND + y!, pipes.z + dz!);
    return { part, y: GROUND + y!, hop: new Hop(2.4), wait: -1 };
  });
  tappable(stack[3]!.part, 0.1, 0.9, () => {
    stack.forEach((s, i) => (s.wait = i * 0.09));
    playPipe(Math.floor(round * 97));
  });
  return (dt) => {
    rush = Math.max(0, rush - dt);
    round = (round + (dt / 20) * (rush > 0 ? 3.5 : 1)) % 1;
    const swing = clamp((0.5 - 0.5 * Math.cos(round * TURN)) * 1.8 - 0.4, 0, 1);
    const eased = smoothstep(swing);
    arm.ry = from + (to - from) * eased;
    trolley.at(0, 0.4, far + (close - far) * eased);
    const resting = swing === 0 || swing === 1;
    const low = eased > 0.5 ? HIGH - 4.2 : HIGH - 2;
    cable.sy = ease(cable.sy, resting ? low : 1.3, 1.4, dt);
    load.y = -cable.sy;
    for (let left = dt; left > 1e-6; left -= 0.03) {
      const h = Math.min(0.03, left);
      speed = clamp(speed + (-8 * sway - 0.8 * speed) * h, -4, 4);
      sway += speed * h;
    }
    trolley.rz = clamp(sway * 0.3, -0.5, 0.5);
    load.ry = Math.PI / 2 - arm.ry;
    for (const s of stack) {
      if (s.wait >= 0) {
        s.wait -= dt;
        if (s.wait < 0) s.hop.bounce();
      }
      s.hop.update(dt);
      s.part.y = s.y + s.hop.y;
      s.part.rx = s.hop.y * 5;
    }
  };
}

/** Pipes in the ground, and a crane on tracks that brings the next one in another color. */
function createTrench(world: World, { trench, trencher }: SiteTown): Update {
  const { stage, bits, tappable } = world;
  const spot = newVector();
  const pipes = [0, 1, 2].map((i) => {
    const part = stage
      .part(pipe(0.24, 1.7, PIPES[i * 2 + 1]!), { shadow: true })
      .at(trench.x - trench.width / 2 + 1.1 + i * 1.75, GROUND + 0.2, trench.z);
    const hop = new Hop(2.2);
    tappable(part, 0.2, 0.6, () => {
      hop.bounce();
      playPipe(i + 2);
      part.locate(spot, 0, 0.5, 0);
      bits.note(spot.x, spot.y, spot.z);
    });
    return { part, hop };
  });
  stage.part(crawler(1.2, 0.4), { shadow: true }).at(trencher.x, GROUND, trencher.z).fix();
  const cab = stage
    .part(layerCab(PALETTE.blue), { shadow: true })
    .at(trencher.x, GROUND, trencher.z);
  const cable = stage
    .part(sculpt().box(0.03, 1, 0.03, 0x4c5160, 0, -0.5, 0), { parent: cab })
    .at(0.12, 2.5, 1.75);
  const load = stage.part(
    sculpt()
      .attach(pipe(0.24, 1.2, 0xffffff), 0, -0.4, 0)
      .bar([-0.35, -0.2, 0], [0, 0, 0], 0.016, 0x4c5160, 3)
      .bar([0.35, -0.2, 0], [0, 0, 0], 0.016, 0x4c5160, 3),
    { parent: cab, shadow: true },
  );
  let color = 0;
  let round = 0;
  let rush = 0;
  load.tint(PIPES[color]!);
  const hop = new Hop(1.8);
  tappable(cab, 0.8, 1, () => {
    rush = 2.5;
    hop.bounce();
    color = (color + 1) % PIPES.length;
    load.tint(PIPES[color]!);
    playHoist('trencher');
  });
  return (dt) => {
    for (const { part, hop: h } of pipes) {
      h.update(dt);
      h.apply(part, GROUND + 0.2);
    }
    rush = Math.max(0, rush - dt);
    round = (round + (dt / 9) * (rush > 0 ? 3 : 1)) % 1;
    const down = smoothstep(0.5 - Math.cos(round * TURN) * 0.9);
    cable.sy = 0.7 + down * 1.1;
    load.at(0.12, 2.5 - cable.sy, 1.75);
    cab.ry = Math.sin(round * TURN) * 0.16;
    load.ry = -cab.ry;
    hop.update(dt);
    hop.apply(cab, GROUND);
  };
}

/** Pipes that stand up, from long to short: together they are an instrument. */
function createOrgan(world: World, { organ }: SiteTown): Update {
  const { stage, bits, tappable } = world;
  const spot = newVector();
  const pipes = PIPES.map((color, i) => {
    const height = 2.3 - i * 0.2;
    const part = stage
      .part(standingPipe(0.23, height, color), { shadow: true })
      .at(organ.x + (i - 3.5) * 0.62, GROUND, organ.z);
    const hop = new Hop(1.6);
    tappable(part, height * 0.6, 0.42, () => {
      hop.bounce();
      playPipe(i);
      part.locate(spot, 0, height + 0.3, 0);
      bits.note(spot.x, spot.y, spot.z);
    });
    return { part, hop };
  });
  return (dt) => {
    for (const { part, hop } of pipes) {
      hop.update(dt);
      hop.apply(part, GROUND);
    }
  };
}

/** Men and women at work. Tapped, they wave. */
function createWorkers(world: World, town: SiteTown): Update {
  const { stage, bits, random, tappable, overpasses } = world;
  const spot = newVector();
  const HATS = [PALETTE.yellow, PALETTE.white, PALETTE.blue, PALETTE.red] as const;
  let count = 0;
  const hire = (x: number, z: number, y = GROUND) => {
    const n = count++;
    const person = new Person(world, {
      ...randomLook(random, false),
      hat: 'helmet',
      hatColor: HATS[n % HATS.length]!,
      top: n % 3 === 2 ? 0xd8f23c : PALETTE.orange,
      dress: false,
    });
    person.root.at(x, y, z);
    person.ground = y;
    tappable(person.root, 0.55, 0.42, () => {
      person.cheer();
      playHeyHo(n);
    });
    return person;
  };
  const updates: Update[] = [];

  // They dig with shovels.
  for (const [i, [x, z, heading]] of (
    [
      [27.9, -70.6, 0.9],
      [30.3, -70.2, -0.6],
      [28.3, -72.4, 0.5],
      [41.2, -65, 0.2],
      [33, -62.6, -0.4],
    ] as const
  ).entries()) {
    const person = hire(x, z);
    const tool = stage.part(shovel(), { parent: person.arms[1] }).at(0, -0.24, 0.02);
    const px = x + Math.sin(heading) * 0.72;
    const pz = z + Math.cos(heading) * 0.72;
    if (i !== 3)
      stage
        .part(sculpt().cone(0.4, 0.34, DIRT, 0, 0.14, 0, undefined, 7), { shadow: true })
        .at(px, GROUND, pz)
        .fix();
    let phase = i * 0.23;
    updates.push((dt) => {
      const before = phase;
      phase = (phase + dt * 0.55) % 1;
      person.walk(dt, 0, heading);
      const busy = person.cheering <= 0;
      tool.rx = busy ? 0.35 : 0;
      if (!busy) return;
      const dig = Math.sin(phase * TURN);
      person.body.rx = 0.22 + dig * 0.2;
      person.arms[0].turn(-0.95 + dig * 0.45, 0, 0.35);
      person.arms[1].turn(-0.75 + dig * 0.45, 0, -0.2);
      if (before < 0.7 && phase >= 0.7) bits.splash(px, 0.35, pz, 3, 1.5, 0.5, DIRT);
    });
  }

  // One with a wheelbarrow, from the diggers to the bulldozer and back.
  {
    const person = hire(31.8, -69);
    const barrow = stage.part(wheelbarrow(), { parent: person.root, shadow: true }).at(0, 0, 0.62);
    const [z0, z1] = [-72.4, -67.4];
    let way = 1;
    let z = -69;
    updates.push((dt) => {
      const moving = person.cheering <= 0;
      const step = moving ? dt * 0.65 : 0;
      z += way * step;
      if (z > z1) way = -1;
      else if (z < z0) way = 1;
      person.root.z = z;
      person.walk(dt, step, way > 0 ? 0 : Math.PI);
      if (moving) for (const arm of person.arms) arm.turn(-0.75, 0, 0);
      barrow.rx = moving ? -0.08 : 0;
    });
  }

  // A pneumatic drill.
  {
    const x = 38.9;
    const z = -65.6;
    const person = hire(x, z);
    const tool = stage.part(jackhammer(), { shadow: true }).at(x + 0.2, GROUND, z + 0.34);
    let busy = 0;
    let dust = 0;
    const drill = () => {
      busy = 1.4;
      playDrill();
    };
    tappable(tool, 0.3, 0.45, drill);
    updates.push((dt, time) => {
      busy = busy > 0 ? busy - dt : busy;
      person.walk(dt, 0, 0.5);
      const on = busy > 0 || time % 7 < 2.2;
      const shake = on ? Math.abs(Math.sin(time * 38)) * 0.06 : 0;
      tool.y = GROUND + shake;
      if (person.cheering <= 0) {
        for (const arm of person.arms) arm.turn(-0.85 - shake, 0, 0);
        person.body.y = shake * 0.6;
      }
      dust -= dt * 5;
      if (!on || dust > 0) return;
      dust = 1;
      bits.puff(tool.x, 0.1, tool.z, 0.2, 0xe8d3b0);
    });
  }

  // Somebody on the scaffold, with a hammer.
  {
    const { house } = town;
    const person = hire(house.x - 1.1, house.z + house.depth / 2 + 0.36, GROUND + 2.05);
    stage
      .part(
        sculpt()
          .bar([0, 0.02, 0], [0, -0.05, 0.3], 0.022, PALETTE.wood, 4)
          .box(0.18, 0.09, 0.08, 0x8f95a3, 0, -0.05, 0.31),
        { parent: person.arms[1] },
      )
      .at(0, -0.22, 0);
    updates.push((dt, time) => {
      person.walk(dt, 0, -2.4);
      if (person.cheering <= 0) person.arms[1].turn(-1.5 + Math.sin(time * 9) * 0.45, 0, 0.1);
    });
    tappable(
      stage
        .part(null)
        .at(house.x + 1.2, 1.4, house.z + house.depth / 2)
        .fix(),
      0,
      1,
      () => {
        playHammer('house');
        person.hop.bounce();
        bits.puff(house.x + 1.2, 1.6, house.z + house.depth / 2 + 0.2, 0.4, 0xf3e4c8);
      },
    );
  }

  // Keeps an eye on the level crossing: the sign goes up when a train comes.
  {
    const person = hire(OVERPASS.x + 3.1, -50.9);
    const sign = stage.part(stopSign(), { parent: person.arms[1], shadow: true }).at(0, -0.22, 0);
    let up = 0;
    updates.push((dt, time) => {
      person.walk(dt, 0, TO_CAMERA + Math.sin(time * 0.4) * 0.3);
      up = ease(up, overpasses[0]?.closed ? 1 : 0, 6, dt);
      sign.rx = Math.PI;
      if (person.cheering > 0) return;
      person.arms[1].turn(-0.35 - up * 2.5, 0, 0.35 + Math.sin(time * 8) * 0.12 * up);
      sign.rx = Math.PI * up + (1 - up) * 0.2;
    });
  }
  return (dt, time) => updates.forEach((update) => update(dt, time));
}

/** Two dump trucks, a garbage truck and a concrete mixer drive around, but never leave. */
function createTrucks(world: World): Update {
  const { stage, bits, effects, crossings, random, tappable } = world;
  const shared = crossings instanceof Traffic;
  const traffic = shared ? crossings : new Traffic(createNetwork(), Math.floor(random() * 2 ** 32));
  const spot = newVector();
  const LENGTH = 2.55;
  const TRICK = 2.4;

  /** Dresses up a truck; returns what it does at `t`, from 0 to 1 during its trick. */
  type Dress = (body: Part) => (dt: number, t: number, moved: number) => void;
  const dump =
    (color: number): Dress =>
    (body) => {
      const bed = stage.part(tipper(color), { parent: body, shadow: true }).at(0, TIP.y, TIP.z);
      const cargo = stage.part(heapOfDirt(), { parent: bed }).at(0, 0.12, 0);
      let spilled = 0;
      return (dt, t) => {
        bed.rx = -Math.sin(Math.PI * t) * 0.9;
        // The load is back as soon as the bed is down.
        cargo.visible = t < 0.45;
        spilled -= dt * 11;
        if (t < 0.25 || t > 0.6 || spilled > 0) return;
        spilled = 1;
        bed.locate(spot, 0, 0.1, -0.15);
        bits.splash(spot.x, spot.y, spot.z, 3, 1, 0.6, DIRT);
      };
    };
  const garbage: Dress = (body) => {
    stage
      .part(compactor(PALETTE.green, PALETTE.white), { parent: body, shadow: true })
      .at(0, TIP.y - 0.06, TIP.z);
    const bin = stage.part(wheelieBin(PALETTE.blue), { parent: body, shadow: true });
    let eaten = 0;
    return (dt, t) => {
      // Up, over and down again.
      const up = Math.sin(Math.PI * t);
      bin.at(0, 0.42 + up * 0.85, TIP.z - 0.34 + up * 0.22);
      bin.rx = up * 2.3;
      eaten -= dt * 8;
      if (t < 0.35 || t > 0.65 || eaten > 0) return;
      eaten = 1;
      bin.locate(spot);
      bits.splash(spot.x, spot.y, spot.z, 2, 1.4, 0.4, PIPES[Math.floor(t * 40) % PIPES.length]!);
    };
  };
  const mixer: Dress = (body) => {
    stage.part(chute(PALETTE.white), { parent: body, shadow: true });
    const tilted = stage.part(null, { parent: body }).at(0, 1.02, -0.28).turn(0.2, 0, 0);
    const barrel = stage.part(drum(PALETTE.white, PALETTE.red), { parent: tilted, shadow: true });
    return (dt, t) => {
      barrel.rz = (barrel.rz + dt * (t > 0 ? 11 : 1.3)) % TURN;
    };
  };
  const fleet: [number, number, Dress, (key: string) => void][] = [
    [PALETTE.yellow, PALETTE.white, dump(PALETTE.yellow), playTip],
    [PALETTE.green, PALETTE.white, garbage, playMunch],
    [PALETTE.red, PALETTE.yellow, mixer, playSlosh],
    [PALETTE.blue, PALETTE.yellow, dump(PALETTE.orange), playTip],
  ];
  const updates = fleet.map(([color, accent, dress, sound], i): Update => {
    const id = `works ${i}`;
    traffic.add(id, LENGTH, { home: 'site' });
    const root = stage.part(null);
    const body = stage.part(truck(color, accent), { parent: root, shadow: true });
    headlights(world, body, { front: LENGTH / 2 });
    tailLights(world, body, -LENGTH / 2);
    const wheels = addWheels(stage, body, accent);
    const act = dress(body);
    const hop = new Hop(1.9);
    let left = 0;
    let taps = 0;
    let travelled = 0;
    tappable(root, 0.6, 0.95, () => {
      traffic.boost(id);
      hop.bounce();
      effects.sparkle(root.locate(spot, 0, 1.5, 0));
      if (left > 0 || taps++ % 3 === 2) return playBackUp(id, 1 + i * 0.07);
      left = TRICK;
      sound(id);
    });
    return (dt, time) => {
      const pose = traffic.pose(id);
      const car = traffic.get(id);
      root.visible = !!pose;
      if (!pose || !car) return;
      const moved = car.travelled - travelled;
      travelled = car.travelled;
      root.x = pose.x;
      root.z = pose.z;
      root.ry = Math.atan2(pose.hx, pose.hz);
      for (const { part, r } of wheels) part.rx = (part.rx + moved / r) % TURN;
      left = Math.max(0, left - dt);
      act(dt, left > 0 ? 1 - left / TRICK : 0, moved);
      hop.update(dt);
      hop.apply(body);
      body.y += Math.abs(Math.sin(time * 17 + i)) * 0.01;
    };
  });
  return (dt, time) => {
    if (!shared) traffic.step(dt);
    for (const update of updates) update(dt, time);
  };
}

/** Behind one of the doors somebody is busy. */
function createToilets(world: World, { toilets }: SiteTown): Update {
  const { stage, random, tappable } = world;
  const updates = [0, 1].map((i): Update => {
    const x = toilets.x + i * 1.25;
    const color = [PALETTE.teal, PALETTE.pink][i]!;
    const root = stage.part(toilet(color), { shadow: true }).at(x, GROUND, toilets.z).fix();
    const door = stage
      .part(toiletDoor([PALETTE.yellow, PALETTE.white][i]!), { parent: root })
      .at(-0.4, 0, 0.44);
    const guest = new Person(
      world,
      { ...randomLook(random, i === 1), hat: 'helmet', hatColor: PALETTE.yellow, dress: false },
      root,
      0.95,
    );
    guest.ground = 0.1;
    guest.root.at(0, 0.1, 0.02);
    let open = 0;
    let left = 0;
    tappable(root, 0.8, 0.65, () => {
      left = 2.2;
      guest.cheer();
      playFlush();
    });
    return (dt) => {
      left = Math.max(0, left - dt);
      open = ease(open, left > 0 ? 1 : 0, 9, dt);
      door.ry = -open * 1.9;
      guest.root.visible = open > 0.02;
      guest.walk(dt, 0, 0.3);
    };
  });
  return (dt, time) => updates.forEach((update) => update(dt, time));
}

/** Things that stand still, but not when they are tapped. */
function createYard(world: World, { plant, bays, bins, huts }: SiteTown): Update {
  const { stage, bits, effects, tappable } = world;
  const spot = newVector();
  const on = (x: number, y: number, z: number, radius: number, tap: () => void) =>
    tappable(stage.part(null).at(x, y, z).fix(), 0, radius, tap);
  let dust = 0;
  on(plant.x - 0.75, 2.4, plant.z + 0.5, 1.2, () => {
    dust = 1.6;
    playSlosh('plant');
  });
  for (let i = 0; i < 3; i++) {
    const x = bays.x + ((i + 0.5) / 3 - 0.5) * bays.width;
    on(x, 0.5, bays.z, 0.9, () => {
      bits.splash(x, 0.8, bays.z, 14, 3, 1.1, [0xf7d98f, 0xa9adb8, 0xb8765a][i]!);
      playTip(`bay${i}`, 1.3);
    });
  }
  for (let i = 0; i < 3; i++) {
    const x = bins.x + (i - 1) * 1.55;
    on(x, 0.6, bins.z, 0.7, () => {
      for (let k = 0; k < 4; k++) bits.splash(x, 1, bins.z, 3, 2.8, 0.6, PIPES[(i + k * 2) % 8]!);
      playMunch(`bin${i}`);
    });
  }
  on(huts.x, 1.3, huts.z + 0.8, 1.3, () => {
    playHeyHo(3);
    effects.confetti(spot.set(huts.x, 2.6, huts.z + 1));
  });
  return (dt) => {
    if (dust <= 0) return;
    const before = Math.floor(dust * 9);
    dust -= dt;
    if (Math.floor(dust * 9) !== before)
      bits.puff(plant.x - 0.75, 4.4, plant.z, 0.45, 0xffffff, 0.6);
  };
}

/** Everything that moves on the construction site. */
export function createSite(world: World, site: SiteTown): Actor {
  const updates = [
    createHaul,
    createDozer,
    createRollers,
    createCrane,
    createTrench,
    createOrgan,
    createWorkers,
    createTrucks,
    createToilets,
    createYard,
  ].map((create) => create(world, site));
  return {
    update(dt, time) {
      for (let i = 0; i < updates.length; i++) updates[i]!(dt, time);
    },
  };
}
