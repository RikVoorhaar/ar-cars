import * as THREE from 'three';
import { clamp, ease, easeAngle, Hop, PALETTE, smoothstep, Wander } from './common.ts';
import { sculpt } from './sculpt.ts';
import type { Part } from './stage.ts';
import { WATER } from './zooBig.ts';
import { Fun, Turns, type Zoo, leap } from './zooCreature.ts';
import * as kinds from './zooKinds.ts';
import { playZoo } from './zooSounds.ts';

const wave = Math.sin;

/** Seconds of one round for a penguin, and how many there are. */
const ROUND = 17;
const PENGUINS = 4;

/** Waddle up the ice, slide down on the belly, swim a round and climb out. */
function penguins(zoo: Zoo): void {
  const { world, plan, root } = zoo;
  const { stage } = world;
  const room = plan.rooms.penguins;
  const pool = room.pool!;
  const n = plan.near;
  // An ice hill along the back with steps on the far side and a slide into the water.
  const back = room.z - room.hd * 0.53;
  const topX = room.x - n * room.hw * 0.3;
  const HEIGHT = 0.85;
  const endX = pool.x + n * pool.rx * 0.3;
  const endZ = pool.z - pool.rz * 0.5;
  const slope = Math.hypot(endX - topX, endZ - back);
  const turn = Math.atan2(endX - topX, endZ - back);
  const hill = sculpt()
    .tube(0.42, 0.58, HEIGHT, 0xe3f5ff, 0, HEIGHT / 2, 0, undefined, 8)
    .ball(0.32, 0xffffff, -n * 0.35, 0.2, -0.25, [1.2, 0.8, 1], 6);
  hill.add(
    new THREE.BoxGeometry(0.46, 0.09, Math.hypot(slope, HEIGHT) + 0.05),
    0xbfe8ff,
    (Math.sin(turn) * slope) / 2,
    HEIGHT / 2 - 0.02,
    (Math.cos(turn) * slope) / 2,
    [Math.atan2(HEIGHT, slope), turn, 0],
  );
  for (let i = 0; i < 3; i++)
    hill.box(
      0.4,
      HEIGHT * (0.75 - i * 0.24),
      0.5,
      0xf4fbff,
      -n * (0.5 + i * 0.24),
      HEIGHT * (0.375 - i * 0.12),
      0,
    );
  stage.part(hill, { parent: root, shadow: true }).at(topX, 0, back).fix();

  // The round: [share of the time, x, z, height, on its belly].
  const left = room.x - n * room.hw * 0.72;
  const w = (a: number) =>
    [pool.x + n * Math.cos(a) * pool.rx * 0.68, pool.z + Math.sin(a) * pool.rz * 0.6] as const;
  const stops: readonly (readonly [number, number, number, number, number])[] = [
    [0, left, room.z - room.hd * 0.12, 0.03, 0],
    [0.12, left, back, 0.03, 0],
    [0.25, topX, back, HEIGHT, 0],
    [0.34, topX, back, HEIGHT, 0],
    [0.38, topX + (endX - topX) * 0.12, back + (endZ - back) * 0.12, HEIGHT * 0.92, 1],
    [0.45, endX, endZ, WATER - 0.02, 1],
    [0.54, ...w(0.15), WATER - 0.08, 1],
    [0.63, ...w(1.2), WATER - 0.08, 1],
    [0.72, ...w(2.2), WATER - 0.08, 1],
    [0.81, ...w(2.95), WATER - 0.08, 1],
    [0.87, left, room.z + room.hd * 0.08, 0.03, 0],
  ];
  const place = (t: number, out: { x: number; y: number; z: number; belly: number }) => {
    let i = stops.length - 1;
    while (i > 0 && stops[i]![0] > t) i--;
    const a = stops[i]!;
    const b = stops[(i + 1) % stops.length]!;
    const u = (t - a[0]) / ((i + 1 === stops.length ? 1 : b[0]) - a[0]);
    out.x = a[1] + (b[1] - a[1]) * u;
    out.z = a[2] + (b[2] - a[2]) * u;
    out.y = a[3] + (b[3] - a[3]) * u;
    out.belly = a[4] + (b[4] - a[4]) * smoothstep(u * 2);
    return out;
  };

  let clock = 0;
  let hurry = 0;
  const at = { x: 0, y: 0, z: 0, belly: 0 };
  const ahead = { x: 0, y: 0, z: 0, belly: 0 };
  for (let i = 0; i < PENGUINS; i++) {
    const size = i === 3 ? 0.78 : 1.02;
    const me = stage.part(null, { parent: root });
    const body = stage.part(kinds.penguin(), { parent: me, shadow: true }).scale(size);
    const wings = [-1, 1].map((side) =>
      stage.part(kinds.flipper(0x2f3550), { parent: body }).at(side * 0.18, 0.42, 0),
    );
    zoo.residents.push({ kind: 'penguin', id: `penguin${i}`, root: me, radius: 0.18 });
    const flips = new Turns(10);
    const hop = new Hop(2.6);
    let heading = 0;
    let flap = 0;
    let wet = false;
    const cheer = () => {
      flips.add();
      leap(hop);
      flap = 1.2;
      hurry = Math.min(2.5, hurry + 1.5);
    };
    zoo.tappable('penguin', me, 0.35, 0.36, () => {
      cheer();
      playZoo('honk', `penguin${i}`, [0, 2, -2, 6][i]!);
    });
    zoo.feasts.push(cheer);
    zoo.updates.push((dt, time) => {
      if (i === 0) {
        hurry = Math.max(0, hurry - dt);
        clock = (clock + (dt / ROUND) * (hurry > 0 ? 2.6 : 1)) % 1;
      }
      const t = (clock + i / PENGUINS) % 1;
      place(t, at);
      place((t + 0.012) % 1, ahead);
      hop.update(dt);
      flap = Math.max(0, flap - dt);
      me.at(at.x, at.y + hop.y, at.z);
      const dx = ahead.x - at.x;
      const dz = ahead.z - at.z;
      if (Math.hypot(dx, dz) > 1e-4) heading = easeAngle(heading, Math.atan2(dx, dz), 9, dt);
      else heading = easeAngle(heading, zoo.front, 6, dt);
      me.ry = heading + flips.update(dt);
      const { belly } = at;
      const sliding = belly > 0.5 && at.y > WATER + 0.05;
      body.rx = belly * (sliding ? 1.75 : 1.45);
      body.y = belly * 0.16;
      body.z = -belly * 0.25;
      body.rz = belly > 0.5 ? wave(time * 9 + i) * 0.06 : wave(time * 10 + i * 2) * 0.14;
      const out =
        flap > 0 ? 1.1 + wave(time * 34) * 0.6 : 0.3 + belly * 0.9 + wave(time * 8) * 0.12;
      wings[0]!.rz = -out;
      wings[1]!.rz = out;
      const swims = belly > 0.5 && at.y <= WATER + 0.05;
      if (swims && !wet) zoo.splash(me, 0, 0.1, 0, 5, 1.8);
      wet = swims;
    });
  }
}

/** Balances a ball on its nose, tosses it up, spins and catches it. */
function seaLion(zoo: Zoo): void {
  const { world, plan, root } = zoo;
  const { stage } = world;
  const home = plan.homes.seaLion;
  const STAND = 0.36;
  stage
    .part(
      sculpt()
        .tube(0.5, 0.6, STAND, 0x3d8bfd, 0, STAND / 2, 0, undefined, 12)
        .tube(0.54, 0.54, 0.07, PALETTE.yellow, 0, STAND, 0, undefined, 12)
        .tube(0.63, 0.63, 0.05, PALETTE.red, 0, 0.07, 0, undefined, 12),
      { parent: root, shadow: true },
    )
    .at(home.x, 0, home.z)
    .fix();
  const { body, head, eyes } = kinds.seaLion();
  const me = stage.part(null, { parent: root }).at(home.x, STAND + 0.03, home.z);
  const torso = stage.part(body, { parent: me, shadow: true }).at(0, 0, 0.12).scale(1.12);
  const face = stage.part(head, { parent: torso, shadow: true }).at(0, 0.92, 0.17);
  const shut = stage.part(kinds.lids(eyes), { parent: face });
  const flippers = [-1, 1].map((side) =>
    stage.part(kinds.flipper(0x6b4d40, 0.42), { parent: torso }).at(side * 0.19, 0.42, 0.1),
  );
  const ball = stage.part(kinds.ball(0.18), { parent: me, shadow: true });
  zoo.residents.push({ kind: 'sea lion', id: 'seaLion', root: me, radius: 0.6, home: 'seaLion' });

  const REST = 1.42;
  const fly = { y: 0, speed: 0 };
  const spin = new Turns(9);
  const fun = new Fun(1.3);
  const toss = () => {
    fly.speed = Math.max(fly.speed, fly.y > 1.5 ? 0 : 5.2);
    spin.add();
    fun.start();
  };
  zoo.tappable('sea lion', me, 0.7, 0.6, () => {
    toss();
    playZoo('arf', 'seaLion');
  });
  zoo.feasts.push(toss);
  zoo.updates.push((dt, time) => {
    fun.update(dt);
    if (fly.speed !== 0 || fly.y > 0) {
      fly.speed -= 9.5 * dt;
      fly.y += fly.speed * dt;
      if (fly.y <= 0) {
        fly.y = 0;
        fly.speed = fly.speed < -2.5 ? -fly.speed * 0.25 : 0;
      }
    }
    const sway = wave(time * 1.7) * 0.09;
    me.ry = zoo.front + wave(time * 0.5) * 0.3 + spin.update(dt);
    torso.rz = sway;
    face.rx = -0.3;
    face.rz = -sway * 0.8;
    // The ball lies between its eyes and follows the sway.
    ball.at(-wave(sway) * 1.35, REST + fly.y, 0.36);
    ball.rx = time * 1.5 + fly.y * 3;
    ball.rz = time * 0.8;
    const clap = fun.level * (0.55 + wave(time * 26) * 0.45);
    flippers[0]!.turn(-0.5 - clap * 0.9, 0, -0.75 + clap * 0.9);
    flippers[1]!.turn(-0.5 - clap * 0.9, 0, 0.75 - clap * 0.9);
    shut.visible = time % 3.7 < 0.13;
  });
}

/** Three on one leg each; a tap makes one dance from leg to leg. */
function flamingos(zoo: Zoo): void {
  const { world, plan, root } = zoo;
  const { stage } = world;
  (['flamingo1', 'flamingo2', 'flamingo3'] as const).forEach((id, i) => {
    const home = plan.homes[id];
    const size = [1.2, 1.35, 1.1][i]!;
    const { body, head, eyes } = kinds.flamingo();
    const me = stage.part(null, { parent: root }).at(home.x, 0, home.z).scale(size);
    const torso = stage.part(body, { parent: me, shadow: true });
    const neck = stage.part(head, { parent: torso }).at(0, 0.07, 0.17);
    const shut = stage.part(kinds.lids(eyes), { parent: neck });
    const wings = [-1, 1].map((side) =>
      stage.part(kinds.flamingoWing(side), { parent: torso }).at(side * 0.085, 0.06, 0),
    );
    const legs = [-1, 1].map((side) => {
      const thigh = stage
        .part(kinds.flamingoLeg(false), { parent: torso })
        .at(side * 0.05, -0.1, 0);
      return [
        thigh,
        stage.part(kinds.flamingoLeg(true), { parent: thigh }).at(0, -0.24, 0),
      ] as const;
    });
    zoo.residents.push({ kind: 'flamingo', id, root: me, radius: home.radius, home: id });
    const fun = new Fun(1.4);
    const hop = new Hop(2);
    // 0 stands on the left leg and 1 on the right one.
    let side = i % 2;
    let lean = side;
    let beat = 0;
    const dance = () => {
      fun.start();
      leap(hop);
    };
    zoo.tappable('flamingo', me, 0.7, 0.36, () => {
      dance();
      playZoo('flap', id, [0, 4, -3][i]!);
    });
    zoo.feasts.push(dance);
    zoo.updates.push((dt, time) => {
      fun.update(dt);
      hop.update(dt);
      hop.apply(me, 0, size);
      beat -= dt * (fun.on ? 1 : 0.05);
      if (beat < 0) {
        beat = 0.24;
        side = 1 - side;
      }
      lean = ease(lean, side, 14, dt);
      const { level } = fun;
      torso.y = 0.59;
      torso.rz = (lean - 0.5) * -0.12 + wave(time * 1.1 + i) * 0.025;
      me.ry = zoo.front + (i - 1) * 0.5 + wave(time * 0.4 + i) * 0.2 + wave(time * 9) * 0.5 * level;
      for (let k = 0; k < 2; k++) {
        const up = k === 0 ? lean : 1 - lean;
        legs[k]![0].rx = -up * 1.0;
        legs[k]![1].rx = up * 2.3;
        const open = (k ? 1 : -1) * level * (1.25 + wave(time * 30) * 0.5);
        wings[k]!.rz = open;
      }
      neck.rx = wave(time * 0.9 + i * 2) * 0.1 + level * wave(time * 15) * 0.2;
      neck.ry = wave(time * 0.6 + i) * 0.5;
      shut.visible = (time + i) % 3.1 < 0.13;
    });
  });
}

/** Look out of their burrows; tap one and it pops away and up again. */
function meerkats(zoo: Zoo): void {
  const { world, plan, root } = zoo;
  const { stage } = world;
  const room = plan.rooms.desert;
  const n = plan.near;
  const spots = [
    [0.92, -0.72],
    [1.6, -0.35],
    [0.95, 0.35],
    [1.62, 0.75],
  ] as const;
  const mounds = sculpt();
  for (const [x, z] of spots)
    mounds
      .tube(0.2, 0.36, 0.14, 0xe3bd72, n * x, 0.09, z, undefined, 9)
      .tube(0.15, 0.15, 0.02, 0x8a5f35, n * x, 0.165, z, undefined, 9);
  stage.part(mounds, { parent: root }).at(room.x, 0, room.z).fix();
  spots.forEach(([x, z], i) => {
    const size = [1.15, 1, 1.1, 0.85][i]!;
    const me = stage.part(null, { parent: root }).at(room.x + n * x, 0.12, room.z + z);
    const body = stage.part(kinds.meerkat(), { parent: me }).scale(size);
    zoo.residents.push({ kind: 'meerkat', id: `meerkat${i}`, root: me, radius: 0.22 });
    /** Below zero it is down. */
    let up = i * 1.7;
    let height = 0;
    let twirl = 0;
    let speed = 0;
    const duck = () => {
      // From under the ground it jumps out instead.
      up = height < 0.4 ? 0 : -0.42;
      twirl = 1;
    };
    zoo.tappable('meerkat', me, 0.35, 0.36, () => {
      duck();
      playZoo('pop', `meerkat${i}`, [0, 3, 5, 8][i]!);
    });
    zoo.feasts.push(duck);
    zoo.updates.push((dt, time) => {
      up += dt;
      if (up > 8 + i * 1.9) up = -1.1;
      twirl = Math.max(0, twirl - dt * 0.9);
      // A springy way up.
      const goal = up > 0 ? 1 : 0;
      for (let left = dt; left > 1e-6; left -= 0.016) {
        const h = Math.min(0.016, left);
        speed += ((goal - height) * 190 - speed * 14) * h;
        height += speed * h;
      }
      body.y = -0.62 * size * (1 - clamp(height, -0.1, 1.25));
      body.visible = height > 0.04;
      body.ry = zoo.front + wave(time * 0.9 + i * 1.9) * 0.9 * (1 - twirl) + twirl * twirl * 12;
      body.sy = size * (1 + clamp(speed * 0.02, -0.2, 0.25));
    });
  });
}

/** Everybody in the little jungle, and the birds at the gate. */
function tortoise(zoo: Zoo): void {
  const { world, plan, root } = zoo;
  const { stage } = world;
  const home = plan.homes.tortoise;
  const me = stage.part(null, { parent: root });
  const shell = stage.part(kinds.tortoiseShell(), { parent: me, shadow: true });
  const head = stage.part(kinds.tortoiseHead(), { parent: me }).at(0, 0.1, 0.3);
  const legs = stage.part(kinds.tortoiseLegs(), { parent: me });
  zoo.residents.push({
    kind: 'tortoise',
    id: 'tortoise',
    root: me,
    radius: 0.42,
    home: 'tortoise',
  });
  const wander = new Wander(home, 0.1, world.random, 3);
  const hide = new Fun(1.5, 15);
  const hop = new Hop(1.8);
  let spin = 0;
  let heading = zoo.front;
  const tap = () => {
    hide.start();
    leap(hop);
    spin = Math.min(14, spin + 9);
  };
  zoo.tappable('tortoise', me, 0.25, 0.42, () => {
    tap();
    playZoo('click', 'tortoise');
  });
  zoo.feasts.push(tap);
  zoo.updates.push((dt, time) => {
    hide.update(dt);
    hop.update(dt);
    hop.apply(me, 0, 1.12);
    spin = ease(spin, 0, 2.2, dt);
    const { level } = hide;
    if (level < 0.05) {
      wander.heading = heading;
      wander.update(dt);
      heading = wander.heading;
      me.x = wander.x;
      me.z = wander.z;
    } else if (spin > 0.4) heading += spin * dt;
    else heading = easeAngle(heading, zoo.front, 5, dt);
    me.ry = heading;
    shell.y = -0.07 * level;
    shell.rz = wander.moving ? wave(time * 7) * 0.05 : 0;
    const out = 1 - level;
    head.scale(0.25 + 0.75 * out);
    head.z = 0.3 - level * 0.28;
    head.y = 0.1 + level * 0.05;
    head.ry = wave(time * 0.8) * 0.4 * out;
    legs.sx = legs.sz = 0.4 + 0.6 * out;
    legs.y = wander.moving ? Math.abs(wave(time * 7)) * 0.02 : 0;
  });
}

const BEADS = 12;
/** Slithers around in waves; a tap turns it into a bouncing spring. */
function snake(zoo: Zoo): void {
  const { world, plan, root } = zoo;
  const { stage } = world;
  const room = plan.rooms.jungle;
  const n = plan.near;
  const cx = room.x - n * 0.95;
  const cz = room.z + 0.8;
  const R = 0.36;
  const me = stage.part(null, { parent: root }).at(cx, 0.04, cz).scale(1.35);
  const beads: Part[] = [];
  for (let i = 0; i < BEADS; i++) beads.push(stage.part(kinds.snakeBead(i, BEADS), { parent: me }));
  const head = stage.part(kinds.snakeHead(), { parent: me });
  const tongue = stage.part(kinds.snakeTongue(), { parent: head }).at(0, 0.11, 0.2);
  zoo.residents.push({ kind: 'snake', id: 'snake', root: me, radius: 0.55 });
  const fun = new Fun(1.5, 9);
  const hop = new Hop(3.2);
  const tap = () => {
    fun.start();
    leap(hop);
  };
  zoo.tappable('snake', me, 0.3, 0.5, () => {
    tap();
    playZoo('rattle', 'snake');
  });
  zoo.feasts.push(tap);
  let crawled = 0;
  zoo.updates.push((dt, time) => {
    fun.update(dt);
    hop.update(dt);
    const { level } = fun;
    if (fun.on && hop.resting) leap(hop, 0.8);
    crawled += dt * 0.3 * (1 - level);
    const stretch = 1 + hop.y * 0.9 + wave(time * 16) * 0.12 * level;
    for (let i = -1; i < BEADS; i++) {
      // On the ground: around in a ring that waves in and out. As a spring: up in a spiral.
      const back = (i + 1) * 0.135;
      const a = (crawled - back) / R;
      const r = R + wave(a * 4 + 1) * 0.07;
      const b = -(i + 1) * 0.95 + time * 2;
      const lift = (BEADS - i - 1) * 0.052 * stretch;
      const flatX = Math.sin(a) * r;
      const flatZ = Math.cos(a) * r;
      const x = flatX + (Math.sin(b) * 0.21 - flatX) * level;
      const z = flatZ + (Math.cos(b) * 0.21 - flatZ) * level;
      const part = i < 0 ? head : beads[i]!;
      part.at(x, lift * level + (i < 0 ? 0.04 + 0.1 * level : 0), z);
      const flat = Math.atan2(Math.cos(a), -Math.sin(a));
      if (i < 0) {
        part.ry = easeAngle(flat, zoo.front, level * 6, 1);
        part.rx = -0.15 + wave(time * 1.4) * 0.12;
      } else part.ry = level > 0.5 ? b + Math.PI / 2 : flat;
    }
    const flick = level > 0.3 ? 1 : clamp((wave(time * 1.3) - 0.55) * 5, 0, 1);
    tongue.sz = Math.max(0.01, flick);
    tongue.rx = wave(time * 30) * 0.3;
  });
}

const COLORS = [0x58d365, 0xff6fae, 0x4aa8ff, 0xffc52e, 0xa86bf0, 0xff7a3d] as const;
/** On a branch; every tap gives it another color, and it catches a fly. */
function chameleon(zoo: Zoo): void {
  const { world, plan, root } = zoo;
  const { stage } = world;
  const room = plan.rooms.jungle;
  const n = plan.near;
  const x = room.x + n * 0.25;
  const z = room.z - 0.45;
  const TOP = 0.98;
  const wood = PALETTE.darkWood;
  // A bare branch on a stump, along the diagonal so that it is seen from the side.
  stage
    .part(
      sculpt()
        .tube(0.13, 0.19, TOP - 0.1, wood, -0.5, (TOP - 0.1) / 2, 0, undefined, 7)
        .bar([-0.68, TOP - 0.13, 0], [0.75, TOP - 0.02, 0], 0.065, wood, 6)
        .bar([0.35, TOP - 0.05, 0], [0.62, TOP + 0.3, -0.05], 0.035, wood, 5)
        .ball(0.14, PALETTE.leaf, 0.66, TOP + 0.36, -0.05, [1.2, 0.6, 1], 6)
        .ball(0.12, PALETTE.darkLeaf, -0.72, TOP, 0, [1.2, 0.7, 1.2], 6),
      { parent: root, shadow: true },
    )
    .at(x, 0, z)
    .turn(0, zoo.front, 0)
    .fix();
  const me = stage
    .part(null, { parent: root })
    .at(x, TOP - 0.01, z)
    .turn(0, zoo.front - Math.PI / 2 + 0.25, 0)
    .scale(1.4);
  const body = stage.part(kinds.chameleon(), { parent: me, shadow: true });
  const eyes = [-1, 1].map((side) =>
    stage.part(kinds.chameleonEye(), { parent: body }).at(side * 0.1, 0.25, 0.3),
  );
  const tongue = stage
    .part(sculpt().bar([0, 0, 0], [0, 0, 1], 0.016, 0xff6a8f, 4).ball(0.045, 0xff4f86, 0, 0, 1), {
      parent: body,
    })
    .at(0, 0.17, 0.4);
  zoo.residents.push({ kind: 'chameleon', id: 'chameleon', root: me, radius: 0.4 });
  const now = new THREE.Color(COLORS[0]);
  const goal = new THREE.Color(COLORS[0]);
  const hop = new Hop(1.6);
  let color = 0;
  let lick = 0;
  let wait = 9;
  const change = () => {
    color = (color + 1) % COLORS.length;
    goal.set(COLORS[color]!);
    wait = 9;
  };
  const tap = () => {
    change();
    leap(hop);
    lick = 0.55;
  };
  zoo.tappable('chameleon', me, 0.2, 0.45, () => {
    tap();
    playZoo('shimmer', 'chameleon', (color % 3) * 2);
  });
  zoo.feasts.push(tap);
  zoo.updates.push((dt, time) => {
    if ((wait -= dt) < 0) change();
    now.lerp(goal, 1 - Math.exp(-9 * dt));
    for (let i = 0; i < 3; i++) {
      const part = i ? eyes[i - 1]! : body;
      part.red = now.r;
      part.green = now.g;
      part.blue = now.b;
    }
    hop.update(dt);
    body.y = hop.y;
    body.sy = hop.stretch;
    body.rx = wave(time * 1.8) * 0.05;
    lick = Math.max(0, lick - dt);
    tongue.sz = Math.max(0.01, wave((1 - lick / 0.55) * Math.PI) * 0.55);
    tongue.visible = lick > 0;
    // Each eye looks its own way.
    eyes[0]!.ry = -1.2 + wave(time * 1.3) * 0.7;
    eyes[1]!.ry = 1.2 + wave(time * 0.9 + 2) * 0.7;
    eyes[0]!.rx = wave(time * 1.7) * 0.5;
    eyes[1]!.rx = wave(time * 1.1 + 1) * 0.5;
  });
}

function parrots(zoo: Zoo): void {
  const { world, plan, root } = zoo;
  const { stage } = world;
  const [px, pz] = plan.place(-1.15, 5.35);
  const TOP = 1.45;
  const wood = PALETTE.wood;
  stage
    .part(
      sculpt()
        .tube(0.06, 0.09, TOP, wood, 0, TOP / 2, 0, undefined, 6)
        .bar([-0.66, TOP, 0], [0.66, TOP, 0], 0.045, wood, 5)
        .tube(0.3, 0.36, 0.12, PALETTE.red, 0, 0.06, 0, undefined, 9)
        .ball(0.07, PALETTE.yellow, -0.67, TOP, 0, undefined, 6)
        .ball(0.07, PALETTE.yellow, 0.67, TOP, 0, undefined, 6),
      { parent: root, shadow: true },
    )
    .at(px, 0, pz)
    .turn(0, zoo.front, 0)
    .fix();
  const looks = [
    [0xf2413f, 0x3d8bfd, 0xffd23f],
    [0x2fb8f0, 0xffd23f, 0x2560d8],
    [0x4fcf4a, 0xff7f3d, 0xf2413f],
  ] as const;
  looks.forEach(([color, belly, tip], i) => {
    const along = (i - 1) * 0.43;
    const hx = px + Math.cos(zoo.front) * along;
    const hz = pz - Math.sin(zoo.front) * along;
    const me = stage
      .part(null, { parent: root })
      .at(hx, TOP + 0.04, hz)
      .scale(1.12);
    const body = stage.part(kinds.parrot(color, belly), { parent: me });
    const wings = [-1, 1].map((side) =>
      stage.part(kinds.parrotWing(color, tip), { parent: body }).at(side * 0.115, 0.2, 0),
    );
    zoo.residents.push({ kind: 'parrot', id: `parrot${i}`, root: me, radius: 0.15 });
    /** 0 to 1 along a round above the perch. */
    let trip = 1;
    let wide = 0;
    const tap = () => {
      if (trip >= 1) trip = 0;
      wide = 1;
    };
    zoo.tappable('parrot', me, 0.2, 0.32, () => {
      tap();
      playZoo('squawk', `parrot${i}`, [0, 4, -3][i]!);
    });
    zoo.feasts.push(tap);
    zoo.updates.push((dt, time) => {
      trip = Math.min(1, trip + dt * 0.75);
      wide = Math.max(0, wide - dt * 0.75);
      const flying = wave(trip * Math.PI) * (trip < 1 ? 1 : 0);
      const a = trip * Math.PI * 2;
      // Each has its own height, so three at once do not meet.
      me.x = hx + wave(a) * 0.75 * flying;
      me.z = hz + (1 - Math.cos(a)) * 0.35 * flying;
      me.y = TOP + 0.04 + flying * (0.5 + i * 0.42);
      me.ry = zoo.front + (trip < 1 ? a : wave(time * 0.8 + i * 2) * 0.45);
      body.rz = wave(time * 2.2 + i) * 0.08;
      body.y = Math.max(0, wave(time * 1.6 + i * 2)) * 0.03;
      const out = flying > 0.03 || wide > 0 ? 1.35 + wave(time * 38) * 0.75 : 0.12;
      wings[0]!.rz = -out;
      wings[1]!.rz = out;
    });
  });
}

/** Walks free on the lawn at the gate, and shows its tail. */
function peacock(zoo: Zoo): void {
  const { world, plan, root } = zoo;
  const { stage } = world;
  const [x, z] = plan.place(1.25, 6.2);
  const { body, head, legs } = kinds.peacock();
  const size = 1.2;
  const me = stage.part(null, { parent: root }).at(x, 0, z).scale(size);
  const torso = stage.part(body, { parent: me, shadow: true });
  const neck = stage.part(head, { parent: torso, shadow: true }).at(0, 0.44, 0.14);
  stage.part(legs, { parent: me }).at(0, 0.23, 0);
  const tail = stage.part(kinds.peacockTail(), { parent: torso }).at(0, 0.36, -0.14);
  zoo.residents.push({ kind: 'peacock', id: 'peacock', root: me, radius: 0.3 });
  const show = new Fun(2.8, 9);
  const hop = new Hop(1.6);
  let wait = 12;
  const open = () => {
    show.start();
    leap(hop);
  };
  zoo.tappable('peacock', me, 0.5, 0.55, () => {
    open();
    playZoo('shimmer', 'peacock', 5);
  });
  zoo.feasts.push(open);
  zoo.updates.push((dt, time) => {
    show.update(dt);
    hop.update(dt);
    hop.apply(me, 0, size);
    // Sometimes it shows off by itself.
    if ((wait -= dt) < 0) {
      wait = 16;
      show.start();
    }
    const { level } = show;
    tail.sx = 0.17 + level * 0.83;
    tail.sy = 0.85 + level * 0.15;
    // Folded it trails behind, open it stands up and shivers.
    tail.rx = -1.78 + level * 1.6;
    tail.rz = wave(time * 38) * 0.02 * level;
    me.ry =
      zoo.front + (1 - level) * (0.95 + wave(time * 0.35) * 0.4) + wave(time * 3) * 0.1 * level;
    neck.rx = Math.max(0, wave(time * 0.9)) * 0.5 * (1 - level) - level * 0.1;
    neck.ry = wave(time * 1.3) * 0.35;
  });
}

export function createSmallAnimals(zoo: Zoo): void {
  penguins(zoo);
  seaLion(zoo);
  flamingos(zoo);
  meerkats(zoo);
  tortoise(zoo);
  snake(zoo);
  chameleon(zoo);
  parrots(zoo);
  peacock(zoo);
}
