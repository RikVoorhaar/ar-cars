import { BRIGHT, ease, Hop, newVector, PALETTE } from './common.ts';
import type { Actor, World } from './common.ts';
import { striped } from './fair.ts';
import { lantern } from './shine.ts';
import { sculpt } from './sculpt.ts';
import type { TapTarget } from '../layoutTypes.ts';
import type { Part } from './stage.ts';

const BIRDS = 6;
const BUTTERFLIES = 6;

/** A hot-air balloon, a little plane, a flock of birds, and butterflies near the ground. */
export function createSky(world: World): Actor {
  const { stage, bits, layout, random } = world;
  const { bounds } = layout;
  const midX = (bounds.minX + bounds.maxX) / 2;
  const midZ = (bounds.minZ + bounds.maxZ) / 2;
  const wide = bounds.maxX - bounds.minX;
  const deep = bounds.maxZ - bounds.minZ;
  const highest = layout.buildings.reduce((m, b) => Math.max(m, b.height), 0);
  const spot = newVector();

  // The balloon.
  const colors = [PALETTE.red, PALETTE.yellow, PALETTE.blue, 0xffffff];
  const bag = sculpt();
  // Rings of a ball, each a band in the same stripes.
  const R = 1.25;
  const RINGS = 7;
  for (let i = 0; i < RINGS; i++) {
    const a = (i / RINGS) * 2.55;
    const b = ((i + 1) / RINGS) * 2.55;
    striped(
      bag,
      Math.sin(a) * R,
      Math.sin(b) * R,
      (Math.cos(a) - Math.cos(b)) * R * 1.1,
      ((Math.cos(a) + Math.cos(b)) / 2) * R * 1.1 + 2.6,
      colors,
      12,
    );
  }
  const basket = sculpt().tube(0.32, 0.26, 0.4, 0xc98a4f, 0, 0.2, 0, undefined, 8);
  basket.tube(0.35, 0.35, 0.07, 0x8a5a36, 0, 0.4, 0, undefined, 8);
  for (const [x, skin, hair] of [
    [-0.13, 0xffd9b8, 0xb5652b],
    [0.13, 0x8a5533, 0x222230],
  ] as const)
    basket
      .ball(0.14, skin, x, 0.62, 0.05, undefined, 8)
      .dome(0.155, hair, x, 0.64, 0.03, 0.47, [-0.35, 0, 0], 8);
  for (const x of [-0.3, 0.3])
    for (const z of [-0.15, 0.15])
      basket.bar([x, 0.4, z], [x * 1.8, 1.55, z * 2.4], 0.014, 0x8a5a36, 3);
  const balloon = stage.part(null);
  bag.eyes(0.24, 2.75, 1.2, 0.36);
  const envelope = stage.part(bag, { parent: balloon, shadow: true });
  stage.part(basket, { parent: balloon, shadow: true });
  const flame = stage
    .part(
      sculpt()
        .cone(0.13, 0.5, PALETTE.orange, 0, 0.25, 0, undefined, 6)
        .cone(0.075, 0.32, 0xfff2a8, 0, 0.2, 0.05, undefined, 5),
      { parent: balloon },
    )
    .at(0, 0.95, 0);
  flame.tint(0xffffff, 1.5);
  const puff = new Hop(1.1, 4);
  let burn = 0;
  let lift = 0;
  let drift = random() * 6;
  world.tappable(balloon, 2.2, 1.4, () => {
    burn = 1.3;
    puff.bounce();
    world.play('balloon', 'balloon');
    balloon.locate(spot, 0, 2, 0);
    bits.heart(spot.x, spot.y, spot.z, 4);
  });

  // The plane.
  const plane = stage.part(null);
  const craft = stage.part(
    sculpt()
      .ball(0.32, PALETTE.yellow, 0, 0, 0.1, [0.9, 0.9, 2.1], 10)
      .ball(0.2, 0xa8e6ff, 0, 0.26, 0.1, [0.85, 0.8, 1.2], 8)
      .ball(0.13, 0xffd9b8, 0, 0.36, 0.05, undefined, 7)
      .dome(0.145, 0x8a5a36, 0, 0.37, 0.04, 0.5, undefined, 7)
      .box(2.5, 0.06, 0.5, PALETTE.red, 0, -0.08, 0.2)
      .box(2.5, 0.06, 0.46, PALETTE.red, 0, 0.55, 0.2)
      .box(0.9, 0.05, 0.28, PALETTE.red, 0, 0.05, -0.72)
      .box(0.06, 0.38, 0.3, PALETTE.red, 0, 0.24, -0.74)
      .ball(0.1, PALETTE.red, 0, 0, 0.8, undefined, 6)
      .eyes(0.13, 0.14, 0.62, 0.15)
      .bar([0.85, -0.08, 0.2], [0.85, 0.55, 0.2], 0.025, 0xffffff, 4)
      .bar([-0.85, -0.08, 0.2], [-0.85, 0.55, 0.2], 0.025, 0xffffff, 4)
      .box(0.4, 0.065, 0.5, 0xffffff, 0.95, 0.555, 0.2)
      .box(0.4, 0.065, 0.5, 0xffffff, -0.95, 0.555, 0.2),
    { parent: plane, shadow: true },
  );
  const propeller = stage
    .part(sculpt().box(0.09, 0.85, 0.03, 0x4c5160).box(0.85, 0.09, 0.03, 0x4c5160), {
      parent: craft,
    })
    .at(0, 0, 0.83);
  // Red, green and white lights at night, and the balloon glows from within.
  for (const [x, color] of [
    [-1.25, 0xff4a3a],
    [1.25, 0x4aff7a],
    [0, 0xffffff],
  ] as const)
    lantern(world, craft, 0.4, color).at(x, 0.1, x ? 0.2 : -0.85);
  lantern(world, balloon, 2.1, 0xff8a3a).at(0, 2.5, 0);
  let way = random() * 6;
  let roll = 0;
  let trail = 0;
  let pace = 4.4;
  let love = 0;
  let hurry = 0;
  world.tappable(craft, 0.2, 1.0, () => {
    if (roll <= 0) roll = 1;
    love = 1.4;
    hurry = 6;
    world.play('plane', 'plane');
  });

  // The flock flies in a V behind its leader.
  const flock = Array.from({ length: BIRDS }, (_, i) => {
    const color = i === 0 ? 0xffffff : [0xffffff, 0xe9f4ff][i % 2]!;
    const body = stage.part(
      sculpt()
        .ball(0.12, color, 0, 0, 0, [0.8, 0.7, 1.6], 7)
        .cone(0.035, 0.12, 0xffa51f, 0, 0, 0.23, [Math.PI / 2, 0, 0], 4)
        .box(0.12, 0.02, 0.14, color, 0, 0, -0.2),
    );
    const wings = [-1, 1].map((side) =>
      stage.part(
        sculpt()
          .box(0.32, 0.025, 0.16, color, side * 0.17, 0, 0)
          .box(0.16, 0.026, 0.12, 0x6f7f99, side * 0.38, 0, -0.01),
        { parent: body },
      ),
    );
    return { body, wings };
  });
  let sweep = 2;
  let flurry = 0;
  const flockTarget = world.tappable(flock[0]!.body, 0, 0.6, () => {
    flurry = 1.6;
    world.play('tweet', 'flock');
  });

  // Butterflies near the green places.
  const { playground, pond, farm, football, helipad } = layout.sites;
  const homes = [pond, playground, farm, football, helipad, pond];
  const butterflies = Array.from({ length: BUTTERFLIES }, (_, i) => {
    const site = homes[i]!;
    const color = BRIGHT[(i * 3 + 2) % BRIGHT.length]!;
    const body = stage.part(sculpt().ball(0.035, 0x3a3550, 0, 0, 0, [0.8, 0.8, 3], 5));
    const wings = [-1, 1].map((side) =>
      stage.part(
        sculpt()
          .disc(0.13, color, side * 0.12, 0, 0.06, [1, 1, 0.9], 8)
          .disc(0.09, 0xffffff, side * 0.1, 0, -0.09, undefined, 7),
        { parent: body },
      ),
    );
    const side = i % 2 ? -1 : 1;
    const c = Math.cos(site.turn);
    const s = Math.sin(site.turn);
    const lx = side * site.width * 0.38;
    const lz = site.depth * 0.36;
    const b = {
      body,
      wings,
      x: site.x + lx * c + lz * s,
      z: site.z - lx * s + lz * c,
      y: site.y,
      t: random() * 50,
      dance: 0,
      target: null as TapTarget | null,
    };
    b.target = world.tappable(body, 0, 0.24, () => {
      b.dance = 1.5;
      world.play('twinkle', `butterfly${i}`);
      bits.heart(body.x, body.y, body.z, 1);
    });
    return b;
  });

  const flap = (wings: readonly Part[], angle: number) => {
    wings[0]!.rz = -angle;
    wings[1]!.rz = angle;
  };

  return {
    update(dt, time) {
      drift = (drift + dt * 0.035) % (Math.PI * 200);
      if (burn > 0) burn -= dt;
      lift = ease(lift, burn > 0 ? 2.2 : 0, burn > 0 ? 1.2 : 0.35, dt);
      puff.update(dt);
      balloon.at(
        midX + Math.sin(drift) * wide * 0.2,
        highest * 0.55 + 3 + lift + puff.y * 0.3 + Math.sin(time * 0.5) * 0.25,
        midZ + 4 + Math.sin(drift * 1.7 + 1) * deep * 0.14,
      );
      balloon.rz = Math.sin(time * 0.7) * 0.05;
      balloon.ry = time * 0.08;
      envelope.sy = puff.stretch;
      envelope.sx = envelope.sz = 2 - puff.stretch;
      const hot = burn > 0 || time % 6 < 0.7;
      flame.visible = hot;
      flame.sy = (burn > 0 ? 1.6 : 0.8) * (0.9 + 0.2 * Math.sin(time * 40));

      if (hurry > 0) hurry -= dt;
      pace = ease(pace, hurry > 0 ? 9 : 4.4, 1.5, dt);
      way = (way + (dt * pace) / (wide * 0.4)) % (Math.PI * 2);
      if (roll > 0) roll = Math.max(0, roll - dt * 0.95);
      const rx = wide * 0.44;
      const rz = deep * 0.4;
      const turning = (1 - roll) * Math.PI * 2;
      plane.at(
        midX + Math.cos(way) * rx,
        highest + 3.6 + Math.sin(time * 0.8) * 0.3 + (roll > 0 ? Math.sin(turning / 2) * 0.9 : 0),
        midZ + Math.sin(way) * rz,
      );
      plane.ry = Math.atan2(-Math.sin(way) * rx, Math.cos(way) * rz);
      craft.rz = -0.22 + (roll > 0 ? turning : 0);
      propeller.rz = (time * 30) % (Math.PI * 2);
      if (love > 0) love -= dt;
      trail -= dt;
      if (trail <= 0) {
        trail = love > 0 ? 0.13 : 0.42;
        plane.locate(spot, 0, 0, -1.1);
        if (love > 0) bits.heart(spot.x, spot.y, spot.z);
        else bits.puff(spot.x, spot.y, spot.z, 0.22, 0xffffff, 0.05);
      }

      flockTarget.off = world.mood.night;
      if (flurry > 0) flurry -= dt;
      sweep = (sweep - (dt * (flurry > 0 ? 4.6 : 2.2)) / (wide * 0.3)) % (Math.PI * 2);
      flock.forEach(({ body, wings }, i) => {
        // They sleep at night; the bats take over.
        body.visible = !world.mood.night;
        const row = Math.ceil(i / 2);
        const side = i % 2 ? 1 : -1;
        const a = sweep + row * 0.032;
        const out = 1 + (i ? side * row * 0.032 : 0) * (flurry > 0 ? 2 : 1);
        body.at(
          midX - 2 + Math.cos(a) * wide * 0.33 * out,
          highest +
            1.3 +
            Math.sin(time * 1.2 + i) * 0.18 +
            (flurry > 0 ? Math.sin(time * 9 + i * 2) * 0.3 : 0),
          midZ + 2 + Math.sin(a) * deep * 0.32 * out,
        );
        body.ry = Math.atan2(Math.sin(a) * wide * 0.33, -Math.cos(a) * deep * 0.32);
        flap(wings, Math.sin(time * (flurry > 0 ? 24 : 9) + i) * 0.6);
        body.scale(1.35);
      });

      for (const b of butterflies) {
        b.t += dt;
        if (b.dance > 0) b.dance -= dt;
        const { body, wings, t } = b;
        const { share, night } = world.mood;
        body.visible = !night && share.spring + share.summer > 0.5;
        b.target!.off = !body.visible;
        const wild = b.dance > 0 ? 1 : 0;
        const x = b.x + Math.sin(t * 0.7) * 0.8 + Math.sin(t * 2.3) * 0.25;
        const z = b.z + Math.cos(t * 0.53) * 0.6 + Math.sin(t * 1.9) * 0.2;
        const dx = x - body.x;
        const dz = z - body.z;
        if (Math.hypot(dx, dz) > 1e-4) body.ry = Math.atan2(dx, dz);
        const spin = b.dance * 9;
        body.at(
          x + wild * Math.cos(spin) * 0.25,
          b.y + 0.75 + Math.sin(t * 3.1) * 0.16 + wild * (1.5 - b.dance) * b.dance * 1.2,
          z + wild * Math.sin(spin) * 0.25,
        );
        flap(wings, 0.35 + Math.sin(time * 19 + b.x) * 0.85);
        body.scale(1.35);
      }
    },
  };
}
