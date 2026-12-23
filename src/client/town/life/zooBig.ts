import { clamp, ease, PALETTE } from './common.ts';
import { sculpt } from './sculpt.ts';
import type { Part } from './stage.ts';
import { Creature, rearUp, rollOver, Turns, type Zoo, leap } from './zooCreature.ts';
import * as kinds from './zooKinds.ts';
import { playZoo } from './zooSounds.ts';

/** Height of the water in every pool. */
export const WATER = 0.05;

const wave = Math.sin;

function elephants(zoo: Zoo): void {
  const { stage } = zoo.world;
  for (const calf of [false, true]) {
    const me = new Creature(zoo, {
      kind: 'elephant',
      home: calf ? 'calf' : 'elephant',
      design: kinds.elephant(calf),
      size: calf ? 0.62 : 1.18,
      speed: calf ? 0.45 : 0.3,
      fun: 1.6,
      sound: 'trumpet',
      higher: calf ? 7 : 0,
      bounce: calf ? 1 : 0.5,
      pose: calf ? -0.85 : 0.85,
    });
    const links: Part[] = [];
    for (let i = 0; i < 4; i++)
      links.push(
        i === 0
          ? stage.part(kinds.trunkLink(i, calf), { parent: me.head }).at(0, -0.02, 0.4)
          : stage.part(kinds.trunkLink(i, calf), { parent: links[i - 1]! }).at(0, -0.24, 0),
      );
    let next = 0;
    me.act = (dt, time) => {
      const { level, on, age } = me.fun;
      for (let i = 0; i < 4; i++) {
        const rest = [-0.35, 0.12, 0.1, -0.35][i]! + wave(me.time * 1.3 - i * 0.7) * 0.09;
        const up = [-1.25, -0.55, -0.45, -0.2][i]! + wave(time * 17 - i) * 0.05;
        links[i]!.rx = rest + (up - rest) * level;
        links[i]!.rz = wave(me.time * 0.9 - i * 0.6) * 0.09;
      }
      me.head.rx -= level * 0.3;
      me.legs[0]!.rx += level * wave(age * 9) * 0.12;
      if (on && age > 0.12 && (next -= dt) < 0) {
        next = 0.07;
        zoo.splash(links[3]!, 0, -0.3, 0, calf ? 2 : 3, calf ? 2 : 3);
      }
    };
  }
}

function giraffe(zoo: Zoo): void {
  const { stage } = zoo.world;
  const design = kinds.giraffe();
  const me = new Creature(zoo, {
    kind: 'giraffe',
    home: 'giraffe',
    design,
    size: 1.12,
    speed: 0.35,
    fun: 2,
    sound: 'hum',
    pose: -0.15,
    bounce: 0.3,
  });
  const neck = stage.part(kinds.giraffeNeck(), { parent: me.head, shadow: true });
  const head = stage
    .part(kinds.giraffeHead(design.eyes), { parent: neck, shadow: true })
    .at(0, 1.2, 0.02);
  me.addLids(head, design.eyes);
  const tongue = stage
    .part(sculpt().box(0.05, 0.02, 0.2, 0x8a6fd0, 0, 0, 0.1), { parent: head })
    .at(0, -0.09, 0.32);
  me.act = (_dt, time) => {
    const { level } = me.fun;
    neck.rx = 0.12 + me.head.rx * 0.4 + wave(me.time * 0.9) * 0.05 + level * 2.2;
    head.rx = 0.1 - level * 1.7 + wave(time * 7) * 0.12 * level;
    head.rz = wave(time * 5) * 0.2 * level;
    me.head.rx = 0;
    // The whole neck turns with the head; keep it small.
    me.head.ry *= 0.5 * (1 - level);
    me.body.rx = level * 0.1;
    tongue.visible = level > 0.6;
    tongue.rx = 0.4 + wave(time * 16) * 0.35;
  };
}

function zebras(zoo: Zoo): void {
  for (const home of ['zebra1', 'zebra2'] as const) {
    const me = new Creature(zoo, {
      kind: 'zebra',
      home,
      design: kinds.zebra(),
      size: 1.02,
      speed: 0.5,
      fun: 1.3,
      sound: 'whinny',
      pose: 0.95,
      higher: home === 'zebra1' ? 0 : 3,
    });
    me.act = () => {
      // Bucks like a rocking horse.
      const { level, age } = me.fun;
      const rock = wave(age * 14) * level;
      me.body.rx = rock * 0.34;
      me.body.y += Math.abs(rock) * 0.12;
      me.legs[0]!.rx -= Math.max(0, -rock) * 0.8;
      me.legs[1]!.rx += Math.max(0, rock) * 0.9;
      me.head.rx -= rock * 0.35;
    };
  }
}

function ostrich(zoo: Zoo): void {
  const design = kinds.ostrich();
  const me = new Creature(zoo, {
    kind: 'ostrich',
    home: 'ostrich',
    design,
    size: 1.12,
    speed: 0.75,
    rest: 2.5,
    fun: 1.9,
    sound: 'plop',
    bounce: 0.4,
  });
  const neck = zoo.world.stage.part(kinds.ostrichNeck(design.eyes), {
    parent: me.head,
    shadow: true,
  });
  me.addLids(neck, { ...design.eyes, y: design.eyes.y + 0.74 });
  let digging = false;
  me.act = (_dt, time) => {
    const { level } = me.fun;
    neck.rx = (me.walking ? wave(me.time * 11) * 0.12 : wave(me.time * 1.1) * 0.08) + level * 2.62;
    me.head.ry *= 1 - level;
    me.body.rx = level * 0.22;
    // Head in the sand, and the feathers wiggle in the air.
    me.body.rz += wave(time * 15) * 0.13 * level;
    if (level > 0.85 !== digging) {
      digging = !digging;
      for (let i = 0; i < 3; i++) zoo.puff(neck, 0, 0.85, 0, 0.16, 0xf0d9a0);
    }
  };
}

function cats(zoo: Zoo): void {
  const { stage } = zoo.world;
  const lion = new Creature(zoo, {
    kind: 'lion',
    home: 'lion',
    design: kinds.cat('lion'),
    size: 1.22,
    speed: 0.35,
    fun: 1.3,
    sound: 'roar',
    bounce: 0.5,
    food: 0xf09a7a,
  });
  const mane = stage.part(kinds.mane(), { parent: lion.head });
  const jaw = stage
    .part(kinds.jaw(0xffe9bd, 0.085, 0.17), { parent: lion.head })
    .at(0, -0.085, 0.12);
  lion.act = (_dt, time) => {
    const { level } = lion.fun;
    mane.scale(1 + level * (0.3 + wave(time * 32) * 0.05));
    jaw.visible = level > 0.05;
    jaw.rx = level * 0.75;
    lion.head.rx -= level * 0.35;
    lion.head.rz = wave(time * 28) * 0.05 * level;
    lion.body.rx = -0.1 * level;
  };

  const lioness = new Creature(zoo, {
    kind: 'lioness',
    home: 'lioness',
    design: kinds.cat('lioness'),
    size: 1.12,
    speed: 0.4,
    fun: 2.1,
    sound: 'purr',
    bounce: 0.3,
    food: 0xf09a7a,
  });
  lioness.onTap = () => zoo.hearts(lioness.root, 0.9);
  lioness.act = (_dt, time) => {
    // On her back, for a tickle.
    const { level } = lioness.fun;
    const angle = level * Math.PI * 0.94 + wave(time * 9) * 0.1 * level;
    rollOver(lioness.body, 0.49, 0.24, angle);
    // Her face stays the right way up.
    lioness.head.rz = -angle;
    for (let i = 0; i < 2; i++) lioness.legs[i]!.rx += wave(time * 13 + i * 2) * 0.5 * level;
  };

  const tiger = new Creature(zoo, {
    kind: 'tiger',
    home: 'tiger',
    design: kinds.cat('tiger'),
    size: 1.2,
    speed: 0.45,
    fun: 1.5,
    sound: 'growl',
    bounce: 0.6,
    food: 0xf09a7a,
  });
  const chase = new Turns(14);
  tiger.onTap = () => {
    chase.add();
    chase.add();
  };
  tiger.act = (dt) => {
    // Chases its own tail.
    const { level, age } = tiger.fun;
    tiger.root.ry = tiger.heading + chase.update(dt);
    tiger.head.ry = tiger.head.ry * (1 - level) + level * 0.9;
    tiger.body.rz += level * 0.16;
    tiger.legs[0]!.rx += wave(age * 26) * 0.6 * level;
    tiger.legs[1]!.rx -= wave(age * 26) * 0.6 * level;
  };
}

function hippos(zoo: Zoo): void {
  const { stage } = zoo.world;
  for (const small of [false, true]) {
    const size = small ? 0.6 : 1.12;
    const me = new Creature(zoo, {
      kind: 'hippo',
      home: small ? 'hippo2' : 'hippo',
      design: kinds.hippo(),
      size,
      speed: 0.16,
      rest: 6,
      ground: -0.2 * size,
      fun: 1.7,
      sound: 'yawn',
      higher: small ? 8 : 0,
      bounce: 0.4,
    });
    const jaw = stage.part(kinds.hippoJaw(), { parent: me.head }).at(0, -0.06, 0.08);
    me.onTap = () => zoo.splash(me.root, 0, 0.4, 0.5, small ? 5 : 9);
    me.act = (_dt, time) => {
      const { level } = me.fun;
      // A lazy yawn of its own now and then.
      const own = clamp((wave(me.time * 0.33) - 0.93) * 14, 0, 0.7);
      const open = Math.max(level, own);
      jaw.rx = open * 0.62 + wave(time * 11) * 0.07 * level;
      me.head.rx = -open * 0.6;
      me.body.y += wave(me.time * 1.4) * 0.02;
      // It floats: no legs to see, and no dipping of the snout.
      me.head.ry *= 0.6;
    };
  }
}

function rhino(zoo: Zoo): void {
  const { stage } = zoo.world;
  const me = new Creature(zoo, {
    kind: 'rhino',
    home: 'rhino',
    design: kinds.rhino(),
    size: 1.12,
    speed: 0.3,
    fun: 1.4,
    sound: 'snort',
    pose: 0.6,
    bounce: 0.6,
  });
  const bird = stage.part(kinds.bird(0xffd23f), { parent: me.body });
  let next = 0;
  me.act = (dt, time) => {
    const { level, on, age } = me.fun;
    me.head.rx += level * (0.15 + wave(age * 15) * 0.25);
    me.legs[0]!.rx += wave(age * 15) * 0.4 * level;
    me.body.rx = level * wave(age * 15) * 0.05;
    if (on && (next -= dt) < 0) {
      next = 0.16;
      for (const side of [-1, 1]) zoo.puff(me.head, side * 0.12, -0.03, 0.62, 0.13);
    }
    // The bird on its back flies a round and comes back.
    const a = time * 7;
    bird.at(
      Math.sin(a) * 0.35 * level,
      1.1 + level * 0.65 + (level < 0.05 ? 0 : wave(time * 20) * 0.04),
      -0.1 + Math.cos(a) * 0.35 * level,
    );
    bird.ry = level > 0.05 ? a + Math.PI / 2 : wave(me.time * 0.7) * 0.9;
    bird.rz = wave(time * 40) * 0.35 * level;
  };
}

function bears(zoo: Zoo): void {
  const { stage } = zoo.world;
  const brown = new Creature(zoo, {
    kind: 'bear',
    home: 'bear',
    design: kinds.bear(kinds.COATS.brown),
    size: 1.2,
    speed: 0.35,
    fun: 1.9,
    sound: 'dance',
    pose: 0.15,
    bounce: 0.4,
    food: 0xffb52e,
  });
  brown.act = (_dt, time) => {
    // Stands up and dances.
    const { level } = brown.fun;
    if (level === 0) {
      brown.body.rx = brown.body.z = 0;
      return;
    }
    rearUp(brown.body, 0.38, -0.32, level * 1.3);
    brown.root.ry = brown.heading + wave(time * 8) * 0.35 * level;
    brown.body.rz = wave(time * 8) * 0.12 * level;
    brown.head.rx += level * 1.15;
    brown.head.rz = wave(time * 8 + 1) * 0.2 * level;
    brown.legs[0]!.rx += level * (-0.7 + wave(time * 16) * 0.5);
    brown.legs[1]!.rx += level * 1.3;
  };

  const polar = new Creature(zoo, {
    kind: 'polar bear',
    home: 'polar',
    design: kinds.bear(kinds.COATS.polar),
    size: 1.16,
    speed: 0.3,
    fun: 1.2,
    sound: 'brr',
    bounce: 0.5,
    food: 0x7fb2e5,
  });
  const roll = new Turns(8.5);
  polar.onTap = () => {
    roll.add();
    for (let i = 0; i < 4; i++) zoo.puff(polar.root, 0, 0.3, 0, 0.3);
  };
  polar.act = (dt, time) => {
    const angle = roll.update(dt);
    rollOver(polar.body, 0.55, 0.32, angle);
    if (angle === 0) polar.body.x = 0;
    for (let i = 0; i < 2; i++)
      polar.legs[i]!.rx += wave(time * 14 + i * 3) * 0.35 * polar.fun.level;
  };

  // The panda just sits and eats.
  const { head, eyes } = kinds.bearHead(kinds.COATS.panda);
  const panda = new Creature(zoo, {
    kind: 'panda',
    home: 'panda',
    design: {
      body: kinds.pandaBody(),
      head,
      eyes,
      neck: [0.86, 0.02],
      legs: [],
      height: 0.6,
      graze: 0,
    },
    size: 1.18,
    settled: true,
    fun: 1.3,
    sound: 'munch',
    bounce: 1.1,
  });
  const arms = [-1, 1].map((side) =>
    stage
      .part(kinds.bearArm(kinds.COATS.panda.limbs, side < 0), { parent: panda.body })
      .at(side * 0.31, 0.62, 0.06),
  );
  const tumble = new Turns(8);
  panda.onTap = () => tumble.add();
  panda.act = (dt, time) => {
    const angle = tumble.update(dt);
    // Head over heels around its own middle.
    panda.body.rx = angle;
    panda.body.y = 0.45 * (1 - Math.cos(angle)) + Math.abs(wave(angle / 2)) * 0.12;
    panda.body.z = -0.45 * wave(angle);
    const chew = clamp(wave(panda.time * 0.9) * 2 + 0.6, 0, 1);
    arms[0]!.turn(-1.35 - chew * 0.45, 0, 0.5);
    arms[1]!.turn(-0.95 + wave(panda.time * 2) * 0.08, 0, -0.3 - 0.9 * panda.fun.level);
    panda.head.rx = 0.06 + chew * wave(time * 11) * 0.05;
    panda.body.rz = wave(panda.time * 0.8) * 0.05;
  };
}

function gorilla(zoo: Zoo): void {
  const { stage } = zoo.world;
  const me = new Creature(zoo, {
    kind: 'gorilla',
    home: 'gorilla',
    design: kinds.gorilla(),
    size: 1.25,
    speed: 0.35,
    fun: 1.3,
    sound: 'drum',
    bounce: 0.5,
    food: 0xffd94a,
  });
  const arms = [-1, 1].map((side) =>
    stage.part(kinds.gorillaArm(), { parent: me.body, shadow: true }).at(side * 0.35, 0.76, 0.06),
  );
  me.act = () => {
    const { level, age } = me.fun;
    me.body.y += level * 0.04;
    me.body.rx = 0.12 * (1 - level);
    me.head.rx = me.head.rx - 0.1 - level * 0.12;
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1;
      // Drums on its chest, left and right in turn.
      const beat = wave(age * 33 + (i ? Math.PI : 0)) * 0.5;
      const walk = me.walking ? wave(me.time * 5 + i * Math.PI) * 0.4 : 0;
      arms[i]!.turn(
        walk * (1 - level) - 0.12 + level * (-1.25 + beat * 0.35),
        level * side * -0.75,
        side * (0.12 + level * (0.35 + beat * 0.35)),
      );
    }
  };
}

function kangaroo(zoo: Zoo): void {
  const { stage } = zoo.world;
  const me = new Creature(zoo, {
    kind: 'kangaroo',
    home: 'kangaroo',
    design: kinds.kangaroo(),
    size: 1.15,
    speed: 0.7,
    rest: 3,
    fun: 1.5,
    sound: 'boing',
    bounce: 1.9,
  });
  const joey = stage.part(kinds.joey(), { parent: me.body }).at(0, 0.55, 0.2);
  me.act = (dt, time) => {
    const { level, on } = me.fun;
    // It does not walk, it hops.
    if (me.walking) {
      const s = Math.abs(wave(me.time * 6.5));
      me.body.y = s * 0.2;
      me.body.rx = 0.12 + s * 0.1;
      me.legs[0]!.rx = 0.5 * s;
    } else me.body.rx = ease(me.body.rx, 0, 10, dt);
    if (on && me.hop.resting) leap(me.hop, 1.7);
    me.legs[0]!.rx += Math.min(0.9, me.hop.y * 1.2);
    // The little one looks out, and higher when there is something to see.
    const peek = clamp(wave(me.time * 0.7) * 3 + 1.6, 0, 1);
    joey.y = 0.5 + 0.09 * peek * (1 - level) + level * 0.2;
    joey.rz = wave(time * 14) * 0.3 * level;
  };
}

function camel(zoo: Zoo): void {
  const { stage } = zoo.world;
  const me = new Creature(zoo, {
    kind: 'camel',
    home: 'camel',
    design: kinds.camel(),
    size: 1.12,
    speed: 0.3,
    fun: 1.2,
    sound: 'raspberry',
    pose: 0.85,
    bounce: 0.6,
  });
  const humps = [0.2, -0.2].map((z) => stage.part(kinds.hump(), { parent: me.body }).at(0, 1.0, z));
  const lips = stage.part(kinds.jaw(0xf0c98f, 0.075, 0.13), { parent: me.head }).at(0, -0.045, 0.2);
  me.act = (_dt, time) => {
    const { level, age } = me.fun;
    for (let i = 0; i < 2; i++) {
      const shake = wave(age * 21 + i * 2.2) * level;
      humps[i]!.rx = shake * 0.4 + (me.walking ? wave(me.time * 6 + i) * 0.06 : 0);
      humps[i]!.sy = 1 + shake * 0.3;
    }
    // Always chewing; blows a raspberry.
    lips.x = wave(me.time * 4) * 0.022;
    lips.rx = 0.12 + level * (0.35 + wave(time * 55) * 0.25);
    me.head.rz = wave(time * 9) * 0.14 * level;
  };
}

function crocodile(zoo: Zoo): void {
  const { body, head, eyes } = kinds.crocodile();
  const me = new Creature(zoo, {
    kind: 'crocodile',
    home: 'crocodile',
    design: { body, head, eyes, neck: [0.15, 0.24], legs: [], height: 0.25, graze: 0 },
    size: 1.12,
    settled: true,
    ground: -0.05,
    fun: 0.62,
    sound: 'snap',
    bounce: 0.6,
    food: 0x7fb2e5,
  });
  me.onTap = () => zoo.splash(me.root, 0, 0.15, -0.6, 6, 2);
  me.act = () => {
    const { level, age } = me.fun;
    const lazy = clamp(wave(me.time * 0.5) * 3 - 0.6, 0, 1) * 0.42;
    // Three snaps, on the beat of the sound.
    const snap = Math.abs(wave(((age % 0.18) / 0.18) * Math.PI)) * 0.85;
    me.head.rx = -(lazy * (1 - level) + snap * level);
    me.head.ry = 0;
    me.body.ry = wave(me.time * 1.1) * 0.05 + wave(age * 24) * 0.1 * level;
  };
}

function monkeys(zoo: Zoo): void {
  const { world, plan, root } = zoo;
  const { stage } = world;
  const room = plan.rooms.monkeys;
  const top = 2.75;
  const wood = PALETTE.darkWood;
  const frame = sculpt();
  for (const side of [-1, 1]) {
    const x = side * (room.hw - 0.42);
    frame
      .bar([x, 0, -0.45], [x, top + 0.12, 0], 0.075, wood, 6)
      .bar([x, 0, 0.45], [x, top + 0.12, 0], 0.075, wood, 6)
      .ball(0.3, PALETTE.leaf, x, top + 0.18, 0, [1, 0.7, 1], 7)
      .ball(0.22, PALETTE.darkLeaf, x - side * 0.25, top + 0.12, 0.1, [1, 0.7, 1], 6);
  }
  frame.bar([-room.hw + 0.42, top, 0], [room.hw - 0.42, top, 0], 0.07, wood, 6);
  stage
    .part(frame, { parent: root, shadow: true })
    .at(room.x, 0, room.z - 0.1)
    .fix();
  for (let i = 0; i < 3; i++) {
    const size = [1.05, 0.8, 0.95][i]!;
    const length = [0.85, 0.7, 0.55][i]!;
    const pivot = stage
      .part(sculpt().tube(0.022, 0.022, length, 0xe6c88f, 0, -length / 2, 0, undefined, 4), {
        parent: root,
      })
      .at(room.x + (i - 1) * room.hw * 0.46, top, room.z - 0.1);
    const { body, head, eyes } = kinds.monkey();
    const me = stage
      .part(body, { parent: pivot, shadow: true })
      .at(0, -length + 0.04, 0)
      .scale(size);
    const face = stage.part(head, { parent: me }).at(0, -0.36, 0.05);
    const shut = stage.part(kinds.lids(eyes), { parent: face });
    zoo.residents.push({ kind: 'monkey', id: `monkey${i}`, root: me, radius: 0.3 });
    const flips = new Turns(9.5);
    let push = 0;
    let phase = i * 2.1;
    const tap = () => {
      flips.add();
      push = 1;
      playZoo('chatter', `monkey${i}`, [0, 5, 2][i]!);
    };
    zoo.tappable('monkey', face, -0.1, 0.42, tap);
    zoo.feasts.push((delay) => void (push = 1 + delay * 0.2));
    zoo.updates.push((dt, time) => {
      push = Math.max(0, push - dt * 0.35);
      phase += dt * 2.3;
      const wide = 0.24 + Math.min(1, push) * 0.38;
      pivot.rx = wave(phase) * wide;
      pivot.ry = zoo.front * 0.6;
      me.rx = flips.update(dt) - Math.cos(phase) * wide * 0.5;
      face.ry = wave(phase * 0.4) * 0.3;
      face.rz = wave(time * 3 + i) * 0.1;
      shut.visible = (time + i * 1.3) % 3.4 < 0.13;
    });
  }
}

export function createBigAnimals(zoo: Zoo): void {
  elephants(zoo);
  giraffe(zoo);
  zebras(zoo);
  ostrich(zoo);
  cats(zoo);
  hippos(zoo);
  rhino(zoo);
  bears(zoo);
  gorilla(zoo);
  kangaroo(zoo);
  camel(zoo);
  crocodile(zoo);
  monkeys(zoo);
}
