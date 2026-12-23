import * as THREE from 'three';
import { SEA } from '../plan.ts';
import type { Random } from '../random.ts';
import { ease, Hop, newVector, smoothstep, TO_CAMERA, type Actor, type World } from './common.ts';
import { sculpt } from './sculpt.ts';
import { playBoom, playHoot, playSqueak, playWish } from './seasonSounds.ts';
import { beacon, halo, lantern, sparks } from './shine.ts';
import type { Part, Stage } from './stage.ts';

const PALETTES = [
  [0xff5a7a, 0xffc0d0],
  [0xffd257, 0xfff3c0],
  [0x5ac8ff, 0xe0f6ff],
  [0x6df08c, 0xeaffd0],
  [0xc58bff, 0xffd6ff],
] as const;

/** Of the lighthouse in the port. */
const LIGHTHOUSE_Z = SEA.south + 2.1;

interface Rocket {
  burst: Part;
  head: Part;
  /** Seconds since it was lit; it bursts after `RISE`. */
  age: number;
  x: number;
  z: number;
  top: number;
  size: number;
  loud: boolean;
}
const RISE = 0.9;
const BURST = 1.9;

/** Fireworks over the town. They only show in the dark. */
export class Fireworks {
  private readonly rockets: Rocket[];
  private next = 0;
  private readonly waiting: { in: number; x: number; z: number; top: number; loud: boolean }[] = [];

  constructor(
    glow: Stage,
    private readonly random: Random,
  ) {
    this.rockets = PALETTES.map((colors) => {
      const points = Array.from({ length: 46 }, (_, i) => {
        // Evenly over a ball.
        const y = 1 - (2 * (i + 0.5)) / 46;
        const a = i * 2.39996;
        const r = Math.sqrt(1 - y * y);
        return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
      });
      const burst = glow.part(sparks(points, 0.17, colors));
      const head = glow.part(halo(0.5, colors[0], 0.9));
      burst.visible = head.visible = false;
      return { burst, head, age: 99, x: 0, z: 0, top: 8, size: 3, loud: false };
    });
  }

  /** A few of them, one after the other. Only the ones that were asked for make a sound. */
  launch(x: number, z: number, top = 8, count = 3, loud = false): void {
    for (let i = 0; i < count; i++)
      this.waiting.push({
        in: i * 0.55,
        x: x + (this.random() - 0.5) * (count > 1 ? 5 : 0.5),
        z: z + (this.random() - 0.5) * (count > 1 ? 5 : 0.5),
        top: top + (this.random() - 0.5) * 2,
        loud,
      });
  }

  update(dt: number): void {
    for (let i = this.waiting.length - 1; i >= 0; i--) {
      const one = this.waiting[i]!;
      one.in -= dt;
      if (one.in > 0) continue;
      this.waiting.splice(i, 1);
      const rocket = this.rockets[this.next++ % this.rockets.length]!;
      Object.assign(rocket, one, { age: 0, size: 2.4 + this.random() * 1.3 });
    }
    for (const rocket of this.rockets) {
      const { burst, head } = rocket;
      if (rocket.age > RISE + BURST) {
        burst.visible = head.visible = false;
        continue;
      }
      const before = rocket.age;
      rocket.age += dt;
      const { age, x, z, top } = rocket;
      head.visible = age < RISE;
      burst.visible = age >= RISE;
      if (head.visible) {
        const t = age / RISE;
        head.at(x + Math.sin(age * 20) * 0.08, top * (1 - (1 - t) ** 2), z);
        continue;
      }
      if (before < RISE && rocket.loud) playBoom(String(this.next));
      const t = (age - RISE) / BURST;
      burst.at(x, top - t * t * 1.6, z).scale(rocket.size * (1 - (1 - t) ** 3) + 0.05);
      burst.ry = age * 0.3;
      const light = Math.max(0, 1 - t ** 1.6) * 1.5;
      burst.red = burst.green = burst.blue = light;
    }
  }
}

const OWLS = [
  // On the church, the castle, the school, a tower, and near the harbor.
  { x: -17.6, y: 2.68, z: -17 },
  { x: -36.4, y: 2.3, z: -18.3 },
  { x: 21.6, y: 2.95, z: -10.7 },
  { x: 24.7, y: 3.05, z: -39.2 },
  { x: 12.6, y: 2, z: 20.6 },
] as const;

function owlBody() {
  return sculpt()
    .ball(0.24, 0x9a6b42, 0, 0.24, 0, [0.9, 1.1, 0.85], 9)
    .ball(0.18, 0xe9cfa5, 0, 0.21, 0.09, [0.8, 1, 0.7], 8)
    .ball(0.13, 0x7d5433, -0.21, 0.25, -0.02, [0.45, 1.3, 0.9], 6)
    .ball(0.13, 0x7d5433, 0.21, 0.25, -0.02, [0.45, 1.3, 0.9], 6)
    .dot(0.05, 0xffa51f, -0.08, 0.01, 0.12, [1, 0.5, 1.4])
    .dot(0.05, 0xffa51f, 0.08, 0.01, 0.12, [1, 0.5, 1.4]);
}
const owlHead = () =>
  sculpt()
    .ball(0.21, 0x9a6b42, 0, 0.12, 0, [1.05, 0.9, 0.95], 9)
    .cone(0.07, 0.14, 0x7d5433, -0.14, 0.31, 0, [0, 0, 0.35], 5)
    .cone(0.07, 0.14, 0x7d5433, 0.14, 0.31, 0, [0, 0, -0.35], 5)
    .ball(0.1, 0xffe9b0, -0.085, 0.13, 0.14, [1, 1, 0.5], 8)
    .ball(0.1, 0xffe9b0, 0.085, 0.13, 0.14, [1, 1, 0.5], 8)
    .dot(0.05, 0x2b2430, -0.085, 0.13, 0.19)
    .dot(0.05, 0x2b2430, 0.085, 0.13, 0.19)
    .dot(0.018, 0xffffff, -0.07, 0.15, 0.235)
    .dot(0.018, 0xffffff, 0.1, 0.15, 0.235)
    .cone(0.035, 0.09, 0xffa51f, 0, 0.06, 0.2, [Math.PI, 0, 0], 5);

/** Owls, bats, fireflies, turning lighthouses, and now and then fireworks. */
export function createNight(world: World): Actor {
  const { stage, glow, bits, random, mood, layout, fireworks, tappable } = world;
  const spot = newVector();
  const owls = OWLS.map((home, i) => {
    const root = stage.part(null).at(home.x, home.y, home.z).turn(0, TO_CAMERA, 0);
    const body = stage.part(owlBody(), { parent: root, shadow: true });
    const head = stage.part(owlHead(), { parent: body }).at(0, 0.4, 0);
    const hop = new Hop(1.6);
    let spin = 0;
    let size = 0;
    const target = tappable(root, 0.35, 0.45, () => {
      hop.bounce();
      if (spin <= 0) spin = 1;
      playHoot(`owl${i}`, i);
      root.locate(spot, 0, 0.8, 0);
      bits.note(spot.x, spot.y, spot.z, 1);
    });
    return (dt: number, time: number) => {
      size = ease(size, mood.dark > 0.45 + i * 0.07 ? 1 : 0, 5, dt);
      root.visible = size > 0.02;
      target.off = !root.visible;
      if (!root.visible) return;
      hop.update(dt);
      hop.apply(body);
      root.scale(1.35 * size);
      // All the way around, as only owls can.
      spin = Math.max(0, spin - dt / 1.3);
      head.ry =
        smoothstep(1 - spin) * Math.PI * 2 * (spin > 0 ? 1 : 0) +
        Math.round(Math.sin(time * 0.5 + i * 2) * 1.6) * 0.4 * (spin > 0 ? 0 : 1);
    };
  });

  const bats = Array.from({ length: 6 }, (_, i) => {
    const shape = sculpt()
      .ball(0.12, 0x5a4a86, 0, 0, 0, [0.9, 0.9, 1.3], 7)
      .ball(0.095, 0x5a4a86, 0, 0.05, 0.15, undefined, 7)
      .cone(0.04, 0.1, 0x5a4a86, -0.05, 0.15, 0.14, undefined, 4)
      .cone(0.04, 0.1, 0x5a4a86, 0.05, 0.15, 0.14, undefined, 4)
      .dot(0.03, 0xffffff, -0.04, 0.07, 0.23)
      .dot(0.03, 0xffffff, 0.04, 0.07, 0.23)
      .dot(0.016, 0x2b2430, -0.04, 0.07, 0.255)
      .dot(0.016, 0x2b2430, 0.04, 0.07, 0.255);
    const root = stage.part(shape);
    const wings = [-1, 1].map((side) => {
      const wing = new THREE.Shape()
        .moveTo(0, 0.1)
        .lineTo(0.42, 0.16)
        .lineTo(0.5, -0.06)
        .lineTo(0.34, -0.02)
        .lineTo(0.2, -0.12)
        .lineTo(0, -0.08)
        .closePath();
      const g = new THREE.ShapeGeometry(wing).rotateX(Math.PI / 2);
      return stage.part(sculpt().add(side < 0 ? g.scale(-1, 1, 1) : g, 0x7363a5), {
        parent: root,
      });
    });
    const home = [
      [-22, -12],
      [-6, 0],
      [20, -16],
      [-3, -28],
      [38, 0],
      [8, 12],
    ][i]!;
    let loop = 0;
    let angle = random() * 6;
    const target = tappable(root, 0, 0.45, () => {
      if (loop <= 0) loop = 1;
      playSqueak(`bat${i}`);
      bits.heart(root.x, root.y + 0.3, root.z, 1);
    });
    return (dt: number, time: number) => {
      root.visible = mood.dark > 0.55;
      target.off = !root.visible;
      if (!root.visible) return;
      angle += dt * (loop > 0 ? 1.5 : 0.62);
      loop = Math.max(0, loop - dt / 1.1);
      const turn = (1 - loop) * Math.PI * 2;
      const rise = loop > 0 ? 1 - Math.cos(turn) : 0;
      const x = home[0]! + Math.cos(angle) * 3.6 + Math.sin(angle * 2.3) * 0.9;
      const z = home[1]! + Math.sin(angle * 1.31) * 3.2;
      root.ry = Math.atan2(x - root.x, z - root.z);
      root.at(x, 4.4 + (i % 3) * 0.9 + Math.sin(time * 2.7 + i) * 0.35 + rise, z);
      root.rx = loop > 0 ? -turn : 0;
      root.scale(1.5);
      const flap = Math.sin(time * 15 + i) * 0.75;
      wings[0]!.rz = -flap;
      wings[1]!.rz = flap;
    };
  });

  // Fireflies over the green places, on warm evenings.
  const { pond, playground, farm, square } = layout.sites;
  const meadows = [
    pond,
    playground,
    farm,
    square,
    { x: 11, z: -6 },
    { x: 3, z: 12 },
    { x: -29, z: 15 },
    { x: 21, z: 48 },
  ];
  const flies = Array.from({ length: 42 }, (_, i) => {
    const home = meadows[i % meadows.length]!;
    const part = glow.part(halo(0.2, 0xd9ff6a, 0.95));
    const [rx, rz] = [(random() - 0.5) * 6, (random() - 0.5) * 4.5];
    return (_dt: number, time: number) => {
      part.visible = mood.dark > 0.5 && mood.share.spring + mood.share.summer > 0.4;
      if (!part.visible) return;
      const t = time * 0.35 + i * 7;
      part.at(
        home.x + rx + Math.sin(t) * 0.9,
        0.7 + Math.sin(t * 2.1) * 0.35 + (i % 3) * 0.2,
        home.z + rz + Math.cos(t * 0.8) * 0.9,
      );
      // They blink, each in its own time.
      const light = Math.max(0, Math.sin(time * 1.9 + i * 2.7)) ** 0.7;
      part.red = part.green = part.blue = light;
    };
  });

  const towers = [
    { x: 2.9, y: 3.25, z: -31.2, long: 8 },
    { x: 63.6, y: SEA.level + 5.4, z: LIGHTHOUSE_Z, long: 11 },
  ];
  const beams = towers.map(({ x, y, z, long }) => {
    lantern(world, null, 1.5, 0xffe9a0).at(x, y, z);
    const both = [0, Math.PI].map((ry) => glow.part(beacon(long)).at(x, y, z).turn(0, ry, 0));
    return (_dt: number, time: number) => {
      both[0]!.ry = time * 0.7;
      both[1]!.ry = time * 0.7 + Math.PI;
      // A little downwards, onto the water.
      both[0]!.rx = both[1]!.rx = 0.16;
    };
  });

  let until = 12;
  const sites = [
    [-22, -10],
    [2, -32],
    [73, 4],
    [-22, -65],
    [40, -8],
    [-5, 2],
  ] as const;
  let turn = 0;
  // Now and then a star falls over the town, with a tail; it leaves glitter where it was tapped.
  const star = stage.part(null);
  const tail = Array.from({ length: 12 }, (_, i) =>
    glow
      .part(halo(0.62 - i * 0.042, i ? 0xffe9a8 : 0xffffff, 0.95 - i * 0.06), { parent: star })
      .at(-i * 0.42, i * 0.075, 0),
  );
  let fall = 0;
  let wait = 6;
  const wish = tappable(star, 0, 1.1, () => {
    playWish();
    for (let k = 0; k < 3; k++)
      world.effects.sparkle(spot.set(star.x + k * 0.5 - 0.5, star.y, star.z));
    bits.heart(star.x, star.y + 0.4, star.z, 4);
  });
  const starUpdate = (dt: number) => {
    if (fall > 0) fall -= dt / 3.4;
    else if (mood.dark > 0.7 && (wait -= dt) < 0) {
      wait = 14 + random() * 14;
      fall = 1;
      // Over the middle of the town, from left to right as the camera sees it.
      star.at(-24 + random() * 34, 9, -10 + random() * 26);
    }
    star.visible = fall > 0;
    wish.off = !star.visible;
    if (!star.visible) return;
    star.turn(0, TO_CAMERA, 0);
    star.x += dt * 5.2;
    star.z -= dt * 5.2;
    star.y -= dt * 1.3;
    const bright = Math.min(1, fall * 4, (1 - fall) * 6);
    for (const part of tail) part.red = part.green = part.blue = bright;
  };
  const updates = [...owls, ...bats, ...flies, ...beams, starUpdate];
  return {
    update(dt, time) {
      for (const update of updates) update(dt, time);
      fireworks.update(dt);
      if (mood.dark < 0.85) return;
      until -= dt;
      if (until > 0) return;
      until = 22 + random() * 25;
      const [x, z] = sites[turn++ % sites.length]!;
      fireworks.launch(x, z, 9, 4);
    },
  };
}
