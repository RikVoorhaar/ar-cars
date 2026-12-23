import * as THREE from 'three';
import { BRIGHT, ease, Hop, newVector, openPlot, PALETTE, pick, TO_CAMERA } from './common.ts';
import type { Actor, World } from './common.ts';
import { Person, randomLook } from './person.ts';
import { halo, lantern } from './shine.ts';
import { BULBS } from '../tint.ts';
import { sculpt, type Sculpt } from './sculpt.ts';

/** A cone or band in two colors, like a circus tent. */
export function striped(
  s: Sculpt,
  top: number,
  bottom: number,
  h: number,
  y: number,
  colors: readonly number[],
  slices: number,
): Sculpt {
  const step = (Math.PI * 2) / slices;
  for (let i = 0; i < slices; i++)
    s.add(
      new THREE.CylinderGeometry(top, bottom, h, 1, 1, true, i * step, step),
      colors[i % colors.length]!,
      0,
      y,
      0,
    );
  return s;
}

const GONDOLAS = 8;
const HORSES = 5;

/** A Ferris wheel, a carousel and somebody selling balloons. */
export function createFair(world: World): Actor {
  const { stage, bits, random } = world;
  const { root, width: w, depth: d, near: n } = openPlot(world, world.layout.sites.fair);
  const spot = newVector();

  // Ferris wheel, at the back.
  const R = Math.min(2.25, w * 0.28);
  const hub = R + 0.75;
  const wheelX = -n * (w / 2 - R - 0.35);
  const wheelZ = -d * 0.24;
  const stand = sculpt()
    .box(2.4, 0.16, 1.5, PALETTE.purple, 0, 0.08, 0)
    .box(2.1, 0.1, 1.2, PALETTE.yellow, 0, 0.2, 0);
  for (const z of [-0.42, 0.42])
    for (const x of [-0.95, 0.95]) stand.bar([x, 0.1, z], [0, hub, z], 0.07, PALETTE.white, 6);
  stand.bar([0, hub, -0.5], [0, hub, 0.5], 0.1, PALETTE.yellow, 8);
  stage.part(stand, { parent: root, shadow: true }).at(wheelX, 0, wheelZ).fix();
  const rims = sculpt();
  for (const z of [-0.3, 0.3]) {
    rims.ring(R, 0.05, PALETTE.red, 0, 0, z, undefined, 28);
    rims.ring(R * 0.55, 0.03, PALETTE.yellow, 0, 0, z, undefined, 20);
    for (let i = 0; i < GONDOLAS; i++) {
      const a = (i / GONDOLAS) * Math.PI * 2;
      rims.bar(
        [0, 0, z],
        [Math.cos(a) * R, Math.sin(a) * R, z],
        0.032,
        BRIGHT[i % BRIGHT.length]!,
        4,
      );
      const b = a + Math.PI / GONDOLAS;
      for (let k = 0; k < 4; k++) {
        const c = b + (k * Math.PI) / 2 / GONDOLAS;
        rims.dot(0.085, BULBS[(i + k) % 6]!, Math.cos(c) * R, Math.sin(c) * R, z * 1.15);
      }
      rims.dot(0.07, BULBS[0], Math.cos(a) * R * 0.55, Math.sin(a) * R * 0.55, z * 1.15);
    }
  }
  for (let i = 0; i < GONDOLAS; i++) {
    const a = (i / GONDOLAS) * Math.PI * 2;
    const x = Math.cos(a) * R;
    const y = Math.sin(a) * R;
    rims.bar([x, y, -0.3], [x, y, 0.3], 0.03, PALETTE.white, 4);
  }
  rims.ball(0.22, PALETTE.yellow, 0, 0, 0.42, [1, 1, 0.5], 8);
  const wheel = stage.part(rims, { parent: root, shadow: true }).at(wheelX, hub, wheelZ);
  const gondolas = Array.from({ length: GONDOLAS }, (_, i) => {
    const color = BRIGHT[i % BRIGHT.length]!;
    const s = sculpt()
      .tube(0.33, 0.22, 0.27, color, 0, -0.66, 0, undefined, 8)
      .cone(0.27, 0.15, color, 0, 0.0, 0, undefined, 8)
      .tube(0.35, 0.35, 0.05, PALETTE.white, 0, -0.52, 0, undefined, 8)
      .bar([-0.28, -0.5, 0], [-0.26, -0.06, 0], 0.018, PALETTE.white, 4)
      .bar([0.28, -0.5, 0], [0.26, -0.06, 0], 0.018, PALETTE.white, 4);
    for (const x of i % 3 ? [0] : [-0.14, 0.14])
      s.ball(0.145, pick([0xffd9b8, 0xe0a071, 0x8a5533], random), x, -0.37, 0.1, undefined, 7).dome(
        0.16,
        pick([0x3b2a20, 0xf2c14e, 0xb5652b], random),
        x,
        -0.35,
        0.06,
        0.45,
        [-0.3, 0, 0],
        6,
      );
    return stage.part(s, { parent: root, shadow: true });
  });
  world.glow.part(halo(R * 1.5, 0xff7ab8, 0.3), { parent: wheel });
  let wheelSpeed = 0.28;
  world.tappable(wheel, 0, R * 0.8, () => {
    wheelSpeed = Math.min(3.2, wheelSpeed + 1.5);
    world.play('ferris', 'wheel');
    wheel.locate(spot);
    if (world.mood.night) world.fireworks.launch(spot.x, spot.z, 8.5, 2, true);
    bits.note(spot.x, spot.y + 0.8, spot.z + 0.6, 3);
  });

  // The carousel, in front.
  const C = Math.min(1.45, w * 0.18);
  const carouselX = n * (w / 2 - C - 0.35);
  const carouselZ = d / 2 - C - 0.45;
  const base = stage
    .part(striped(sculpt(), C + 0.12, C + 0.16, 0.18, 0.09, [PALETTE.pink, PALETTE.cream], 16), {
      parent: root,
    })
    .at(carouselX, 0, carouselZ)
    .fix();
  const top = sculpt()
    .disc(C + 0.12, 0xffe9bd, 0, 0.19, 0)
    .tube(0.24, 0.24, 2, PALETTE.yellow, 0, 1.19, 0, undefined, 8, true)
    .ball(0.12, PALETTE.yellow, 0, 2.85, 0, undefined, 7);
  striped(top, 0.02, C * 0.76, 0.6, 2.55, [PALETTE.red, PALETTE.white], 12);
  striped(top, C * 0.76, C * 0.74, 0.16, 2.18, [PALETTE.yellow, PALETTE.blue], 12);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    top.dot(0.07, BULBS[i % 6]!, Math.cos(a) * C * 0.78, 2.1, Math.sin(a) * C * 0.78);
  }
  const ride = stage.part(top, { parent: root, shadow: true }).at(carouselX, 0, carouselZ);
  const horses = Array.from({ length: HORSES }, (_, i) => {
    const a = (i / HORSES) * Math.PI * 2;
    const color = [0xffffff, 0xb5714a, 0xffd0dc, 0x9fc9ff, 0xfff0a8][i % 5]!;
    const mane = BRIGHT[(i * 3) % BRIGHT.length]!;
    const skin = pick([0xffd9b8, 0xe0a071, 0x8a5533], random);
    const s = sculpt()
      .bar([0, -0.38, 0], [0, 0.95, 0], 0.025, PALETTE.yellow, 5)
      .dot(0.055, PALETTE.yellow, 0, 0.98, 0)
      .ball(0.17, color, 0, 0, 0, [0.8, 0.9, 1.55], 8)
      .ball(0.1, color, 0, 0.19, 0.24, [0.8, 1.6, 0.9], 6)
      .ball(0.1, color, 0, 0.31, 0.34, [0.7, 0.8, 1.35], 6)
      .ball(0.06, mane, 0, 0.27, 0.19, [0.6, 2.4, 0.9], 5)
      .ball(0.06, mane, 0, 0.0, -0.28, [0.7, 1.9, 0.8], 5)
      .ball(0.13, mane, 0, 0.27, -0.02, [0.85, 1.15, 0.8], 6)
      .ball(0.145, skin, 0, 0.53, -0.02, undefined, 7)
      .dome(
        0.155,
        pick([0x3b2a20, 0xf2c14e, 0xb5652b], random),
        0,
        0.54,
        -0.04,
        0.47,
        [-0.4, 0, 0],
        7,
      );
    for (const [x, z, r] of [
      [-0.07, 0.17, -0.6],
      [0.07, 0.17, -0.3],
      [-0.07, -0.17, 0.5],
      [0.07, -0.17, 0.3],
    ] as const)
      s.tube(0.03, 0.03, 0.2, color, x, -0.2, z, [r, 0, 0], 4);
    return stage
      .part(s, { parent: ride, shadow: true })
      .at(Math.sin(a) * (C - 0.24), 0.62, Math.cos(a) * (C - 0.24))
      .turn(0, a + Math.PI / 2, 0)
      .scale(1.25);
  });
  lantern(world, ride, 1.7, 0xffb45a).at(0, 1.4, 0);
  let rideSpeed = 0.7;
  let bob = 0;
  world.tappable(base, 1.0, C * 0.9, () => {
    rideSpeed = Math.min(4.2, rideSpeed + 2.2);
    world.play('carousel', 'carousel');
    base.locate(spot, 0, 2, 0);
    bits.note(spot.x, spot.y, spot.z, 5);
  });

  // The balloon seller.
  const sellerX = -n * w * 0.1;
  const sellerZ = d * 0.38;
  const seller = new Person(world, { ...randomLook(random, false), hat: 'cap' }, root);
  seller.root.at(sellerX, 0, sellerZ);
  const bunch = sculpt();
  [
    [0, 0, 0],
    [0.2, -0.16, 0.08],
    [-0.2, -0.13, 0.1],
    [0.06, -0.2, -0.18],
    [-0.08, 0.2, -0.04],
    [0.18, 0.12, -0.06],
  ].forEach(([x, y, z], i) => {
    bunch.ball(0.15, BRIGHT[i]!, x, y, z, [1, 1.15, 1], 8);
    bunch.bar([x!, y! - 0.15, z!], [0, -0.95, 0], 0.008, 0xffffff, 3);
  });
  const balloons = stage
    .part(bunch, { parent: root, shadow: true })
    .at(sellerX + 0.22, 1.55, sellerZ);
  const bunchHop = new Hop(1.6, 7);
  const loose = Array.from({ length: 4 }, (_, i) => {
    const part = stage.part(
      sculpt()
        .ball(0.17, 0xffffff, 0, 0, 0, [1, 1.15, 1], 8)
        .bar([0, -0.19, 0], [0, -0.6, 0], 0.01, 0xffffff, 3),
    );
    part.visible = false;
    return { part, age: 99, drift: i };
  });
  let nextLoose = 0;
  world.tappable(seller.root, 0.9, 0.5, () => {
    seller.cheer();
    bunchHop.bounce();
    world.play('balloon', 'seller');
    const b = loose[nextLoose++ % loose.length]!;
    balloons.locate(spot);
    b.age = 0;
    b.part.at(spot.x, spot.y + 0.2, spot.z).tint(pick(BRIGHT, random), 1.1);
    b.part.visible = true;
  });

  // A popcorn cart.
  const cart = sculpt()
    .box(0.85, 0.5, 0.55, PALETTE.red, 0, 0.5, 0)
    .box(0.87, 0.1, 0.57, 0xffffff, 0, 0.42, 0)
    .box(0.75, 0.4, 0.48, 0xffe9a3, 0, 0.92, 0)
    .bar([-0.38, 0.4, 0.25], [-0.38, 1.35, 0.25], 0.025, PALETTE.yellow, 4)
    .bar([0.38, 0.4, 0.25], [0.38, 1.35, 0.25], 0.025, PALETTE.yellow, 4)
    .bar([-0.38, 0.4, -0.25], [-0.38, 1.35, -0.25], 0.025, PALETTE.yellow, 4)
    .bar([0.38, 0.4, -0.25], [0.38, 1.35, -0.25], 0.025, PALETTE.yellow, 4)
    .tube(0.2, 0.2, 0.06, PALETTE.yellow, -0.28, 0.2, 0.3, [Math.PI / 2, 0, 0], 10)
    .tube(0.2, 0.2, 0.06, PALETTE.yellow, 0.28, 0.2, 0.3, [Math.PI / 2, 0, 0], 10);
  for (let i = 0; i < 6; i++)
    cart.box(0.17, 0.07, 0.72, i % 2 ? 0xffffff : PALETTE.red, -0.425 + i * 0.17, 1.38, 0);
  for (let i = 0; i < 7; i++)
    cart.dot(0.1, 0xfffbe8, -0.27 + (i % 4) * 0.18, 1.12 + (i > 3 ? 0.08 : 0), i > 3 ? 0.05 : 0.16);
  const popcorn = stage
    .part(cart, { parent: root, shadow: true })
    .at(-n * w * 0.36, 0, d * 0.24)
    .turn(0, n * 0.35, 0);
  lantern(world, popcorn, 0.8).at(0, 1, 0);
  const cartHop = new Hop(1.8);
  world.tappable(popcorn, 0.9, 0.55, () => {
    cartHop.bounce();
    popcorn.locate(spot, 0, 1.45, 0.1);
    bits.splash(spot.x, spot.y, spot.z, 14, 3.6, 1.3, 0xfff3c4);
    world.play('shop', 'popcorn');
  });

  // Bunting with lamps in between from the wheel to the front corner.
  const flags = sculpt();
  const from = [n * (w / 2 - 0.3), -d / 2 + 0.4] as const;
  const to = [n * (w / 2 - 0.3), carouselZ - C - 0.5] as const;
  flags.bar([from[0], 0, from[1]], [from[0], 1.7, from[1]], 0.04, PALETTE.white, 5);
  flags.bar([to[0], 0, to[1]], [to[0], 1.7, to[1]], 0.04, PALETTE.white, 5);
  for (let i = 0; i < 9; i++) {
    const t = (i + 0.5) / 9;
    flags.dot(
      0.06,
      BULBS[i % 6]!,
      from[0],
      1.66 - Math.sin(t * Math.PI) * 0.35,
      from[1] + (to[1] - from[1]) * (t + 0.05),
    );
    flags.cone(
      0.13,
      0.24,
      BRIGHT[i % BRIGHT.length]!,
      from[0],
      1.55 - Math.sin(t * Math.PI) * 0.35,
      from[1] + (to[1] - from[1]) * t,
      [Math.PI, 0, 0],
      3,
    );
  }
  stage.part(flags, { parent: root }).fix();

  return {
    update(dt, time) {
      wheelSpeed = ease(wheelSpeed, 0.28, 0.45, dt);
      wheel.rz = (wheel.rz - wheelSpeed * dt) % (Math.PI * 2);
      gondolas.forEach((g, i) => {
        const a = wheel.rz + (i / GONDOLAS) * Math.PI * 2;
        g.x = wheelX + Math.cos(a) * R;
        g.y = hub + Math.sin(a) * R;
        g.z = wheelZ;
        g.rz = Math.sin(time * 2 + i) * (0.05 + wheelSpeed * 0.09);
      });
      rideSpeed = ease(rideSpeed, 0.7, 0.4, dt);
      ride.ry = (ride.ry + rideSpeed * dt) % (Math.PI * 2);
      bob = (bob + dt * (1.6 + rideSpeed * 1.6)) % (Math.PI * 2);
      horses.forEach((h, i) => {
        h.y = 0.66 + Math.sin(bob + (i * Math.PI * 4) / HORSES) * 0.13;
      });
      seller.walk(dt, 0, TO_CAMERA - root.ry + Math.sin(time * 0.4) * 0.5);
      cartHop.update(dt);
      cartHop.apply(popcorn);
      bunchHop.update(dt);
      bunchHop.apply(balloons, 1.6);
      balloons.rz = Math.sin(time * 1.3) * 0.07;
      for (const b of loose) {
        if (b.age > 7) continue;
        b.age += dt;
        b.part.y += dt * 1.25;
        b.part.x += Math.sin(b.age * 1.6 + b.drift) * 0.35 * dt;
        b.part.rz = Math.sin(b.age * 2) * 0.15;
        b.part.scale(Math.max(0.001, Math.min(1, (7 - b.age) * 2)));
        if (b.age >= 7) b.part.visible = false;
      }
    },
  };
}
