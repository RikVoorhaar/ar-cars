import { Hop, newVector, openPlot, PALETTE, TO_CAMERA } from './common.ts';
import type { TapTarget } from '../layoutTypes.ts';
import type { Actor, World } from './common.ts';
import { playGlitter } from './seasonSounds.ts';
import { sculpt } from './sculpt.ts';
import { newSpot, Track } from './track.ts';

const LEVEL = 0.035;

/** Mother duck with ducklings, a frog on the lily pads and a fish that shows off. */
export function createPond(world: World): Actor {
  const { stage, bits, random } = world;
  const { root, width: w, depth: d, near: n } = openPlot(world, world.layout.sites.pond);
  const rx = w * 0.42;
  const rz = d * 0.4;
  const spot = newVector();

  const water = sculpt()
    .disc(1, PALETTE.sand, 0, 0.012, 0, [rx + 0.3, 1, rz + 0.28], 36)
    .disc(1, 0x4fb9ea, 0, 0.022, 0, [rx, 1, rz], 36)
    .disc(1, 0x6fd3f8, 0.1, 0.03, 0.05, [rx * 0.8, 1, rz * 0.76], 32);
  const lilies = sculpt();
  const pads = [
    [0.52, -0.42, 0.34],
    [0.3, -0.66, 0.26],
    [0.72, 0.02, 0.3],
  ].map(([x, z, r]) => ({ x: n * x! * rx, z: z! * rz, r: r! }));
  for (const p of pads) {
    lilies.tube(p.r, p.r, 0.03, 0x4bbf5f, p.x, 0.05, p.z, undefined, 10);
    lilies.dot(0.07, 0xff9ec0, p.x + p.r * 0.7, 0.12, p.z - p.r * 0.4);
  }
  // Reeds along the back, stones along the front.
  for (let i = 0; i < 12; i++) {
    const a = Math.PI + 0.25 + (i / 12) * 1.9;
    const x = n * Math.cos(a) * (rx + 0.05);
    const z = Math.sin(a) * (rz + 0.05);
    const h = 0.6 + ((i * 5) % 4) * 0.11;
    water.bar([x, 0, z], [x + 0.03, h, z], 0.018, 0x5aa845, 3);
    if (i % 2) water.tube(0.045, 0.045, 0.2, 0x8a5a36, x + 0.03, h, z, undefined, 5);
  }
  for (let i = 0; i < 7; i++) {
    const a = 0.35 + (i / 7) * 2.3;
    water.ball(
      0.13 + (i % 3) * 0.04,
      [0xc3cad6, 0xaab3c2, 0xdde2ea][i % 3]!,
      Math.cos(a) * (rx + 0.26),
      0.05,
      Math.sin(a) * (rz + 0.24),
      [1.2, 0.8, 1],
      6,
    );
  }
  const pond = stage.part(water, { parent: root }).fix();
  /** What sleeps under the ice or has gone south in winter. */
  const swimmers = stage.part(null, { parent: root });
  stage.part(lilies, { parent: swimmers });
  const guests: TapTarget[] = [];

  const ripples = [0, 1, 2].map((i) => ({
    part: stage.part(sculpt().ring(1, 0.03, PALETTE.foam, 0, 0, 0, [Math.PI / 2, 0, 0], 18), {
      parent: swimmers,
    }),
    t: 1,
    slow: i,
  }));
  let nextRipple = 0;
  const ripple = (x: number, z: number) => {
    const r = ripples[nextRipple++ % ripples.length]!;
    r.t = 0;
    r.part.at(x, LEVEL + 0.01, z);
  };

  // The ducks follow each other along an egg-shaped round.
  const round = new Track(
    Array.from({ length: 40 }, (_, i) => {
      const a = (i / 40) * Math.PI * 2;
      const wobble = 0.5 + 0.09 * Math.sin(a * 3);
      return {
        x: Math.cos(a) * rx * wobble - n * rx * 0.16,
        z: Math.sin(a) * rz * wobble + rz * 0.14,
      };
    }),
    true,
    0.6,
  );
  const ducks = Array.from({ length: 4 }, (_, i) => {
    const mother = i === 0;
    const color = mother ? 0xffffff : 0xffe14d;
    const part = stage.part(
      sculpt()
        .ball(0.22, color, 0, 0.08, 0, [0.85, 0.75, 1.3], 9)
        .cone(0.12, 0.2, color, 0, 0.17, -0.27, [-0.9, 0, 0], 5)
        .ball(0.08, mother ? 0xe3ebf5 : 0xffcf33, -0.18, 0.12, -0.03, [0.5, 0.9, 1.7], 6)
        .ball(0.08, mother ? 0xe3ebf5 : 0xffcf33, 0.18, 0.12, -0.03, [0.5, 0.9, 1.7], 6)
        .ball(0.135, color, 0, 0.33, 0.18, undefined, 8)
        .ball(0.06, 0xff9a1f, 0, 0.3, 0.33, [1.15, 0.55, 1.2], 6)
        .dot(0.026, 0x2b2430, -0.085, 0.37, 0.27)
        .dot(0.026, 0x2b2430, 0.085, 0.37, 0.27),
      { parent: swimmers, shadow: true },
    );
    const size = mother ? 1.45 : 0.95;
    const duck = { part, size, at: mother ? 0 : -0.28 - i * 0.5, dive: 0, hop: new Hop(1.8) };
    const target = world.tappable(part, 0.2, 0.36 * size, () => {
      if (duck.dive <= 0) duck.dive = 1;
      world.play('quack', `duck${i}`);
      part.locate(spot);
      bits.splash(spot.x, spot.y + 0.1, spot.z, 8, 2.6, 0.9);
      ripple(part.x, part.z);
    });
    guests.push(target);
    return duck;
  });
  let swum = 0;

  const frog = stage.part(
    sculpt()
      .ball(0.17, 0x58c94b, 0, 0.12, 0, [1.05, 0.75, 1.1], 8)
      .ball(0.13, 0xc9f2a5, 0, 0.09, 0.07, [1, 0.6, 1], 7)
      .ball(0.065, 0x58c94b, -0.09, 0.24, 0.07, undefined, 6)
      .ball(0.065, 0x58c94b, 0.09, 0.24, 0.07, undefined, 6)
      .dot(0.04, 0xffffff, -0.1, 0.26, 0.115)
      .dot(0.04, 0xffffff, 0.1, 0.26, 0.115)
      .dot(0.022, 0x2b2430, -0.105, 0.265, 0.145)
      .dot(0.022, 0x2b2430, 0.105, 0.265, 0.145)
      .ball(0.07, 0x3fae3a, -0.17, 0.06, -0.05, [0.8, 0.7, 1.5], 5)
      .ball(0.07, 0x3fae3a, 0.17, 0.06, -0.05, [0.8, 0.7, 1.5], 5),
    { parent: swimmers },
  );
  let pad = 0;
  const leap = { fromX: pads[0]!.x, fromZ: pads[0]!.z, t: 1 };
  frog.at(leap.fromX, 0.07, leap.fromZ).scale(1.35);
  const jump = () => {
    leap.fromX = frog.x;
    leap.fromZ = frog.z;
    pad = (pad + 1 + Math.floor(random() * 2)) % pads.length;
    leap.t = 0;
  };
  let patience = 5;
  const frogTarget = world.tappable(frog, 0.2, 0.34, () => {
    // In the middle of a jump it only croaks: it cannot turn around in the air.
    if (leap.t >= 1) jump();
    world.play('ribbit', 'frog');
  });
  guests.push(frogTarget);

  const fish = stage.part(
    sculpt()
      .ball(0.15, 0xff8c2e, 0, 0, 0, [0.6, 0.9, 1.5], 8)
      .ball(0.12, 0xffffff, 0, 0, 0.02, [0.77, 1.15, 0.4], 7)
      .cone(0.13, 0.18, 0xff8c2e, 0, 0, -0.28, [Math.PI / 2, 0, 0], 4)
      .cone(0.07, 0.14, 0xff6a1f, 0, 0.16, -0.02, [-0.4, 0, 0], 4)
      .dot(0.03, 0x2b2430, -0.075, 0.03, 0.14)
      .dot(0.03, 0x2b2430, 0.075, 0.03, 0.14),
    { parent: swimmers },
  );
  fish.visible = false;
  const arc = { x: 0, z: 0, dx: 1, dz: 0, t: 1 };
  const show = () => {
    const a = random() * Math.PI * 2;
    arc.x = Math.cos(a) * rx * 0.25 - n * rx * 0.1;
    arc.z = Math.sin(a) * rz * 0.25 + rz * 0.25;
    const b = random() * Math.PI * 2;
    arc.dx = Math.cos(b) * 0.65;
    arc.dz = Math.sin(b) * 0.4;
    arc.t = 0;
    fish.visible = true;
    fish.ry = Math.atan2(arc.dx, arc.dz);
    root.locate(spot, arc.x - arc.dx, LEVEL, arc.z - arc.dz);
    bits.splash(spot.x, spot.y, spot.z, 7, 2.2, 0.7);
    ripple(arc.x - arc.dx, arc.z - arc.dz);
  };
  let quiet = 6;
  world.tappable(pond, 0.1, Math.min(rx, rz) * 0.8, () => {
    if (frozen()) {
      root.locate(spot, 0, 0.1, 0);
      bits.splash(spot.x, spot.y, spot.z, 10, 2.2, 1.2, 0xeaf6ff);
      playGlitter('ice');
      return;
    }
    if (arc.t >= 1) show();
    else ripple(arc.x, arc.z);
    world.play('splash', 'pond');
  });

  const frozen = () => world.mood.share.winter > 0.5;
  const place = newSpot();
  return {
    update(dt, time) {
      const { winter } = world.mood.share;
      for (const guest of guests) guest.off = winter > 0.5;
      swimmers.scale(Math.max(0.001, 1 - winter));
      swimmers.y = -0.15 * winter;
      if (winter >= 1) {
        // Out of sight, as nothing of it is worth moving.
        swimmers.y = -40;
        return;
      }
      swum = (swum + dt * 0.45) % round.length;
      ducks.forEach((duck, i) => {
        const { part, size } = duck;
        round.sample(swum + duck.at, place);
        duck.hop.update(dt);
        if (duck.dive > 0) duck.dive = Math.max(0, duck.dive - dt * 0.85);
        // Head down, tail up, a wiggle, and back.
        const under =
          Math.sin(Math.min(1, (1 - duck.dive) * 1.15) * Math.PI) * (duck.dive > 0 ? 1 : 0);
        part.x = place.x;
        part.z = place.z;
        part.y = LEVEL + Math.sin(time * 2.4 + i) * 0.015 - under * 0.06;
        part.rx = under * 1.75;
        part.ry = Math.atan2(place.tx, place.tz) + Math.sin(time * 1.7 + i) * 0.08;
        part.rz = under > 0.6 ? Math.sin(time * 30) * 0.2 : Math.sin(time * 3 + i) * 0.04;
        part.scale(size);
      });
      for (const r of ripples) {
        if (r.t >= 1) {
          r.part.visible = false;
          continue;
        }
        r.t += dt * 0.9;
        r.part.visible = true;
        r.part.sx = r.part.sz = 0.15 + r.t * 0.6;
        r.part.sy = Math.max(0.01, (1 - r.t) * 0.7);
      }

      patience -= dt;
      if (patience <= 0) {
        patience = 5 + random() * 5;
        if (leap.t >= 1) jump();
      }
      const to = pads[pad]!;
      if (leap.t < 1) {
        leap.t = Math.min(1, leap.t + dt * 1.9);
        const { t } = leap;
        frog.x = leap.fromX + (to.x - leap.fromX) * t;
        frog.z = leap.fromZ + (to.z - leap.fromZ) * t;
        frog.y = 0.07 + 4 * 0.75 * t * (1 - t);
        frog.ry = Math.atan2(to.x - leap.fromX, to.z - leap.fromZ);
        frog.rx = (t - 0.5) * 0.9;
        frog.sy = 1.35 + Math.sin(t * Math.PI) * 0.3;
        if (t >= 1) ripple(frog.x, frog.z);
      } else {
        frog.rx = 0;
        frog.ry += (TO_CAMERA - root.ry - frog.ry) * (1 - Math.exp(-4 * dt));
        frog.sy = 1.35 * (1 + Math.sin(time * 3) * 0.04);
      }

      quiet -= dt;
      if (quiet <= 0) {
        quiet = 7 + random() * 6;
        if (arc.t >= 1) show();
      }
      if (arc.t < 1) {
        arc.t = Math.min(1, arc.t + dt * 1.25);
        const u = arc.t * 2 - 1;
        fish.at(arc.x + arc.dx * u, LEVEL - 0.1 + (1 - u * u) * 1.05, arc.z + arc.dz * u);
        fish.rx = u * 1.2;
        fish.scale(1.35);
        if (arc.t >= 1) {
          fish.visible = false;
          root.locate(spot, fish.x, LEVEL, fish.z);
          bits.splash(spot.x, spot.y, spot.z, 9, 2.4, 0.8);
          ripple(fish.x, fish.z);
        }
      }
    },
  };
}
