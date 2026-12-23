import { clamp, Hop, smoothstep } from './common.ts';
import { sculpt } from './sculpt.ts';
import { Creature, Fun, leap, rearUp, rollOver, Turns, type Zoo } from './zooCreature.ts';
import { playZoo } from './zooSounds.ts';
import * as kinds from './zooWestKinds.ts';

/** The animals on the far side of the railway, and what each of them does when it is tapped. */
const wave = Math.sin;
const WHITE = 0xffffff;

function shaggy(zoo: Zoo): void {
  for (const calf of [false, true]) {
    const me = new Creature(zoo, {
      kind: 'highland cattle',
      home: calf ? 'highlandCalf' : 'highland',
      design: kinds.highland(calf),
      size: calf ? 0.72 : 1.2,
      speed: calf ? 0.4 : 0.26,
      fun: 1.6,
      sound: 'moo',
      higher: calf ? 7 : 0,
      pose: calf ? -0.4 : 0.45,
      bounce: 0.5,
    });
    // Shakes all of its hair.
    me.act = (_dt, time) => {
      const { level } = me.fun;
      me.head.rz = wave(time * 17) * 0.42 * level;
      me.head.rx -= level * 0.25;
      me.body.rz += wave(time * 17 - 1) * 0.1 * level;
    };
  }

  const ox = new Creature(zoo, {
    kind: 'musk ox',
    home: 'muskOx',
    design: kinds.muskOx(),
    size: 1.15,
    speed: 0.24,
    fun: 1.7,
    sound: 'snort',
    higher: -3,
    pose: 0.6,
    bounce: 0.3,
  });
  // Paws the ground and butts at the air, three times.
  let puffs = 0;
  ox.onTap = () => (puffs = 3);
  ox.act = () => {
    const { level, age } = ox.fun;
    const push = Math.max(0, wave(age * 11)) * level;
    ox.body.z = push * 0.22 - level * 0.08;
    ox.head.rx += level * 0.35 - push * 0.6;
    ox.legs[0]!.rx += wave(age * 22) * 0.4 * level;
    if (puffs > 0 && age > (3 - puffs) * 0.4) {
      puffs--;
      zoo.puff(ox.root, 0.12, 0.7, 1.25, 0.2);
      zoo.puff(ox.root, 0.2, 0.06, 0.45, 0.2, 0xe6d3ae);
    }
  };
}

function deer(zoo: Zoo): void {
  const moose = new Creature(zoo, {
    kind: 'moose',
    home: 'moose',
    design: kinds.moose(),
    size: 1.12,
    speed: 0.34,
    fun: 1.9,
    sound: 'bellow',
    pose: 0.55,
    bounce: 0.5,
  });
  // Throws up its antlers and prances from its front legs to its hind legs.
  moose.act = (_dt, time) => {
    const { level } = moose.fun;
    if (level === 0) {
      moose.body.rx = moose.body.z = 0;
      return;
    }
    const s = wave(time * 9);
    rearUp(moose.body, 0.76, s > 0 ? -0.42 : 0.3, s * 0.26 * level);
    moose.head.rx -= level * (0.3 + s * 0.2);
    moose.head.rz = wave(time * 4.5) * 0.25 * level;
    moose.legs[0]!.rx -= Math.max(0, s) * 0.9 * level;
    moose.legs[1]!.rx += Math.max(0, -s) * 0.9 * level;
  };

  const deer = new Creature(zoo, {
    kind: 'reindeer',
    home: 'reindeer',
    design: kinds.reindeer(),
    size: 1.12,
    speed: 0.45,
    fun: 2.2,
    sound: 'jingle',
    pose: 0.7,
    bounce: 0.4,
  });
  // Takes off and gallops through the air for a moment, as they do at this time of the year.
  let trail = 0;
  deer.act = (dt, time) => {
    const { level } = deer.fun;
    const high = smoothstep(level);
    deer.body.y += high * (0.85 + wave(time * 5) * 0.1);
    deer.body.rx = -wave(time * 5 + 1.2) * 0.16 * high;
    for (let i = 0; i < 2; i++) deer.legs[i]!.rx += wave(time * 15 + i * 2.4) * 0.75 * level;
    if (level > 0.5 && (trail -= dt) < 0) {
      trail = 0.12;
      zoo.puff(deer.root, wave(time * 31) * 0.3, 0.8, -0.7, 0.13, 0xfff0a8);
    }
  };
}

function forest(zoo: Zoo): void {
  const { world, plan, root } = zoo;
  const { stage } = world;
  const room = plan.rooms.sloth;
  const n = plan.near;
  // A bare tree with one long branch, for all to see.
  const x = room.x + n * room.hw * 0.62;
  const z = room.z - room.hd * 0.3;
  const HIGH = 1.75;
  const wood = 0x96683f;
  stage
    .part(
      sculpt()
        .bar([0, 0, 0], [0.03 * n, 2.1, 0], 0.13, wood, 7)
        .bar([0, HIGH, 0], [-2.35 * n, HIGH + 0.08, 0.05], 0.07, wood, 6)
        .bar([-1.9 * n, HIGH + 0.06, 0.04], [-2.3 * n, HIGH + 0.45, 0], 0.045, wood, 5)
        .bar([0.03 * n, 1.5, 0], [0.45 * n, 2.0, 0.05], 0.06, wood, 5)
        .ball(0.52, 0x57b651, 0.05 * n, 2.45, 0, [1.25, 0.75, 1], 8)
        .ball(0.36, 0x74cb62, 0.45 * n, 2.25, 0.12, [1, 0.8, 1], 7)
        .ball(0.26, 0x74cb62, -2.35 * n, HIGH + 0.55, 0, [1.1, 0.8, 1], 6)
        .dot(0.13, 0x57b651, -0.75 * n, HIGH + 0.16, 0, [1.5, 0.5, 1]),
      { parent: root, shadow: true },
    )
    .at(x, 0, z)
    .fix();

  // The sloth hangs underneath. Whatever it does, it does slowly.
  const { body, head, eyes } = kinds.sloth();
  const swing = stage.part(null, { parent: root }).at(x - n * 1.2, HIGH + 0.02, z + 0.05);
  const me = stage.part(null, { parent: swing }).at(0, -0.56, 0.02).scale(1.12);
  me.ry = zoo.front;
  stage.part(body, { parent: me, shadow: true });
  const face = stage.part(head, { parent: me }).at(-0.4, 0.05, 0.14);
  const lids = stage.part(
    sculpt()
      .dot(eyes.r * 1.5, eyes.lid, -eyes.x, eyes.y, eyes.z, [0.85, 1.1, 0.85])
      .dot(eyes.r * 1.5, eyes.lid, eyes.x, eyes.y, eyes.z, [0.85, 1.1, 0.85]),
    { parent: face },
  );
  const limbs = ([-0.24, -0.13, 0.22, 0.32] as const).map((lx, i) =>
    stage.part(kinds.sloth().limb, { parent: me }).at(lx, 0.06, i % 2 ? -0.05 : 0.09),
  );
  zoo.residents.push({ kind: 'sloth', id: 'sloth', root: swing, radius: 0.4 });
  const fun = new Fun(4.2, 2.6);
  zoo.tappable('sloth', swing, -0.56, 0.6, () => {
    fun.start();
    playZoo('slow', 'sloth');
    zoo.hearts(me, 0.5);
  });
  let push = 0;
  zoo.updates.push((dt, time) => {
    fun.update(dt);
    const { level, on } = fun;
    push = clamp(push + (on ? dt * 5 : -dt * 0.7), 0, 1);
    swing.rz = wave(time * 0.7) * 0.05 + wave(time * 2.4) * 0.2 * push;
    face.rz = -0.35 + wave(time * 0.5) * 0.12 + level * 0.3;
    face.ry = wave(time * 0.33) * 0.25 * (1 - level);
    lids.visible = level < 0.4 && wave(time * 0.5) > -0.2;
    limbs[0]!.turn(level * 1.5, 0, 0.1 + level * (0.75 + wave(time * 2.6) * 0.4));
    limbs[1]!.turn(0, 0, 0.08);
    limbs[2]!.turn(0, 0, -0.05);
    limbs[3]!.turn(0, 0, -0.12);
  });

  // A toucan on top of the branch.
  const bird = stage.part(null, { parent: root }).at(x - n * 1.98, HIGH + 0.12, z + 0.05);
  bird.ry = zoo.front + 0.5 * n;
  const shape = stage.part(kinds.toucan(), { parent: bird, shadow: true }).scale(1.1);
  const wings = [-1, 1].map((side) =>
    stage.part(kinds.toucanWing(), { parent: shape }).at(side * 0.15, 0.27, -0.03),
  );
  zoo.residents.push({ kind: 'toucan', id: 'toucan', root: bird, radius: 0.2 });
  const hop = new Hop(2.6);
  const flap = new Fun(1.1);
  zoo.tappable('toucan', bird, 0.3, 0.36, () => {
    leap(hop, 1.2);
    flap.start();
    playZoo('squawk', 'toucan', -7);
  });
  zoo.updates.push((dt, time) => {
    hop.update(dt);
    flap.update(dt);
    shape.y = hop.y;
    shape.rx = Math.max(0, wave(time * 1.1) - 0.8) * 1.6 + wave(time * 13) * 0.16 * flap.level;
    shape.ry = wave(time * 0.6) * 0.3;
    wings.forEach((w, i) => {
      w.rz = (i ? 1 : -1) * (0.08 + flap.level * (1.1 + wave(time * 24) * 0.7));
    });
  });

  const tapir = new Creature(zoo, {
    kind: 'tapir',
    home: 'tapir',
    design: kinds.tapir(),
    size: 1.02,
    speed: 0.3,
    fun: 1.5,
    sound: 'peep',
    higher: -5,
    pose: 0.5,
  });
  // Chases its own tail, all the way around.
  const spin = new Turns(9);
  tapir.onTap = () => spin.add();
  tapir.act = (dt) => {
    tapir.body.ry = spin.update(dt);
    tapir.head.ry += spin.on ? 0.5 : 0;
    if (spin.on)
      for (let i = 0; i < 2; i++) tapir.legs[i]!.rx = wave(spin.angle * 4) * (i ? -0.5 : 0.5);
  };
}

function climbers(zoo: Zoo): void {
  const { world, plan, root } = zoo;
  const { stage } = world;
  const panda = new Creature(zoo, {
    kind: 'red panda',
    home: 'redPanda',
    design: kinds.redPanda(),
    size: 1.35,
    speed: 0.4,
    fun: 1.8,
    sound: 'squeak',
    bounce: 0.5,
  });
  const brush = stage
    .part(kinds.ringed(0xd2602a, 0xf3b27a, 0.1, 0.58, 0x4a2a22), {
      parent: panda.body,
      shadow: true,
    })
    .at(0, 0.42, -0.28);
  // Makes itself tall, with both hands up. Very frightening.
  panda.act = (_dt, time) => {
    const { level } = panda.fun;
    brush.rx = 0.25 + wave(time * 1.5) * 0.1 - level * 0.9;
    brush.ry = wave(time * 1.9) * 0.35;
    if (level === 0) {
      panda.body.rx = panda.body.z = 0;
      return;
    }
    rearUp(panda.body, 0.26, -0.24, level * 1.25);
    panda.head.rx += level * 1.2;
    panda.legs[0]!.rx -= level * (1.9 + wave(time * 14) * 0.25);
    panda.legs[1]!.rx += level * 1.25;
    panda.body.rz = wave(time * 7) * 0.12 * level;
  };

  for (const i of [0, 1] as const) {
    const lemur = new Creature(zoo, {
      kind: 'lemur',
      home: i ? 'lemur2' : 'lemur1',
      design: kinds.lemur(),
      size: i ? 1.08 : 1.25,
      speed: 0.55,
      rest: 3,
      fun: 1.3,
      sound: 'chatter',
      higher: i ? 1 : -3,
      bounce: 1.5,
      food: 0xffb52e,
    });
    const tail = stage
      .part(kinds.ringed(WHITE, 0x3b3644, 0.055, 0.72), { parent: lemur.body })
      .at(0, 0.46, -0.24);
    const flip = new Turns(9);
    lemur.onTap = () => flip.add();
    lemur.act = (dt, time) => {
      tail.rx = 1.25 + wave(time * 1.7 + i) * 0.14;
      tail.rz = wave(time * 1.3 + i * 2) * 0.35;
      // A cartwheel in the air.
      rollOver(lemur.body, 0.45, 0.45, flip.update(dt));
      if (!flip.on) lemur.body.x = 0;
    };
  }

  // The koala sleeps up a gum tree, and climbs higher when somebody knocks.
  const room = plan.rooms.koala;
  const x = room.x;
  const z = room.z - room.hd * 0.12;
  stage
    .part(
      sculpt()
        .bar([0, 0, 0], [0.04, 2.3, 0], 0.1, 0xd9cdbd, 7)
        .bar([0.03, 1.7, 0], [0.5, 2.15, 0.05], 0.05, 0xd9cdbd, 5)
        .bar([0.03, 1.9, 0], [-0.42, 2.35, 0], 0.045, 0xd9cdbd, 5)
        .ring(0.1, 0.014, 0xb59f88, 0.01, 0.5, 0, [Math.PI / 2, 0, 0], 8)
        .ball(0.4, 0x7fb98a, 0.05, 2.55, 0, [1.2, 0.7, 1], 8)
        .ball(0.28, 0x95cb9b, 0.56, 2.28, 0.05, [1.1, 0.7, 1], 7)
        .ball(0.26, 0x95cb9b, -0.48, 2.45, 0, [1.1, 0.7, 1], 7),
      { parent: root, shadow: true },
    )
    .at(x, 0, z)
    .fix();
  const { body, head, eyes } = kinds.koala();
  const me = stage.part(null, { parent: root }).at(x, 0, z).scale(1.12);
  me.ry = zoo.front;
  const lump = stage.part(body, { parent: me, shadow: true }).at(0, 0, 0.24);
  const face = stage.part(head, { parent: lump }).at(0, 0.6, 0.02);
  const lids = stage.part(
    sculpt()
      .dot(eyes.r * 1.5, eyes.lid, -eyes.x, eyes.y, eyes.z, [0.85, 1.1, 0.85])
      .dot(eyes.r * 1.5, eyes.lid, eyes.x, eyes.y, eyes.z, [0.85, 1.1, 0.85]),
    { parent: face },
  );
  const arms = [-1, 1].map((side) =>
    stage.part(kinds.arm(0xa3aebb, 0.26, 0.07, 0x8794a3), { parent: lump }).at(side * 0.2, 0.42, 0),
  );
  zoo.residents.push({ kind: 'koala', id: 'koala', root: me, radius: 0.35 });
  const awake = new Fun(2.6, 3.5);
  zoo.tappable('koala', me, 0.45, 0.5, () => {
    awake.start();
    playZoo('purr', 'koala', -4);
  });
  let height = 0.45;
  zoo.updates.push((dt, time) => {
    awake.update(dt);
    const goal = awake.on ? 1.2 : 0.45;
    const step = clamp(goal - height, -dt * 0.35, dt * 0.9);
    height += step;
    me.y = height;
    const climb = Math.abs(step) > 1e-6 ? wave(time * 11) : 0;
    arms[0]!.turn(1.9 + climb * 0.5, 0, 0.5);
    arms[1]!.turn(1.9 - climb * 0.5, 0, -0.5);
    lump.rz = climb * 0.12;
    face.rx = (1 - awake.level) * (0.22 + wave(time * 1.2) * 0.05);
    face.rz = (1 - awake.level) * 0.18 + wave(time * 9) * 0.1 * awake.level;
    lids.visible = awake.level < 0.35 || time % 3.1 < 0.12;
  });
}

function bathers(zoo: Zoo): void {
  const { stage } = zoo.world;
  const { root } = zoo;
  // One capybara takes a hot bath with an orange on its head, which nothing can knock off.
  const bath = new Creature(zoo, {
    kind: 'capybara',
    home: 'capybaraBath',
    design: kinds.capybara(),
    size: 1.2,
    ground: -0.36,
    speed: 0.1,
    rest: 8,
    fun: 1.9,
    sound: 'bubble',
    bounce: 0.2,
    food: 0xff9a26,
  });
  const fruit = stage.part(kinds.orange(), { parent: bath.head }).at(0, 0.33, 0.02);
  let steam = 0;
  bath.onTap = () => zoo.splash(bath.root, 0, 0.45, 0.5, 9);
  bath.act = (dt, time) => {
    const { level, age } = bath.fun;
    // Under it goes, and up it comes again.
    const dive = level * Math.max(0, wave(clamp(age / 1.3, 0, 1) * Math.PI));
    bath.body.y += wave(bath.time * 1.3) * 0.02 - dive * 0.42;
    bath.head.rx = 0;
    fruit.y = 0.33 + dive * 0.3;
    fruit.ry = time * 3 * level;
    if ((steam -= dt) < 0) {
      steam = level > 0.2 ? 0.16 : 1.1;
      zoo.puff(bath.root, wave(time * 9) * 0.7, 0.45, wave(time * 7) * 0.7, 0.16);
    }
  };
  const land = new Creature(zoo, {
    kind: 'capybara',
    home: 'capybara',
    design: kinds.capybara(),
    size: 1.12,
    speed: 0.2,
    rest: 6,
    fun: 1.6,
    sound: 'hum',
    higher: 5,
    bounce: 0.3,
    pose: 0.4,
  });
  const lemon = stage.part(kinds.orange(0.1), { parent: land.head }).at(0, 0.32, -0.02);
  const juggle = new Hop(3.4);
  land.onTap = () => leap(juggle);
  land.act = (dt, time) => {
    // Tosses its orange up and catches it, without moving a muscle.
    juggle.update(dt);
    lemon.y = 0.32 + juggle.y * 0.9;
    lemon.rx = juggle.y * 5;
    land.head.ry *= 0.4;
    land.head.rx *= 0.3;
    land.body.rz += wave(time * 9) * 0.05 * land.fun.level;
  };
  const baby = new Creature(zoo, {
    kind: 'capybara',
    home: 'capybaraBaby',
    design: kinds.capybara(true),
    size: 0.62,
    speed: 0.3,
    fun: 1.2,
    sound: 'peep',
    higher: 4,
    bounce: 1.1,
  });
  baby.act = (_dt, time) => {
    baby.body.rz += wave(time * 20) * 0.14 * baby.fun.level;
  };

  // The otter floats on its back.
  const home = zoo.plan.homes.otter;
  const { body, head, eyes } = kinds.otter();
  const float = stage.part(null, { parent: root }).at(home.x, 0.08, home.z).scale(1.15);
  const roll = stage.part(null, { parent: float });
  stage.part(body, { parent: roll, shadow: true });
  const face = stage.part(head, { parent: roll }).at(0, 0.16, -0.42);
  face.rx = -0.35;
  const lids = stage.part(
    sculpt()
      .dot(eyes.r * 1.5, eyes.lid, -eyes.x, eyes.y, eyes.z, [0.85, 1.1, 0.85])
      .dot(eyes.r * 1.5, eyes.lid, eyes.x, eyes.y, eyes.z, [0.85, 1.1, 0.85]),
    { parent: face },
  );
  const clam = stage.part(kinds.shell(), { parent: roll }).at(0, 0.24, 0.0);
  const paws = [-1, 1].map((side) =>
    stage.part(kinds.arm(0x7d5238, 0.2, 0.045), { parent: roll }).at(side * 0.17, 0.12, -0.14),
  );
  zoo.residents.push({ kind: 'otter', id: 'otter', root: float, radius: 0.45, home: 'otter' });
  const turns = new Turns(9);
  const clap = new Fun(1.6);
  zoo.tappable('otter', float, 0.2, 0.55, () => {
    turns.add();
    clap.start();
    zoo.splash(float, 0, 0.1, 0, 8);
    playZoo('squeak', 'otter', 3);
  });
  let drift = 0;
  zoo.updates.push((dt, time) => {
    clap.update(dt);
    drift += dt * 0.25;
    float.x = home.x + Math.cos(drift) * home.rx * 0.95;
    float.z = home.z + wave(drift) * home.rz * 0.95;
    float.y = 0.08 + wave(time * 1.7) * 0.025;
    float.ry = zoo.front + wave(drift * 0.7) * 0.6;
    roll.rz = turns.update(dt);
    roll.ry = turns.angle;
    lids.visible = time % 3.7 < 0.13;
    const beat = wave(time * 3) * 0.12 + wave(time * 20) * 0.45 * clap.level;
    paws[0]!.turn(-1.1, 0, 1.25 + beat);
    paws[1]!.turn(-1.1, 0, -1.25 - beat);
    clam.y = 0.24 + Math.abs(wave(time * 10)) * 0.16 * clap.level;
  });

  const walrus = new Creature(zoo, {
    kind: 'walrus',
    home: 'walrus',
    design: kinds.walrus(),
    size: 1.15,
    speed: 0.14,
    rest: 6,
    fun: 1.7,
    sound: 'blub',
    bounce: 0.35,
    food: 0x7fb2e5,
  });
  const flippers = [-1, 1].map((side) =>
    stage.part(kinds.walrusFlipper(), { parent: walrus.body }).at(side * 0.42, 0.46, 0.2),
  );
  walrus.act = (_dt, time) => {
    const { level } = walrus.fun;
    if (walrus.walking) walrus.body.y += Math.abs(wave(walrus.time * 5)) * 0.05;
    // Slaps its own belly, which wobbles.
    const slap = Math.abs(wave(time * 11));
    flippers.forEach((f, i) => {
      const side = i ? 1 : -1;
      f.turn(-level * 1.1, 0, side * (0.45 - level * (0.1 + slap * 0.75)));
    });
    walrus.body.sx = 1 + wave(time * 22) * 0.05 * level;
    walrus.head.rx -= level * 0.35;
  };

  const beaver = new Creature(zoo, {
    kind: 'beaver',
    home: 'beaver',
    design: kinds.beaver(),
    size: 1.15,
    ground: -0.12,
    speed: 0.35,
    rest: 2.5,
    fun: 1.3,
    sound: 'slap',
    pose: 2.2,
    bounce: 0.4,
    food: 0xc99a63,
  });
  const tail = stage.part(kinds.paddle(), { parent: beaver.body }).at(0, 0.2, -0.24);
  let beats = 0;
  beaver.onTap = () => (beats = 3);
  beaver.act = (_dt, time) => {
    const { level, age } = beaver.fun;
    tail.rx = 0.1 + wave(time * 2.2) * 0.08 + level * Math.abs(wave(age * 12)) * 1.1;
    beaver.body.rz += wave(age * 12) * 0.07 * level;
    if (beats > 0 && age > (4 - beats) * 0.25) {
      beats--;
      zoo.splash(beaver.root, 0, 0.2, -0.6, 6, 3);
    }
  };
  const { x, z } = zoo.plan.rooms.beaver;
  stage
    .part(kinds.lodge(), { parent: root, shadow: true })
    .at(x - zoo.plan.near * 1.15, 0, z - 0.95)
    .fix();
}

function diggers(zoo: Zoo): void {
  const { stage } = zoo.world;
  const { root, plan } = zoo;
  const near = plan.near;

  const anteater = new Creature(zoo, {
    kind: 'anteater',
    home: 'anteater',
    design: kinds.anteater(),
    size: 1.08,
    speed: 0.3,
    fun: 1.9,
    sound: 'slurp',
    pose: 0.55,
    bounce: 0.3,
    food: 0x3a2b24,
  });
  const plume = stage
    .part(kinds.plume(), { parent: anteater.body, shadow: true })
    .at(0, 0.62, -0.42);
  const tongue = stage
    .part(
      sculpt().bar([0, 0, 0], [0, 0, 0.8], 0.022, 0xff7f9a, 5).dot(0.035, 0xff7f9a, 0, 0, 0.8),
      { parent: anteater.head },
    )
    .at(0, -0.12, 0.66);
  // Its tongue is as long as the rest of it.
  anteater.act = (_dt, time) => {
    const { level, age } = anteater.fun;
    const lick = clamp(level * (0.55 + wave(age * 11 - 1) * 0.55), 0, 1);
    tongue.visible = lick > 0.02;
    tongue.sz = Math.max(0.02, lick);
    tongue.rx = 0.15 + wave(age * 23) * 0.12;
    anteater.head.rx -= level * 0.25;
    plume.rx = 0.12 + wave(time * 1.4) * 0.07 + level * (0.5 + wave(time * 14) * 0.12);
    plume.ry = wave(time * 1.1) * 0.2;
  };

  const boar = new Creature(zoo, {
    kind: 'wild boar',
    home: 'boar',
    design: kinds.boar(),
    size: 1.12,
    speed: 0.35,
    fun: 1.4,
    sound: 'oink',
    pose: 0.5,
    bounce: 0.3,
  });
  const wallow = new Turns(8.5);
  boar.onTap = () => {
    wallow.add();
    for (let i = 0; i < 4; i++) zoo.puff(boar.root, i * 0.2 - 0.3, 0.1, 0.1, 0.24, 0xa97f58);
  };
  boar.act = (dt, time) => {
    const angle = wallow.update(dt);
    rollOver(boar.body, 0.5, 0.3, angle);
    if (angle === 0) boar.body.x = 0;
    else for (let i = 0; i < 2; i++) boar.legs[i]!.rx = wave(time * 18 + i * 3) * 0.5;
  };
  for (const i of [0, 1] as const) {
    const piglet = new Creature(zoo, {
      kind: 'wild boar',
      home: i ? 'piglet2' : 'piglet1',
      design: kinds.boar(true),
      size: 0.52,
      speed: 0.5,
      rest: 2,
      fun: 1,
      sound: 'oink',
      higher: i ? 12 : 9,
      bounce: 1.4,
    });
    piglet.act = (_dt, time) => {
      piglet.body.ry = wave(time * 18) * 0.4 * piglet.fun.level;
    };
  }

  const porcupine = new Creature(zoo, {
    kind: 'porcupine',
    home: 'porcupine',
    design: kinds.porcupine(),
    size: 1.25,
    speed: 0.3,
    fun: 1.6,
    sound: 'rattle',
    pose: 0.5,
    bounce: 0.6,
  });
  const quills = stage
    .part(kinds.quills(), { parent: porcupine.body, shadow: true })
    .at(0, 0.32, -0.06);
  porcupine.act = (_dt, time) => {
    const { level } = porcupine.fun;
    quills.scale(0.86 + level * 0.36 + wave(time * 40) * 0.035 * level);
    quills.rz = wave(time * 33) * 0.06 * level;
  };

  const armadillo = new Creature(zoo, {
    kind: 'armadillo',
    home: 'armadillo',
    design: kinds.armadillo(),
    size: 1.4,
    speed: 0.4,
    fun: 1.7,
    sound: 'tumble',
    pose: 0.9,
    bounce: 1,
  });
  const coat = stage
    .part(kinds.armor(false), { parent: armadillo.body, shadow: true })
    .at(0, 0.26, -0.02);
  const ball = stage.part(kinds.armor(true), { parent: armadillo.root }).at(0, 0.25, 0);
  ball.visible = false;
  let spun = 0;
  // Rolls itself up, and rolls to and fro.
  armadillo.act = (dt) => {
    const { on, level, age } = armadillo.fun;
    ball.visible = on;
    armadillo.body.scale(on ? 0.01 : 1 - level * 0.6);
    coat.visible = !on;
    spun = on ? spun + dt * wave(age * 3.7) * 14 : 0;
    ball.rx = spun;
    ball.z = clamp((1 - Math.cos(age * 3.7)) * 0.16, 0, 0.32) * level;
  };

  for (const i of [0, 1] as const) {
    const fox = new Creature(zoo, {
      kind: 'fennec fox',
      home: i ? 'fennec2' : 'fennec1',
      design: kinds.fennec(),
      size: i ? 1.15 : 1.35,
      speed: 0.55,
      rest: 3,
      fun: 1.4,
      sound: 'yip',
      higher: i ? 3 : 0,
      pose: i ? -0.6 : 0.6,
      bounce: 0.9,
      food: 0xffb52e,
    });
    let sand = 0;
    // Digs like mad.
    fox.act = (dt, time) => {
      const { level } = fox.fun;
      fox.body.rx = level * 0.28;
      fox.body.y += level * 0.04;
      fox.legs[0]!.rx += wave(time * 30) * 0.8 * level;
      if (level > 0.4 && (sand -= dt) < 0) {
        sand = 0.13;
        zoo.puff(fox.root, wave(time * 50) * 0.12, 0.12, -0.3, 0.16, 0xf3d79c);
      }
    };
  }

  const raccoon = new Creature(zoo, {
    kind: 'raccoon',
    home: 'raccoon',
    design: kinds.raccoon(),
    size: 1.4,
    speed: 0.4,
    fun: 1.6,
    sound: 'clang',
    bounce: 0.6,
    food: 0xf0a35a,
  });
  const rings = stage
    .part(kinds.ringed(0x8d919d, 0x35313f, 0.085, 0.46), { parent: raccoon.body, shadow: true })
    .at(0, 0.42, -0.26);
  const { x, z } = plan.rooms.raccoon;
  const can = stage
    .part(null, { parent: root })
    .at(x - near * 0.62, 0, z - 0.75)
    .scale(1.15);
  stage.part(kinds.trashCan(), { parent: can, shadow: true });
  const lid = stage.part(kinds.trashLid(), { parent: can, shadow: true }).at(0, 0.52, 0);
  const pop = new Hop(3.6);
  raccoon.onTap = () => leap(pop);
  // The lid flies off its dustbin while it looks as if it knows nothing about that.
  raccoon.act = (dt, time) => {
    pop.update(dt);
    const { level } = raccoon.fun;
    lid.y = 0.52 + pop.y;
    lid.rx = pop.y * 3;
    lid.rz = 0.12 * wave(time * 25) * level;
    can.rz = wave(time * 20) * 0.08 * level;
    rings.rx = 0.35 + wave(time * 1.6) * 0.12;
    rings.ry = wave(time * 2.1) * 0.4 + wave(time * 16) * 0.3 * level;
    raccoon.head.ry = raccoon.head.ry * (1 - level) + wave(time * 5) * 0.55 * level;
  };
}

function woolly(zoo: Zoo): void {
  for (const i of [0, 1] as const) {
    const me = new Creature(zoo, {
      kind: 'alpaca',
      home: i ? 'alpaca2' : 'alpaca1',
      design: i ? kinds.alpaca(0xb9814f, 0x94602f) : kinds.alpaca(0xfffaf0, 0xf2dcc0),
      size: i ? 0.86 : 1,
      speed: 0.34,
      fun: 1.5,
      sound: 'raspberry',
      higher: i ? 7 : 3,
      pose: i ? -0.5 : 0.5,
      bounce: 0.8,
    });
    // Takes aim, and spits.
    let loaded = false;
    me.onTap = () => (loaded = true);
    me.act = (_dt, time) => {
      const { level, age } = me.fun;
      const aim = clamp(age / 0.35, 0, 1);
      me.head.rx += level * (aim < 1 ? -0.55 * aim : 0.25);
      me.head.rz = wave(time * 13) * 0.12 * level;
      if (loaded && age > 0.35) {
        loaded = false;
        for (let k = 0; k < 3; k++)
          zoo.puff(me.root, (k - 1) * 0.07, 1.25 - k * 0.08, 0.8 + k * 0.14, 0.13, 0xd8f0ff);
      }
    };
  }
}

/** Small, shy and fond of oranges. */
function stranger(zoo: Zoo): void {
  const { stage } = zoo.world;
  const { root, plan } = zoo;
  const room = plan.rooms.bigEars;
  stage
    .part(kinds.crate(), { parent: root, shadow: true })
    .at(room.x - plan.near * 0.68, 0, room.z + 0.5)
    .turn(0, zoo.front - 0.55, 0)
    .fix();
  const me = new Creature(zoo, {
    kind: 'big-ears',
    home: 'bigEars',
    design: kinds.bigEars(),
    size: 1.3,
    settled: true,
    fun: 2.1,
    sound: 'giggle',
    bounce: 0.9,
    food: 0xff9a26,
  });
  const ears = [-1, 1].map((side) =>
    stage.part(kinds.plate(), { parent: me.head, shadow: true }).at(side * 0.47, 0.13, -0.02),
  );
  const arms = [-1, 1].map((side) =>
    stage
      .part(kinds.arm(0x8a5533, 0.2, 0.06, 0xf4c596), { parent: me.body })
      .at(side * 0.23, 0.46, 0.03),
  );
  const fruit = [0, 1, 2].map(() => stage.part(kinds.orange(0.1), { parent: me.root }));
  me.act = (_dt, time) => {
    const { level } = me.fun;
    ears.forEach((ear, i) => {
      const side = i ? 1 : -1;
      ear.turn(0, -side * (0.25 + wave(time * 21) * 0.6 * level), side * wave(time * 1.3) * 0.07);
    });
    // Holds one orange in both hands. After a tap it juggles with three.
    arms[0]!.turn(-1.25 - wave(time * 9) * 0.45 * level, 0, 0.5 - level * 0.35);
    arms[1]!.turn(-1.25 + wave(time * 9) * 0.45 * level, 0, -0.5 + level * 0.35);
    fruit.forEach((f, i) => {
      const a = time * 6 + (i * Math.PI * 2) / 3;
      f.visible = i === 0 || level > 0.02;
      f.x = Math.cos(a) * 0.3 * level;
      f.y = 0.43 + level * (0.75 + wave(a) * 0.42);
      f.z = 0.33 + level * 0.08;
      f.scale(i === 0 ? 1 : Math.max(0.01, level));
      f.rz = a * level;
    });
  };
}

export function createWestAnimals(zoo: Zoo): void {
  shaggy(zoo);
  deer(zoo);
  forest(zoo);
  climbers(zoo);
  bathers(zoo);
  diggers(zoo);
  woolly(zoo);
  stranger(zoo);
}
