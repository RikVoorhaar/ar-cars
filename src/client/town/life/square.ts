import { Hop, newVector, openPlot, PALETTE, TO_CAMERA, Wander } from './common.ts';
import type { Actor, World } from './common.ts';
import { Person, randomLook } from './person.ts';
import { Rainbow } from './rainbow.ts';
import { sculpt } from './sculpt.ts';

const JETS = 30;
const PIGEONS = 7;
const STONE = 0xf4ead9;

/** A fountain, a guitar player, and pigeons that never stay scared for long. */
export function createSquare(world: World): Actor {
  const { stage, bits, random } = world;
  const { root, width: w, depth: d, near: n } = openPlot(world, world.layout.sites.square);
  const spot = newVector();
  const R = Math.min(w, d) * 0.225;

  const stone = sculpt();
  // Paving in rings, then the fountain's two bowls.
  stone
    .disc(Math.min(w, d) * 0.47, 0xf0d9b5, 0, 0.012, 0, undefined, 32)
    .disc(Math.min(w, d) * 0.4, 0xfae9cc, 0, 0.018, 0, undefined, 32)
    .disc(R + 0.42, 0xf0d9b5, 0, 0.024, 0, undefined, 28)
    .tube(R + 0.12, R + 0.2, 0.36, STONE, 0, 0.18, 0, undefined, 18, true)
    .ring(R + 0.06, 0.1, 0xffffff, 0, 0.37, 0, [Math.PI / 2, 0, 0], 20)
    .disc(R, PALETTE.water, 0, 0.28, 0)
    .tube(0.13, 0.2, 0.9, STONE, 0, 0.6, 0, undefined, 9)
    .tube(0.58, 0.16, 0.2, STONE, 0, 1.02, 0, undefined, 14)
    .disc(0.52, PALETTE.water, 0, 1.125, 0, undefined, 14)
    .tube(0.06, 0.1, 0.32, STONE, 0, 1.25, 0, undefined, 7)
    .ball(0.11, PALETTE.yellow, 0, 1.45, 0, undefined, 7);
  // Benches and flower tubs in the corners.
  for (const [x, z, turn] of [
    [-n * w * 0.4, -d * 0.22, (n * Math.PI) / 2],
    [-n * w * 0.12, -d * 0.42, 0],
  ] as const)
    stone
      .box(1.1, 0.07, 0.36, PALETTE.wood, x, 0.27, z, [0, turn, 0])
      .box(
        1.1,
        0.26,
        0.06,
        PALETTE.wood,
        x - Math.sin(turn) * 0.17,
        0.48,
        z - Math.cos(turn) * 0.17,
        [0, turn, 0],
      )
      .box(0.9, 0.24, 0.2, 0x6d7687, x, 0.12, z, [0, turn, 0]);
  for (const [x, z] of [
    [-0.42, -0.42],
    [0.42, -0.42],
    [0.42, 0.42],
    [-0.42, 0.42],
  ] as const) {
    stone.tube(0.27, 0.2, 0.3, 0xe08a5b, x * w, 0.15, z * d, undefined, 9);
    stone.ball(0.25, PALETTE.leaf, x * w, 0.36, z * d, [1, 0.7, 1], 7);
    for (let i = 0; i < 5; i++)
      stone.dot(
        0.075,
        [PALETTE.pink, PALETTE.yellow, 0xffffff][i % 3]!,
        x * w + Math.cos(i * 1.26) * 0.17,
        0.5 + (i % 2) * 0.05,
        z * d + Math.sin(i * 1.26) * 0.17,
      );
  }
  const fountain = stage.part(stone, { parent: root, shadow: true }).fix();

  // Every drop flies the same curve over and over, at its own moment and in its own direction.
  const drops = Array.from({ length: JETS }, (_, i) => {
    const part = stage.part(
      sculpt().ball(0.075, i % 3 ? 0xbfeaff : 0xffffff, 0, 0, 0, undefined, 5),
      {
        parent: root,
      },
    );
    const low = i % 2;
    return { part, low, a: i * 2.4, t: ((i * 7) % JETS) / JETS };
  });
  const ripples = [0, 1].map((i) => ({
    part: stage.part(sculpt().ring(1, 0.035, PALETTE.foam, 0, 0, 0, [Math.PI / 2, 0, 0], 20), {
      parent: root,
    }),
    t: i / 2,
  }));
  const rainbow = new Rainbow(stage, 1.9, 0.42);
  let boost = 0;
  world.tappable(fountain, 0.75, R, () => {
    boost = 1;
    fountain.locate(spot, 0, 1.4, 0);
    bits.splash(spot.x, spot.y, spot.z, 16, 5, 1.5);
    rainbow.show(spot.x, root.y + 0.4, spot.z);
    world.play('splash', 'fountain');
  });

  // A guitar player for whom somebody always stops to listen.
  const player = new Person(
    world,
    { ...randomLook(random, false), hat: 'cap', dress: false },
    root,
  );
  player.root.at(-n * w * 0.36, 0, d * 0.18);
  const guitar = stage.part(
    sculpt()
      .ball(0.13, 0xe08a3c, -0.05, 0, 0, [1.1, 1, 0.45], 8)
      .ball(0.1, 0xe08a3c, 0.1, 0.05, 0, [1, 1, 0.45], 8)
      .dot(0.045, 0x5a3520, 0.02, 0.02, 0.055, [1, 1, 0.3])
      .bar([0.15, 0.07, 0.01], [0.44, 0.19, 0.01], 0.022, 0x8a5a36, 4),
    { parent: player.body },
  );
  guitar.at(0.0, 0.4, 0.2);
  let song = 0;
  world.tappable(player.root, 0.55, 0.38, () => {
    song = 1.5;
    player.hop.bounce(0.7);
    player.root.locate(spot, 0, 1, 0);
    bits.note(spot.x, spot.y, spot.z, 4);
    world.play('tower', 'guitar');
  });
  const listener = new Person(world, randomLook(random, true), root);
  listener.root.at(-n * w * 0.2, 0, d * 0.32);
  const toPlayer = Math.atan2(-n * w * 0.16, -d * 0.14);
  world.tappable(listener.root, 0.45, 0.32, () => {
    listener.cheer();
    world.play('giggle', 'listener');
  });

  const pigeons = Array.from({ length: PIGEONS }, (_, i) => {
    const color = [0xa8b4c8, 0xffffff, 0x8f9bb3][i % 3]!;
    const body = stage.part(
      sculpt()
        .ball(0.12, color, 0, 0.17, 0, [0.85, 0.85, 1.35], 7)
        .ball(0.075, color, 0, 0.3, 0.12, undefined, 6)
        .cone(0.025, 0.07, 0xffa51f, 0, 0.29, 0.21, [Math.PI / 2, 0, 0], 4)
        .box(0.11, 0.025, 0.16, color, 0, 0.17, -0.19)
        .dot(0.018, 0x2b2430, -0.055, 0.32, 0.16)
        .dot(0.018, 0x2b2430, 0.055, 0.32, 0.16)
        .box(0.1, 0.02, 0.02, 0xff8c5a, 0, 0.03, 0),
      { parent: root },
    );
    const wings = [-1, 1].map((side) =>
      stage.part(sculpt().ball(0.1, 0x7f8aa3, side * 0.1, 0, -0.02, [1.2, 0.25, 1], 5), {
        parent: body,
      }),
    );
    for (const [k, wing] of wings.entries()) wing.at(k ? 0.07 : -0.07, 0.2, 0);
    const a = 0.25 + (i / PIGEONS) * 1.9;
    const reach = Math.min(w, d) * 0.37;
    return {
      body,
      wings,
      hop: new Hop(1.2),
      wander: new Wander(
        { x: n * Math.cos(a) * reach, z: Math.sin(a) * reach, rx: 0.3, rz: 0.25 },
        0.55,
        random,
        1.5,
      ),
      phase: random() * 6,
    };
  });
  /** Seconds since they were chased away; they are back on the ground after FLIGHT. */
  const FLIGHT = 5;
  let flying = FLIGHT;
  const flush = () => {
    // Tapped in the air they stay up a little longer.
    if (flying >= FLIGHT) flying = 0;
    else if (flying > 1) flying = Math.max(1, flying - 1);
    world.play('flutter', 'pigeons');
  };
  for (const p of [pigeons[1]!, pigeons[3]!, pigeons[5]!]) world.tappable(p.body, 0.15, 0.4, flush);

  return {
    update(dt, time) {
      boost = Math.max(0, boost - dt * 0.6);
      const high = 1 + boost * 1.1;
      for (const drop of drops) {
        drop.t = (drop.t + dt * (0.85 + boost * 0.4)) % 1;
        const { t, part, low } = drop;
        const reach = low ? 0.52 : R * 0.82;
        const from = low ? 1.12 : 1.42;
        const up = low ? 0.5 : 0.62 * high;
        const to = 0.3;
        const r = low ? 0.45 + t * (R * 0.62 - 0.3) : t * reach;
        part.x = Math.cos(drop.a) * r;
        part.z = Math.sin(drop.a) * r;
        part.y = from + (to - from) * t * t + 4 * up * (low ? 0 : 1) * t * (1 - t);
        part.scale(1 + boost * 0.5 - t * 0.3);
      }
      for (const r of ripples) {
        r.t = (r.t + dt * 0.45) % 1;
        const s = 0.3 + r.t * (R - 0.35);
        r.part.y = 0.29;
        r.part.sx = r.part.sz = s;
        r.part.sy = 0.4;
      }
      rainbow.update(dt);

      if (song > 0) song -= dt;
      player.walk(dt, 0, TO_CAMERA - root.ry + Math.sin(time * 0.6) * 0.25);
      player.body.rz = Math.sin(time * (song > 0 ? 11 : 3.2)) * 0.07;
      if (player.cheering <= 0) {
        player.arms[0].turn(-0.75, 0.5, 0.25 + Math.sin(time * (song > 0 ? 26 : 8)) * 0.3);
        player.arms[1].turn(-0.85, -0.2, 0.5);
      }
      listener.walk(dt, 0, toPlayer);
      if (listener.cheering <= 0) listener.body.rz = Math.sin(time * 3.2) * 0.1;

      if (flying < FLIGHT) flying += dt;
      pigeons.forEach((p, i) => {
        const { body, wander, wings } = p;
        const t = Math.min(1, flying / FLIGHT);
        const airborne = t < 1;
        if (!airborne) wander.update(dt);
        // Up, once around the square, and back to the same spot.
        const lift = airborne ? Math.sin(Math.PI * Math.min(1, t * 1.02)) : 0;
        const a = t * Math.PI * 4 + i * 0.7;
        const r = lift * (1.1 + (i % 3) * 0.4);
        const wide = airborne ? 1 - lift : 1;
        const cx = Math.cos(a) * (w * 0.33 + r * 0.5);
        const cz = Math.sin(a) * (d * 0.33 + r * 0.5);
        body.x = wander.x * wide + cx * (1 - wide);
        body.z = wander.z * wide + cz * (1 - wide);
        body.y = 0.02 + lift * (2.3 + (i % 4) * 0.35);
        const flap = airborne ? Math.sin(time * 32 + i) * 1.0 : 0.15;
        for (const wing of wings) wing.sx = airborne ? 1.3 : 0.45;
        wings[0]!.rz = airborne ? -flap : 0.35;
        wings[1]!.rz = airborne ? flap : -0.35;
        body.ry = airborne ? -a : wander.heading;
        const peck = Math.sin(time * 1.3 + p.phase) > 0.35 && !wander.moving && !airborne;
        body.rx = peck ? 0.5 + Math.sin(time * 13 + i) * 0.35 : 0;
        if (wander.moving && !airborne) body.y += Math.abs(Math.sin(wander.walked * 22)) * 0.03;
        body.scale(1.15);
      });
    },
  };
}
