import * as THREE from 'three';
import { Hop, isHidden, newVector, TO_CAMERA, type Actor, type World } from './common.ts';
import { gift } from './gifts.ts';
import type { Clearing } from './meadow.ts';
import type { Look } from './person.ts';
import { headShape, Person } from './person.ts';
import { Presents } from './presents.ts';
import { sculpt, type Sculpt } from './sculpt.ts';
import {
  playGiggle,
  playGlitter,
  playHoho,
  playHoot,
  playSleigh,
  playTrot,
} from './seasonSounds.ts';
import { halo } from './shine.ts';
import type { Part } from './stage.ts';
import { newSpot, Track } from './track.ts';
import { insidePolygon } from '../plan.ts';
import { SPOTS } from '../seasonSpots.ts';
import { BULBS } from '../tint.ts';

const EYE = 0x2b2430;
const SKIN = 0xffd9b8;
const RED = 0xe23b43;
const WHITE = 0xffffff;
const GOLD = 0xffc83d;
const spot = newVector();
const place = newSpot();

/** They all come at the same time, every winter. */
export function createHolidays(world: World, clearing?: Clearing): Actor {
  if (!world.during) return { update() {} };
  const winter = world.during('winter');
  const actors = [
    createTree,
    createSaint,
    createSteamer,
    (w: World) => createSleigh(w, clearing),
    createFrost,
  ].map((create) => create(winter));
  return {
    update(dt, time) {
      if (world.mood.share.winter > 0) for (const actor of actors) actor.update(dt, time);
    },
  };
}

/** A friendly old face with a big beard. The origin is the middle of the head, which is `r` wide. */
function oldFace(r: number, beard: number): Sculpt {
  const s = sculpt().ball(r, SKIN, 0, 0, 0, undefined, 9);
  s.ball(r * 0.86, WHITE, 0, -r * 0.62, r * 0.3, [1.08, beard, 0.72], 9);
  s.ball(r * 0.34, WHITE, -r * 0.3, -r * 0.2, r * 0.86, [1.35, 0.62, 0.7], 6);
  s.ball(r * 0.34, WHITE, r * 0.3, -r * 0.2, r * 0.86, [1.35, 0.62, 0.7], 6);
  s.ball(r * 0.17, 0xffb59a, 0, -r * 0.02, r * 1.02, undefined, 6);
  for (const side of [-1, 1]) {
    s.dot(r * 0.15, EYE, side * r * 0.36, r * 0.18, r * 0.92, [1, 1.35, 0.6]);
    s.box(r * 0.34, r * 0.12, r * 0.14, WHITE, side * r * 0.38, r * 0.46, r * 0.86);
    s.ball(r * 0.45, WHITE, side * r * 0.86, -r * 0.1, -r * 0.02, [0.55, 1.3, 1], 6);
  }
  return s;
}
/** A soft pointed hat with a white rim and a pompom. */
const softHat = (r: number, color: number): Sculpt =>
  sculpt()
    .cone(r * 0.98, r * 1.4, color, 0, r * 1.02, -r * 0.1, [-0.2, 0, 0], 9)
    .tube(r * 1.08, r * 1.12, r * 0.34, WHITE, 0, r * 0.44, 0, [-0.12, 0, 0], 10)
    .ball(r * 0.28, WHITE, 0, r * 1.72, -r * 0.26, undefined, 6);

/** The big tree on the square, with lights that take turns. */
function createTree(world: World): Actor {
  const { stage, glow, bits, layout } = world;
  const { x, y, z } = layout.sites.square;
  const root = stage.part(null).at(x + 2.05, y, z - 1.75);
  const tree = sculpt().tube(0.2, 0.22, 0.5, 0x8a5a36, 0, 0.2, 0);
  for (let i = 0; i < 5; i++) {
    const r = 1.15 - i * 0.2;
    tree.tube(r * 0.32, r, 0.85, i % 2 ? 0x37a066 : 0x2f9159, 0, 0.72 + i * 0.56, 0, undefined, 11);
    // A garland around the edge.
    tree.ring(r * 0.86, 0.03, GOLD, 0, 0.42 + i * 0.56, 0, [Math.PI / 2, 0, 0], 16);
  }
  for (let i = 0; i < 4; i++) {
    const a = 0.2 + i * 0.75;
    gift(tree, i, 0.34 - (i % 2) * 0.08, Math.sin(a) * 1.15, 0, Math.cos(a) * 1.15);
  }
  const body = stage.part(tree, { parent: root, shadow: true });
  const star = stage
    .part(
      (() => {
        const s = sculpt().ball(0.13, 0xffe27a, 0, 0, 0, [1, 1, 0.7], 7);
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2;
          s.cone(0.1, 0.26, 0xffd340, Math.sin(a) * 0.17, Math.cos(a) * 0.17, 0, [0, 0, -a], 4);
        }
        return s;
      })(),
      { parent: root },
    )
    .at(0, 3.62, 0)
    .turn(0, TO_CAMERA, 0);
  const strings = [0, 1, 2].map((k) => {
    const s = sculpt();
    for (let i = 0; i < 5; i++) {
      const n = 11 - i * 2;
      const r = (1.15 - i * 0.2) * 0.9;
      for (let j = 0; j < n; j++) {
        if ((i + j) % 3 !== k) continue;
        const a = (j / n) * Math.PI * 2 + i;
        s.ball(
          0.07,
          BULBS[(i + j) % BULBS.length]!,
          Math.sin(a) * r,
          0.48 + i * 0.56,
          Math.cos(a) * r,
          undefined,
          6,
        );
      }
    }
    return stage.part(s, { parent: root });
  });
  const lights = [0, 1, 2].map((k) =>
    glow
      .part(halo(0.95, [0xff9a5a, 0xffd257, 0xff7ab0][k], 0.5), { parent: root })
      .at(
        Math.sin(k * 2.1 + TO_CAMERA) * 0.45,
        0.9 + k * 0.85,
        Math.cos(k * 2.1 + TO_CAMERA) * 0.45,
      ),
  );
  glow.part(halo(0.8, 0xffe08a, 0.8), { parent: star });
  const hop = new Hop(1.2);
  let party = 0;
  const tap = () => {
    hop.bounce();
    party = 4;
    playGlitter('tree');
    root.locate(spot, 0, 3.5, 0);
    bits.splash(spot.x, spot.y, spot.z, 16, 2.4, 1.6, GOLD);
  };
  world.tappable(root, 0.8, 1, tap);
  world.tappable(root, 2.3, 0.9, tap);
  return {
    update(dt, time) {
      party = Math.max(0, party - dt);
      hop.update(dt);
      hop.apply(root, y);
      body.rz = party > 0 ? Math.sin(time * 14) * 0.02 : 0;
      star.ry = TO_CAMERA + (party > 0 ? time * 5 : Math.sin(time) * 0.3);
      const pace = party > 0 ? 9 : 2.4;
      strings.forEach((s, k) => {
        const on = Math.sin(time * pace + k * 2.1) > -0.2;
        s.red = s.green = s.blue = on ? 1.15 : 0.55;
        const l = lights[k]!;
        l.red = l.green = l.blue = on ? 1 : 0.35;
      });
    },
  };
}

const horseLeg = () =>
  sculpt()
    .tube(0.075, 0.055, 0.42, 0xf7f5f2, 0, -0.2, 0, undefined, 6)
    .tube(0.066, 0.08, 0.1, 0x6d6570, 0, -0.42, 0.01, undefined, 6);

/** Sinterklaas on a white horse, around the square. */
function createSaint(world: World): Actor {
  const { stage, bits, layout } = world;
  const { square } = layout.sites;
  const walk =
    layout.walkways.find((w) => insidePolygon(w.points, square.x, square.z)) ?? layout.walkways[0]!;
  const track = new Track(walk.points, true, 1.2);
  const root = stage.part(null).scale(1.12);
  const HIDE = 0xfaf8f5;
  const MANE = 0xd9d5dc;
  const back = stage
    .part(
      sculpt()
        .ball(0.27, HIDE, 0, 0, 0, [0.88, 0.92, 1.75], 10)
        .ball(0.2, HIDE, 0, 0.12, 0.38, [0.8, 1.1, 0.9], 8)
        .bar([0, 0.1, 0.4], [0, 0.42, 0.6], 0.13, HIDE, 8)
        .box(0.08, 0.42, 0.14, MANE, 0, 0.34, 0.42, [0.55, 0, 0])
        .ball(0.12, MANE, 0, -0.06, -0.5, [0.7, 2, 0.7], 7)
        // A red cloth with a gold edge below the saddle.
        .tube(0.29, 0.31, 0.44, RED, 0, 0.02, -0.02, [Math.PI / 2, 0, 0], 12, true)
        .tube(0.3, 0.32, 0.05, GOLD, 0, 0.02, 0.21, [Math.PI / 2, 0, 0], 12, true)
        .tube(0.3, 0.32, 0.05, GOLD, 0, 0.02, -0.25, [Math.PI / 2, 0, 0], 12, true),
      { parent: root, shadow: true },
    )
    .at(0, 0.72, 0);
  const head = stage
    .part(
      sculpt()
        .ball(0.16, HIDE, 0, 0.05, 0.06, [0.85, 1, 1.1], 9)
        .ball(0.115, 0xefe6e4, 0, -0.03, 0.25, [0.85, 0.85, 1.2], 8)
        .cone(0.045, 0.13, HIDE, -0.08, 0.23, 0, [0, 0, 0.2], 5)
        .cone(0.045, 0.13, HIDE, 0.08, 0.23, 0, [0, 0, -0.2], 5)
        .ball(0.08, MANE, 0, 0.19, 0.07, [0.7, 0.9, 1], 6)
        .dot(0.032, EYE, -0.115, 0.08, 0.15, [0.8, 1.3, 0.9])
        .dot(0.032, EYE, 0.115, 0.08, 0.15, [0.8, 1.3, 0.9])
        .dot(0.018, 0x8d7d80, -0.045, -0.01, 0.38)
        .dot(0.018, 0x8d7d80, 0.045, -0.01, 0.38)
        .ring(0.13, 0.016, RED, 0, -0.01, 0.17, undefined, 10),
      { parent: back },
    )
    .at(0, 0.46, 0.64);
  const legs = (
    [
      [-0.13, 0.32],
      [0.13, 0.32],
      [-0.13, -0.32],
      [0.13, -0.32],
    ] as const
  ).map(([x, z]) => stage.part(horseLeg(), { parent: back, shadow: true }).at(x, -0.2, z));

  const robe = sculpt()
    .tube(0.12, 0.24, 0.5, 0xfdfaf2, 0, 0.2, 0, undefined, 9)
    // The cape, open in front, with a gold edge.
    .tube(0.15, 0.36, 0.56, RED, 0, 0.2, -0.05, undefined, 10)
    .box(0.13, 0.5, 0.05, 0xfdfaf2, 0, 0.2, 0.24, [-0.36, 0, 0])
    .bar([-0.08, 0.44, 0.13], [-0.11, -0.04, 0.32], 0.02, GOLD, 4)
    .bar([0.08, 0.44, 0.13], [0.11, -0.04, 0.32], 0.02, GOLD, 4)
    .box(0.06, 0.3, 0.03, 0x9b5de5, 0, 0.26, 0.255, [-0.36, 0, 0]);
  const mitre = sculpt()
    .tube(0.19, 0.18, 0.09, GOLD, 0, 0.16, -0.02, undefined, 10)
    .add(coneOf(0.19, 0.42), RED, 0, 0.4, -0.02, undefined, [1, 1, 0.62])
    .box(0.045, 0.34, 0.02, GOLD, 0, 0.36, 0.1, [-0.24, 0, 0])
    .dot(0.05, GOLD, 0, 0.62, -0.02);
  const saint = stage.part(robe, { parent: back, shadow: true }).at(0, 0.3, -0.05);
  const face = stage
    .part(oldFace(0.19, 1.5).attach(mitre, 0, 0, 0), { parent: saint, shadow: true })
    .at(0, 0.62, 0.02)
    .turn(-0.3, 0, 0);
  const arm = () =>
    sculpt()
      .tube(0.06, 0.075, 0.26, RED, 0, -0.12, 0, undefined, 6)
      .ball(0.06, WHITE, 0, -0.27, 0, undefined, 6);
  const wave = stage.part(arm(), { parent: saint }).at(-0.17, 0.42, 0);
  // The staff with its golden curl.
  stage
    .part(
      arm()
        .bar([0, -0.7, 0], [0, 0.42, 0], 0.02, GOLD, 5)
        .ring(0.085, 0.022, GOLD, 0.085, 0.42, 0, undefined, 10, Math.PI * 1.5),
      { parent: saint },
    )
    .at(0.18, 0.42, 0)
    .turn(-1, 0, 0.3);

  // He drops his presents on the sidewalk behind him, where they can be seen.
  const presents = new Presents(world, 6);
  const behind = (out: THREE.Vector3) => {
    for (let k = 0; k < 14; k++) {
      track.sample((way - 1.4 - k * 0.7 + track.length) % track.length, place);
      out.set(place.x, walk.y, place.z);
      if (!isHidden(layout, out.x, out.z) && !presents.near(out.x, out.z, 0.65)) return;
    }
  };
  let way = track.length * 0.6;
  let rear = 0;
  let stride = 0;
  const hop = new Hop(2);
  const tap = () => {
    if (rear <= 0) rear = 2;
    hop.bounce(0.6);
    playTrot('amerigo');
    root.locate(spot, 0, 1.6, 0);
    // A handful of little spiced biscuits.
    bits.splash(spot.x, spot.y, spot.z, 14, 3.2, 1.8, 0xb9713a);
    bits.heart(spot.x, spot.y + 0.6, spot.z, 2);
    for (let k = 0; k < 2; k++) presents.give(spot, behind);
  };
  world.tappable(root, 0.6, 0.6, tap);
  world.tappable(root, 1.4, 0.5, tap);
  return {
    update(dt, time) {
      presents.update(dt);
      const speed = rear > 0 ? 0 : 0.55;
      way = (way + speed * dt) % track.length;
      stride += speed * dt * 7;
      track.sample(way, place);
      hop.update(dt);
      root.at(place.x, walk.y + hop.y, place.z);
      root.ry = Math.atan2(place.tx, place.tz);
      if (rear > 0) rear -= dt;
      const up = rear > 0 ? Math.sin(Math.min(1, (2 - rear) / 2) * Math.PI) : 0;
      back.rx = -up * 0.55;
      back.y = 0.72 + up * 0.16 + Math.abs(Math.sin(stride)) * 0.03;
      legs.forEach((leg, i) => {
        const swing = Math.sin(stride + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.5;
        leg.rx = speed
          ? swing
          : i < 2
            ? -0.9 * up + Math.sin(time * 14 + i * 2) * 0.35 * up
            : up * 0.5;
      });
      head.rx = Math.sin(stride) * 0.08 - up * 0.2;
      face.ry = Math.sin(time * 0.6) * 0.35;
      wave.rz = rear > 0 || Math.sin(time * 0.4) > 0.3 ? -2.5 + Math.sin(time * 9) * 0.3 : -0.35;
    },
  };
}
function coneOf(r: number, h: number) {
  return new THREE.ConeGeometry(r, h, 10);
}

/** The steamboat full of presents, in the port, between the last jetty and the beach. */
function createSteamer(world: World): Actor {
  const { stage, glow, bits } = world;
  const LEVEL = -1.12;
  const root = stage.part(null);
  const hull = sculpt();
  // A round belly, pointed in front and with a red stripe.
  const outline = (grow: number) =>
    new THREE.Shape()
      .moveTo(-0.62 * grow, -1.75)
      .lineTo(-0.72 * grow, 0.6)
      .quadraticCurveTo(-0.6 * grow, 1.7, 0, 2.35)
      .quadraticCurveTo(0.6 * grow, 1.7, 0.72 * grow, 0.6)
      .lineTo(0.62 * grow, -1.75)
      .quadraticCurveTo(0, -2.15, -0.62 * grow, -1.75);
  const slab = (grow: number, h: number, color: number, y: number) =>
    hull.add(
      new THREE.ExtrudeGeometry(outline(grow), { depth: h, bevelEnabled: false, curveSegments: 6 })
        .rotateX(-Math.PI / 2)
        .scale(1, 1, -1),
      color,
      0,
      y,
      0,
    );
  slab(0.96, 0.3, 0xc8343c, -0.12);
  slab(1.02, 0.4, 0x2f4d7d, 0.16);
  slab(1.06, 0.08, WHITE, 0.54);
  slab(0.98, 0.02, 0xd9a566, 0.62);
  hull
    .box(0.95, 0.5, 1.15, WHITE, 0, 0.88, -0.65)
    .box(1.05, 0.07, 1.3, RED, 0, 1.15, -0.65)
    .box(0.72, 0.42, 0.6, 0xffe9b8, 0, 1.36, -0.4)
    .box(0.84, 0.07, 0.74, RED, 0, 1.6, -0.4)
    .tube(0.17, 0.19, 0.75, 0xf2a52c, 0, 1.55, -1.05, undefined, 10)
    .tube(0.185, 0.185, 0.16, 0x2f3b52, 0, 1.92, -1.05, undefined, 10);
  for (const side of [-1, 1])
    for (let i = 0; i < 3; i++) {
      hull.tube(
        0.1,
        0.1,
        0.04,
        0xffd98a,
        side * 0.48,
        0.92,
        -1.02 + i * 0.36,
        [0, 0, Math.PI / 2],
        9,
      );
      hull.tube(
        0.075,
        0.075,
        0.03,
        0xffd98a,
        side * 0.735,
        0.36,
        -0.6 + i * 0.5,
        [0, 0, Math.PI / 2],
        8,
      );
    }
  hull.eyes(0.13, 1.4, -0.06, 0.18);
  // Presents piled up on the foredeck.
  let look = 0;
  for (const [x, y, z, size] of [
    [-0.32, 0.64, 0.25, 0.4],
    [0.3, 0.64, 0.3, 0.44],
    [0, 0.64, 0.72, 0.46],
    [-0.36, 0.64, 0.78, 0.3],
    [0.38, 0.64, 0.86, 0.28],
    [0, 0.64, 1.2, 0.36],
    [0.02, 1.02, 0.38, 0.36],
    [-0.14, 1.02, 0.76, 0.26],
    [0.26, 1.02, 0.56, 0.22],
    [0, 1.34, 0.44, 0.22],
    [0, 0.64, -1.55, 0.34],
  ] as const)
    gift(hull, look++, size, x, y, z);
  // Little flags from the bow over the mast to the stern.
  const mast = [0, 2.35, 0.12] as const;
  hull.bar([0, 1.6, 0.12], mast, 0.025, 0xb07a4a, 5);
  for (const [end, n] of [
    [[0, 0.75, 2.2] as const, 8],
    [[0, 0.8, -1.85] as const, 8],
  ] as const) {
    hull.bar(mast, end, 0.01, 0xffffff, 3);
    for (let i = 1; i < n; i++) {
      const t = i / n;
      hull.cone(
        0.09,
        0.16,
        BULBS[i % BULBS.length]!,
        0,
        mast[1] + (end[1] - mast[1]) * t - 0.09,
        mast[2] + (end[2] - mast[2]) * t,
        [Math.PI, 0, 0],
        3,
      );
    }
  }
  stage.part(hull, { parent: root, shadow: true });
  for (const [x, y, z, r] of [
    [0.55, 0.95, -0.65, 0.8],
    [0, 2.4, 0.12, 0.6],
    [0.7, 0.4, 0.2, 0.7],
  ] as const)
    glow.part(halo(r, 0xffb85a, 0.6), { parent: root }).at(x, y, z);
  const hop = new Hop(1.6);
  let puff = 0;
  let steam = 0;
  let sway = 0;
  const tap = () => {
    hop.bounce();
    steam = 1.6;
    sway = 1;
    world.play('toot', 'gifts');
    root.locate(spot, 0, 1.6, 0.6);
    for (let i = 0; i < 5; i++) bits.splash(spot.x, spot.y, spot.z, 4, 3.4, 1.8, BULBS[i]);
  };
  world.tappable(root, 0.8, 1, tap);
  world.tappable(root, 1.7, 0.9, tap);
  return {
    update(dt, time) {
      const drift = Math.sin(time * 0.13);
      hop.update(dt);
      sway *= Math.exp(-0.8 * dt);
      root.at(66.4 + drift * 0.3, LEVEL + Math.sin(time * 1.2) * 0.03 + hop.y, 17.2);
      root.turn(
        Math.sin(time * 0.9) * 0.02,
        Math.PI / 2,
        Math.sin(time * 1.4) * (0.025 + sway * 0.14),
      );
      steam -= dt;
      puff -= dt;
      if (puff > 0) return;
      puff = steam > 0 ? 0.12 : 0.7;
      root.locate(spot, 0, 2.05, -1.05);
      bits.puff(spot.x, spot.y, spot.z, steam > 0 ? 0.5 : 0.32, 0xffffff, 0.2);
    },
  };
}

function reindeer(red: boolean): Sculpt {
  const FUR = 0xa8703f;
  const s = sculpt()
    .ball(0.2, FUR, 0, 0, 0, [0.85, 0.9, 1.6], 9)
    .ball(0.1, 0xf4e4cd, 0, 0.06, -0.33, undefined, 6)
    .bar([0, 0.06, 0.22], [0, 0.3, 0.36], 0.085, 0xc08a58, 7)
    .ball(0.13, FUR, 0, 0.38, 0.42, [0.85, 0.9, 1.05], 8)
    .ball(0.09, 0xd9ab7c, 0, 0.33, 0.55, [0.85, 0.8, 1.15], 7)
    .ball(red ? 0.055 : 0.035, red ? 0xff3a2e : EYE, 0, 0.36, 0.665, undefined, 7)
    .dot(0.026, EYE, -0.085, 0.43, 0.51, [0.8, 1.3, 0.8])
    .dot(0.026, EYE, 0.085, 0.43, 0.51, [0.8, 1.3, 0.8])
    .tube(0.2, 0.2, 0.07, RED, 0, 0, 0.1, [Math.PI / 2, 0, 0], 10, true)
    .ring(0.11, 0.022, RED, 0, 0.22, 0.31, [1.1, 0, 0], 9)
    .dot(0.04, GOLD, 0, 0.12, 0.37);
  for (const side of [-1, 1]) {
    const horn = 0xe8cfa4;
    s.ball(0.045, FUR, side * 0.13, 0.44, 0.38, [1.4, 0.7, 0.7], 5);
    s.bar([side * 0.05, 0.48, 0.38], [side * 0.17, 0.72, 0.3], 0.018, horn, 4);
    s.bar([side * 0.17, 0.72, 0.3], [side * 0.13, 0.88, 0.38], 0.016, horn, 4);
    s.bar([side * 0.11, 0.6, 0.34], [side * 0.1, 0.7, 0.48], 0.015, horn, 4);
    s.bar([side * 0.17, 0.72, 0.3], [side * 0.27, 0.82, 0.24], 0.015, horn, 4);
  }
  return s;
}

/** Santa in his sleigh, pulled through the sky by four reindeer. */
function createSleigh(world: World, clearing?: Clearing): Actor {
  const { stage, glow, bits, random, layout } = world;
  // The sleigh itself, then two pairs; each follows the curve at its own place.
  const sleigh = stage.part(null);
  const body = sculpt()
    .box(0.8, 0.34, 1.3, RED, 0, 0.36, 0)
    .box(0.84, 0.06, 1.36, GOLD, 0, 0.53, 0)
    .box(0.8, 0.55, 0.12, RED, 0, 0.68, -0.64, [-0.2, 0, 0])
    .box(0.86, 0.06, 0.16, GOLD, 0, 0.96, -0.7, [-0.2, 0, 0])
    .tube(0.4, 0.4, 0.8, RED, 0, 0.45, 0.66, [0, 0, Math.PI / 2], 12)
    .ring(0.18, 0.04, GOLD, 0.42, 0.45, 0.66, [0, Math.PI / 2, 0], 12);
  for (const side of [-1, 1]) {
    body.bar([side * 0.36, 0.03, -0.85], [side * 0.36, 0.03, 0.95], 0.035, GOLD, 5);
    body.ring(0.16, 0.035, GOLD, side * 0.36, 0.19, 0.95, [0, Math.PI / 2, 0], 10, Math.PI * 1.3);
    for (const z of [-0.45, 0.4])
      body.bar([side * 0.36, 0.03, z], [side * 0.36, 0.24, z], 0.03, GOLD, 5);
  }
  // The sack behind the seat.
  body.ball(0.42, 0x8a5a36, 0, 0.95, -0.42, [1, 1.05, 0.75], 9);
  [
    [-0.18, 1.3, -0.42, 0.2],
    [0.16, 1.3, -0.46, 0.24],
    [0, 1.42, -0.3, 0.16],
  ].forEach(([x, y, z, size], i) => gift(body, i + 2, size!, x!, y!, z!));
  stage.part(body, { parent: sleigh, shadow: true });
  const santa = stage
    .part(
      sculpt()
        .ball(0.27, RED, 0, 0.18, 0, [1, 1, 0.9], 10)
        .tube(0.275, 0.275, 0.07, EYE, 0, 0.13, 0, undefined, 10, true)
        .box(0.1, 0.09, 0.05, GOLD, 0, 0.13, 0.26)
        .box(0.08, 0.3, 0.05, WHITE, 0, 0.27, 0.22, [-0.35, 0, 0])
        .attach(
          oldFace(0.2, 1.05).attach(softHat(0.2, RED), 0, 0, 0),
          0,
          0.57,
          0.04,
          [-0.25, 0, 0],
        ),
      { parent: sleigh, shadow: true },
    )
    .at(0, 0.62, 0.12);
  const arms = [-1, 1].map((side) =>
    stage
      .part(
        sculpt()
          .tube(0.07, 0.08, 0.26, RED, 0, -0.12, 0, undefined, 6)
          .tube(0.09, 0.09, 0.05, WHITE, 0, -0.24, 0, undefined, 7)
          .ball(0.07, 0x3a7d4f, 0, -0.3, 0, undefined, 6),
        { parent: santa },
      )
      .at(side * 0.23, 0.32, 0.04)
      .turn(-1.1, 0, side * 0.2),
  );
  const team = [0, 1, 2, 3].map((i) => {
    const front = i < 2;
    const part = stage.part(reindeer(front && i === 0), { shadow: true });
    const legs = [0.2, -0.2].map((z) =>
      stage
        .part(
          sculpt()
            .tube(0.035, 0.028, 0.3, 0x8d5a30, -0.09, -0.15, 0, undefined, 5)
            .tube(0.035, 0.028, 0.3, 0x8d5a30, 0.09, -0.15, 0, undefined, 5),
          { parent: part },
        )
        .at(0, -0.1, z),
    );
    if (i === 0) glow.part(halo(0.5, 0xff3a2e, 0.95), { parent: part }).at(0, 0.36, 0.7);
    return { part, legs, side: i % 2 ? 0.27 : -0.27, ahead: front ? 2.9 : 1.75, hop: new Hop(1.5) };
  });
  // Reins from the sleigh to the front.
  const reins = [-1, 1].map(() => stage.part(sculpt().box(0.02, 0.02, 1, 0x7a3b2e, 0, 0, 0.5)));
  glow.part(halo(1.1, 0xffc86a, 0.55), { parent: sleigh }).at(0, 0.8, 0);
  const presents = new Presents(world, 9, 0.52);
  /** On a free spot somewhere below, or else straight down. */
  const below = (out: THREE.Vector3) => {
    const { x, z } = sleigh;
    out.set(x, 0.1, z);
    for (let k = 0; k < 12; k++) {
      const reach = 1.5 + k * 0.4;
      const at = clearing?.(
        x + (random() - 0.5) * 2 * reach,
        z + (random() - 0.5) * 2 * reach,
        0.35,
        1.5,
      );
      if (!at || isHidden(layout, at.x, at.z) || presents.near(at.x, at.z, 1)) continue;
      out.set(at.x, at.y, at.z);
      return;
    }
  };

  const CENTER = { x: -3, z: -7 };
  const HIGH = 9.2;
  const at = (way: number, out: { x: number; y: number; z: number; ry: number; rx: number }) => {
    out.x = CENTER.x + Math.cos(way) * 25;
    out.z = CENTER.z + Math.sin(way) * 17;
    out.y = HIGH + Math.sin(way * 3) * 1.1;
    const dx = -Math.sin(way) * 25;
    const dz = Math.cos(way) * 17;
    out.ry = Math.atan2(dx, dz);
    out.rx = -Math.atan2(Math.cos(way * 3) * 3.3, Math.hypot(dx, dz));
    return Math.hypot(dx, dz);
  };
  const pose = { x: 0, y: 0, z: 0, ry: 0, rx: 0 };
  let way = 1.2;
  let fast = 0;
  let trail = 0;
  let cheer = 0;
  const hop = new Hop(1.8);
  const tap = () => {
    hop.bounce();
    fast = 3;
    cheer = 2.2;
    for (const deer of team) deer.hop.bounce(0.6 + random() * 0.5);
    playHoho('santa');
    playSleigh('sleigh');
    for (let i = 0; i < 3; i++) {
      presents.give(sleigh.locate(spot, (i - 1) * 0.5, 0.6, -0.9), below, 1, 1.7 + i * 0.15);
    }
  };
  world.tappable(sleigh, 0.7, 1, tap);
  for (const deer of team.slice(0, 1)) world.tappable(deer.part, 0.1, 0.9, tap);
  world.tappable(team[2]!.part, 0.1, 0.8, tap);
  return {
    update(dt, time) {
      fast = Math.max(0, fast - dt);
      cheer = Math.max(0, cheer - dt);
      const length = at(way, pose);
      way = (way + ((fast > 0 ? 4.4 : 2.3) * dt) / length) % (Math.PI * 2);
      hop.update(dt);
      sleigh.at(pose.x, pose.y + hop.y, pose.z).turn(pose.rx, pose.ry, Math.sin(time * 1.3) * 0.05);
      team.forEach(({ part, legs, side, ahead, hop }, i) => {
        at(way + ahead / length, pose);
        hop.update(dt);
        const beat = time * (fast > 0 ? 15 : 9) + i * 0.8;
        part.at(
          pose.x + Math.cos(pose.ry) * side,
          pose.y + 0.45 + Math.sin(beat) * 0.07 + hop.y,
          pose.z - Math.sin(pose.ry) * side,
        );
        part.turn(pose.rx + Math.cos(beat) * 0.08, pose.ry, 0);
        legs[0]!.rx = Math.sin(beat) * 0.8 - 0.2;
        legs[1]!.rx = -Math.sin(beat) * 0.8 + 0.2;
      });
      reins.forEach((rein, i) => {
        const side = i ? 0.2 : -0.2;
        sleigh.locate(spot, side, 0.85, 0.5);
        const { part } = team[i]!;
        const [dx, dy, dz] = [part.x - spot.x, part.y + 0.15 - spot.y, part.z - spot.z];
        const flat = Math.hypot(dx, dz);
        rein.at(spot.x, spot.y, spot.z).turn(-Math.atan2(dy, flat), Math.atan2(dx, dz), 0);
        rein.sz = Math.hypot(flat, dy);
      });
      arms[0]!.turn(
        cheer > 0 ? -0.2 : -1.1,
        0,
        cheer > 0 ? -2.5 + Math.sin(time * 16) * 0.35 : -0.2,
      );
      santa.y = 0.62 + (cheer > 0 ? Math.abs(Math.sin(time * 9)) * 0.08 : 0);
      trail -= dt;
      if (trail < 0) {
        trail = fast > 0 ? 0.05 : 0.16;
        sleigh.locate(spot, (random() - 0.5) * 0.7, 0.1, -1);
        bits.splash(spot.x, spot.y, spot.z, 1, 0.5, 0.5, 0xffe27a);
      }
      presents.update(dt);
    },
  };
}

/** Snegurochka, the granddaughter of Ded Moroz: a pale blue coat, a crown and a long blond braid. */
function createSnowMaiden(world: World, parent: Part) {
  const { stage, glow, bits, random } = world;
  const COAT = 0x9fdcff;
  const HAIR = 0xf7d774;
  const R = 0.215;
  const look: Look = {
    kid: false,
    skin: 0xffe3cf,
    hair: HAIR,
    style: 'short',
    hat: 'none',
    hatColor: COAT,
    top: COAT,
    bottom: COAT,
    dress: true,
  };
  const coat = sculpt()
    .tube(0.11, 0.27, 0.5, COAT, 0, 0.33, 0, undefined, 11)
    .tube(0.275, 0.285, 0.08, WHITE, 0, 0.09, 0, undefined, 11)
    .box(0.065, 0.42, 0.04, WHITE, 0, 0.33, 0.185, [-0.3, 0, 0])
    .tube(0.15, 0.17, 0.09, WHITE, 0, 0.56, 0, undefined, 10)
    .tube(0.175, 0.185, 0.045, 0x4593ff, 0, 0.36, 0, undefined, 10);
  for (const [dx, y] of [
    [-0.12, 0.25],
    [0.12, 0.25],
    [-0.16, 0.16],
    [0.16, 0.16],
  ] as const)
    coat.dot(0.03, WHITE, dx, y, 0.2, [1, 1, 0.5]);
  // A kokoshnik: a tall round crown that stands around the face, with pearls and a blue stone.
  const head = headShape(look, R)
    .add(
      new THREE.CylinderGeometry(R * 1.5, R * 1.5, 0.045, 18, 1, false, -1.75, 3.5).rotateX(
        -Math.PI / 2,
      ),
      0x5cb8f5,
      0,
      R * 0.35,
      -R * 0.02,
      [-0.12, 0, Math.PI],
    )
    .tube(R * 1.1, R * 1.1, 0.06, WHITE, 0, R * 0.52, 0, [-0.35, 0, 0], 11)
    .ball(0.035, 0x2f6fed, 0, R * 1.5, 0.035, [1, 1.3, 0.6], 6);
  for (let i = 0; i < 9; i++) {
    const a = -1.45 + (i / 8) * 2.9;
    head.dot(0.027, WHITE, Math.sin(a) * R * 1.42, R * 0.35 + Math.cos(a) * R * 1.42, 0.02);
  }
  coat.attach(head, 0, 0.56 + R * 0.9, 0.01, [-0.36, 0, 0]);
  // The braid hangs over her shoulder, with a bow at the end.
  for (let i = 0; i < 5; i++)
    coat.ball(
      0.058 - i * 0.004,
      HAIR,
      0.15 + i * 0.006,
      0.6 - i * 0.075,
      0.13 + i * 0.018,
      undefined,
      6,
    );
  for (const side of [-1, 1])
    coat.ball(0.04, 0x4593ff, 0.175 + side * 0.04, 0.23, 0.215, [1.1, 0.8, 0.6], 5);
  const maiden = new Person(world, look, parent, 1.28, {
    body: coat,
    leg: () => sculpt().ball(0.075, WHITE, 0, -0.2, 0.04, [0.9, 0.75, 1.4], 6),
    arm: () =>
      sculpt()
        .tube(0.048, 0.07, 0.21, COAT, 0, -0.1, 0, undefined, 6)
        .tube(0.078, 0.078, 0.045, WHITE, 0, -0.195, 0, undefined, 7)
        .ball(0.055, WHITE, 0, -0.24, 0, undefined, 6),
  });
  maiden.root.at(-0.78, 0, 0.72);
  glow.part(halo(1.1, 0xbfe6ff, 0.4), { parent }).at(-0.78, 0.6, 0.72);
  /** Seconds of dancing left: she turns around with snowflakes about her. */
  let dance = 0;
  const DANCE = 2.2;
  return {
    maiden,
    dance: () => {
      maiden.cheer();
      if (dance <= 0) dance = DANCE;
    },
    update(dt: number, time: number) {
      maiden.walk(dt, 0, TO_CAMERA + Math.sin(time * 0.5 + 2) * 0.35);
      if (dance <= 0) return;
      dance = Math.max(0, dance - dt);
      const t = 1 - dance / DANCE;
      maiden.root.ry += t * t * (3 - 2 * t) * Math.PI * 4;
      if (random() < dt * 22) {
        const a = time * 7;
        maiden.root.locate(spot, Math.sin(a) * 0.55, 0.2 + t * 0.9, Math.cos(a) * 0.55);
        bits.splash(spot.x, spot.y, spot.z, 2, 1, 0.8, WHITE);
      }
    },
  };
}

/** Where presents land, seen from him. */
const PLACES = [
  [0.5, 1.6],
  [1.6, 0.5],
  [1.35, 1.35],
  [-0.15, 1.6],
  [2.1, -0.2],
] as const;
/** Ded Moroz in his long blue coat, with his granddaughter and a snowy owl, near the church with the onion domes. */
function createFrost(world: World): Actor {
  const { stage, glow, bits, random } = world;
  const BLUE = 0x3d7de0;
  const ICE = 0xd6efff;
  const { x, z } = SPOTS.yard;
  const root = stage.part(null).at(x, 0.12, z);
  const look: Look = {
    kid: false,
    skin: SKIN,
    hair: WHITE,
    style: 'short',
    hat: 'helmet',
    hatColor: BLUE,
    top: BLUE,
    bottom: BLUE,
    dress: true,
  };
  const coat = sculpt()
    .tube(0.13, 0.27, 0.52, BLUE, 0, 0.32, 0, undefined, 10)
    .tube(0.28, 0.29, 0.09, WHITE, 0, 0.08, 0, undefined, 10)
    .box(0.075, 0.44, 0.04, WHITE, 0, 0.32, 0.2, [-0.26, 0, 0])
    .tube(0.215, 0.225, 0.055, 0xe23b43, 0, 0.3, 0, undefined, 10)
    .tube(0.17, 0.2, 0.1, WHITE, 0, 0.56, 0, undefined, 10);
  for (const [dx, y] of [
    [-0.13, 0.42],
    [0.13, 0.42],
    [-0.17, 0.18],
    [0.17, 0.18],
  ] as const)
    coat.dot(0.035, WHITE, dx, y, 0.18, [1, 1, 0.5]);
  const hat = sculpt()
    .dome(0.21, BLUE, 0, 0.09, -0.01, 0.5, [-0.1, 0, 0], 10)
    .tube(0.22, 0.225, 0.1, WHITE, 0, 0.11, 0, [-0.1, 0, 0], 10)
    .dot(0.05, ICE, 0, 0.31, 0);
  coat.attach(oldFace(0.2, 2.1).attach(hat, 0, 0, 0), 0, 0.74, 0.01, [-0.3, 0, 0]);
  const frost = new Person(world, look, root, 1.5, {
    body: coat,
    leg: () => sculpt().ball(0.085, 0xe8eef8, 0, -0.2, 0.05, [0.9, 0.7, 1.4], 6),
    arm: () =>
      sculpt()
        .tube(0.055, 0.075, 0.22, BLUE, 0, -0.1, 0, undefined, 6)
        .tube(0.085, 0.085, 0.05, WHITE, 0, -0.2, 0, undefined, 7)
        .ball(0.065, 0xe23b43, 0, -0.25, 0, undefined, 6),
  });
  // His staff stands beside him, with a star of ice on top.
  const staff = sculpt().bar([0, 0, 0], [0, 1.65, 0], 0.03, ICE, 6);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI;
    if (i < 3) staff.box(0.035, 0.44, 0.035, WHITE, 0, 1.78, 0, [0, TO_CAMERA, a * 2]);
  }
  staff.ball(0.075, 0x8fd8ff, 0, 1.78, 0, undefined, 7);
  stage.part(staff, { parent: root, shadow: true }).at(0.5, 0, 0.05);
  const star = glow.part(halo(0.8, 0x8fd8ff, 0.85), { parent: root }).at(0.5, 1.78, 0.05);
  glow.part(halo(1.6, 0x9fc8ff, 0.35), { parent: root }).at(0, 0.7, 0);

  // A red sack and a wooden sledge with presents.
  const things = sculpt()
    .ball(0.42, 0xd93a48, 0, 0.36, 0, [1, 1, 0.95], 9)
    .cone(0.2, 0.3, 0xd93a48, 0, 0.86, 0, [Math.PI, 0, 0], 8)
    .ring(0.12, 0.03, GOLD, 0, 0.74, 0, [Math.PI / 2, 0, 0], 9);
  for (const dz of [-0.2, 0.2])
    things
      .bar([0.65, 0.05, dz], [1.75, 0.05, dz], 0.03, 0xb07a4a, 5)
      .bar([1.75, 0.05, dz], [1.9, 0.25, dz], 0.03, 0xb07a4a, 5);
  for (let i = 0; i < 4; i++) things.box(0.22, 0.04, 0.5, 0xd9a566, 0.78 + i * 0.27, 0.2, 0);
  gift(things, 1, 0.32, 0.88, 0.22, 0);
  gift(things, 0, 0.36, 1.32, 0.22, 0.02);
  gift(things, 3, 0.22, 1.05, 0.5, 0);
  stage.part(things, { parent: root, shadow: true }).at(-0.95, 0, -0.55).turn(0, 0.5, 0);

  // The owl sits on a snowy trunk, and now and then flies a round.
  const post = { x: 0.95, y: 0.72, z: -0.5 };
  stage
    .part(
      sculpt()
        .tube(0.17, 0.21, 0.66, 0x9b7653, 0, 0.33, 0, undefined, 8)
        .ball(0.2, WHITE, 0, 0.65, 0, [1, 0.35, 1], 8),
      { parent: root, shadow: true },
    )
    .at(post.x, 0, post.z);
  const owl = stage
    .part(
      (() => {
        const s = sculpt()
          .ball(0.24, 0xfdfdfd, 0, 0.24, 0, [0.9, 1.12, 0.88], 10)
          .dot(0.05, 0x5b5560, -0.08, 0.01, 0.12, [1, 0.5, 1.4])
          .dot(0.05, 0x5b5560, 0.08, 0.01, 0.12, [1, 0.5, 1.4]);
        for (let i = 0; i < 7; i++)
          s.dot(
            0.022,
            0x9aa3b5,
            ((i % 3) - 1) * 0.09,
            0.14 + Math.floor(i / 3) * 0.08,
            0.2 - Math.abs((i % 3) - 1) * 0.03,
            [1.4, 0.7, 0.6],
          );
        return s;
      })(),
      { parent: root, shadow: true },
    )
    .scale(1.35);
  const owlHead = stage
    .part(
      sculpt()
        .ball(0.205, 0xffffff, 0, 0.12, 0, [1.05, 0.92, 0.95], 10)
        .ball(0.085, 0xffd23f, -0.08, 0.14, 0.145, [1, 1, 0.5], 8)
        .ball(0.085, 0xffd23f, 0.08, 0.14, 0.145, [1, 1, 0.5], 8)
        .dot(0.05, EYE, -0.08, 0.14, 0.185)
        .dot(0.05, EYE, 0.08, 0.14, 0.185)
        .dot(0.017, WHITE, -0.062, 0.16, 0.23)
        .dot(0.017, WHITE, 0.098, 0.16, 0.23)
        .cone(0.033, 0.09, 0x4a4552, 0, 0.07, 0.2, [Math.PI, 0, 0], 5),
      { parent: owl },
    )
    .at(0, 0.42, 0.02);
  const wings = [-1, 1].map((side) =>
    stage
      .part(
        sculpt()
          .ball(0.2, 0xf4f6fb, side * 0.17, 0, -0.02, [1.25, 0.16, 0.72], 8)
          .ball(0.12, 0xd5dbe8, side * 0.34, 0, -0.05, [1.2, 0.15, 0.7], 7),
        { parent: owl },
      )
      .at(side * 0.16, 0.34, 0),
  );
  let flight = 0;
  let rest = 9;
  const LAP = 5;
  const fly = () => {
    if (flight <= 0) flight = LAP;
  };
  world.tappable(owl, 0.4, 0.45, () => {
    playHoot('snowy', 3);
    owl.locate(spot, 0, 0.5, 0);
    bits.splash(spot.x, spot.y, spot.z, 8, 2, 1, WHITE);
    fly();
  });
  const snow = createSnowMaiden(world, root);
  // Presents jump out of the sack, to a place of their own in front of the two.
  const presents = new Presents(world, PLACES.length);
  const inFront = (out: THREE.Vector3, i: number) => {
    const [dx, dz] = PLACES[i]!;
    out.set(x + dx, root.y, z + dz);
  };
  const twirl = () => {
    snow.dance();
    snow.maiden.root.locate(spot, 0, 0.7, 0.2);
    presents.give(spot, inFront);
    playGiggle('snegurochka');
    playGlitter('snowflakes');
  };
  world.tappable(snow.maiden.root, 0.35, 0.36, twirl);
  world.tappable(snow.maiden.root, 0.85, 0.34, twirl);
  let magic = 0;
  const greet = () => {
    frost.cheer();
    playGlitter('frost');
    playHoho('frost', 0.8);
    magic = 2.4;
    root.locate(spot, 0.5, 1.8, 0.05);
    bits.splash(spot.x, spot.y, spot.z, 22, 3, 2, ICE);
    for (let k = 0; k < 2; k++)
      presents.give(root.locate(spot, -0.95, 0.9, -0.55), inFront, 1.8, 1);
  };
  world.tappable(root, 0.6, 0.55, greet);
  world.tappable(root, 1.3, 0.5, greet);
  return {
    update(dt, time) {
      presents.update(dt);
      frost.walk(dt, 0, TO_CAMERA + Math.sin(time * 0.4) * 0.4);
      snow.update(dt, time);
      magic = Math.max(0, magic - dt);
      star.scale(1 + Math.sin(time * 3) * 0.12 + magic * 0.5);
      if (magic > 0 && random() < dt * 14) {
        const a = random() * Math.PI * 2;
        bits.splash(x + Math.cos(a) * 1.3, 0.3, z + Math.sin(a) * 1.3, 2, 2.4, 0.4, ICE);
      }
      rest -= dt;
      if (rest < 0) {
        rest = 14 + random() * 12;
        fly();
      }
      if (flight > 0) {
        flight = Math.max(0, flight - dt);
        const t = 1 - flight / LAP;
        const up = Math.sin(t * Math.PI);
        const a = t * Math.PI * 4;
        // Two rounds above his head, from the trunk and back to it.
        const r = up * 1.7;
        const before = { x: owl.x, z: owl.z };
        owl.at(
          post.x * (1 - up) + Math.cos(a) * r,
          post.y + up * 1.9,
          post.z * (1 - up) + Math.sin(a) * r,
        );
        if (Math.hypot(owl.x - before.x, owl.z - before.z) > 1e-4)
          owl.ry = Math.atan2(owl.x - before.x, owl.z - before.z);
        owl.rx = up * 0.5;
        const flap = Math.sin(time * 15) * 0.75;
        wings.forEach((wing, i) => wing.turn(0, 0, i ? flap : -flap));
        owlHead.ry = 0;
      } else {
        owl.at(post.x, post.y, post.z).turn(0, TO_CAMERA, 0);
        // Folded along its sides.
        wings.forEach((wing, i) => wing.turn(0.15, 0, i ? -1.45 : 1.45));
        const turn = Math.sin(time * 0.5);
        owlHead.ry = Math.sign(turn) * Math.min(1.5, Math.max(0, Math.abs(turn) - 0.45) * 7);
      }
    },
  };
}
