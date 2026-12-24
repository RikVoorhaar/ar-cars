import * as THREE from 'three';
import type { Random } from '../random.ts';
import { BRIGHT, ease, easeAngle, Hop, pick, TO_CAMERA, type World } from './common.ts';
import { dress } from './outfits.ts';
import { sculpt, type Sculpt } from './sculpt.ts';
import type { Part } from './stage.ts';

const SKIN = [0xffd9b8, 0xf6c39a, 0xe0a071, 0xb97a4c, 0x93593a, 0x7b4a30] as const;
const HAIR = [0x3b2a20, 0x6b4226, 0xb5652b, 0xf2c14e, 0x222230, 0xd9573b, 0xe8e6e6] as const;
const TROUSERS = [0x3d5a98, 0x4a4e69, 0x8d6e53, 0x2f8f83, 0x7a4fa3, 0xf0ead8] as const;
const STYLES = ['short', 'long', 'bun', 'tails', 'curls', 'short'] as const;
/** Warm hats and sun hats come with the seasons, see outfits.ts. */
const HATS = ['none', 'none', 'none', 'cap', 'none', 'cap'] as const;

export interface Look {
  kid: boolean;
  skin: number;
  hair: number;
  style: (typeof STYLES)[number];
  hat: (typeof HATS)[number] | 'helmet' | 'sun';
  hatColor: number;
  top: number;
  bottom: number;
  dress: boolean;
}

export function randomLook(random: Random, kid: boolean): Look {
  const top = pick(BRIGHT, random);
  return {
    kid,
    skin: pick(SKIN, random),
    hair: pick(kid ? HAIR.slice(0, -1) : HAIR, random),
    style: pick(STYLES, random),
    hat: pick(HATS, random),
    hatColor: pick(
      BRIGHT.filter((c) => c !== top),
      random,
    ),
    top,
    bottom: pick(TROUSERS, random),
    dress: random() < 0.3,
  };
}

/** Other shapes than those of ordinary people. Heights are those of a grown-up. */
export interface Costume {
  body: Sculpt;
  leg(): Sculpt;
  arm(): Sculpt;
}

/** Where legs and arms are attached, for a grown-up; the origin is between the feet. */
const HIP = 0.25;
const SHOULDER = 0.55;

function bodyShape(look: Look) {
  const s = sculpt();
  if (look.dress) s.tube(0.1, 0.22, 0.36, look.top, 0, 0.4, 0, undefined, 8, true);
  else {
    s.tube(0.105, 0.155, 0.32, look.top, 0, 0.43, 0, undefined, 8, true);
    s.tube(0.158, 0.13, 0.1, look.bottom, 0, 0.235, 0, undefined, 7, true);
  }
  // Heads are big, and even bigger on kids. They look up a little, so that we see their faces.
  const r = look.kid ? 0.24 : 0.2;
  return s.attach(headShape(look, r), 0, 0.555 + r * 0.92, 0, [-0.42, 0, 0]);
}

export function headShape(look: Look, r: number) {
  const s = sculpt().ball(r, look.skin, 0, 0, 0, undefined, 9);
  for (const side of [-1, 1]) {
    s.dot(r * 0.17, 0x2b2430, side * r * 0.37, r * 0.02, r * 0.93, [1, 1.35, 0.6]);
    s.dot(r * 0.19, 0xff9d9d, side * r * 0.62, -r * 0.3, r * 0.74, [1, 0.7, 0.6]);
  }
  s.add(
    new THREE.TorusGeometry(r * 0.24, r * 0.06, 3, 5, Math.PI),
    0x9c3b3b,
    0,
    -r * 0.24,
    r * 0.93,
    [0.2, 0, Math.PI],
  );

  // Below a hat the hair is a little smaller, or it would stick through.
  const hair = look.hat === 'none' ? r * 1.1 : r * 1.03;
  s.dome(hair, look.hair, 0, r * 0.05, -r * 0.07, 0.46, [-0.45, 0, 0], 9);
  if (look.style === 'long') s.ball(r, look.hair, 0, -r * 0.5, -r * 0.55, [0.98, 1.05, 0.55], 7);
  if (look.style === 'bun' && look.hat === 'none')
    s.ball(r * 0.42, look.hair, 0, r * 1.15, -r * 0.45, undefined, 6);
  if (look.style === 'tails')
    for (const side of [-1, 1])
      s.ball(r * 0.36, look.hair, side * r * 1.18, -r * 0.05, -r * 0.2, [0.8, 1.3, 0.8], 5);
  if (look.style === 'curls' && look.hat === 'none')
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      s.ball(
        r * 0.45,
        look.hair,
        Math.sin(a) * r * 0.75,
        r * 0.62 - Math.cos(a) * r * 0.1,
        Math.cos(a) * r * 0.5 - r * 0.32,
        undefined,
        5,
      );
    }
  const { hatColor } = look;
  if (look.hat === 'cap') {
    s.dome(r * 1.22, hatColor, 0, r * 0.2, -r * 0.06, 0.48, [-0.42, 0, 0]);
    s.tube(r * 0.62, r * 0.62, r * 0.1, hatColor, 0, r * 0.72, r * 0.85, [-0.25, 0, 0], 8);
  } else if (look.hat === 'helmet') {
    s.dome(r * 1.2, hatColor, 0, r * 0.22, -r * 0.05, 0.5, [-0.35, 0, 0]);
    s.tube(r * 1.32, r * 1.32, r * 0.1, hatColor, 0, r * 0.26, -r * 0.05, [-0.35, 0, 0], 9);
  } else if (look.hat === 'sun') {
    s.tube(r * 1.5, r * 1.55, r * 0.1, 0xffe08a, 0, r * 0.5, -r * 0.3, [-0.5, 0, 0], 10);
    s.dome(r * 1.08, 0xffe08a, 0, r * 0.5, -r * 0.3, 0.5, [-0.5, 0, 0]);
    s.tube(r * 1.12, r * 1.12, r * 0.2, hatColor, 0, r * 0.6, -r * 0.35, [-0.5, 0, 0], 8, true);
  }
  return s;
}

const legShape = (look: Look) =>
  sculpt()
    .tube(0.062, 0.055, 0.22, look.dress ? look.skin : look.bottom, 0, -0.11, 0, undefined, 5, true)
    .ball(0.075, 0x4b3f56, 0, -0.205, 0.025, [0.95, 0.6, 1.35], 5);

const armShape = (look: Look) =>
  sculpt()
    .tube(0.05, 0.045, 0.2, look.top, 0, -0.1, 0, undefined, 5, true)
    .ball(0.058, look.skin, 0, -0.22, 0, undefined, 4);

const CHEER = 1.5;

/** A little round toy person of about 0.95 tall. */
export class Person {
  /** On the ground between the feet, looking along +z. Move and turn this one. */
  readonly root: Part;
  readonly body: Part;
  readonly legs: [Part, Part];
  readonly arms: [Part, Part];
  readonly size: number;
  readonly hop = new Hop(2.9);
  /** Seconds of waving left. */
  cheering = 0;
  /** Where the root is put when not hopping. */
  ground = 0;
  /** 0 when it is inside for the night. */
  presence = 1;
  heading = 0;
  /** The heading, within its parent, that looks at the camera. */
  private readonly front: number;
  private swing = 0;
  private stride = 0;
  private time: number;

  constructor(
    world: World,
    readonly look: Look,
    parent: Part | null = null,
    size = 1,
    costume?: Costume,
  ) {
    const shapes = costume ?? {
      body: bodyShape(look),
      leg: () => legShape(look),
      arm: () => armShape(look),
    };
    const { stage } = world;
    let front = TO_CAMERA;
    for (let p = parent; p; p = p.parent) front -= p.ry;
    this.front = front;
    this.size = size * (look.kid ? 0.76 : 1);
    this.root = stage.part(null, { parent }).scale(this.size);
    this.body = stage.part(shapes.body, { parent: this.root, shadow: true });
    const limb = (shape: ReturnType<typeof sculpt>, x: number, y: number) =>
      stage.part(shape, { parent: this.body }).at(x, y, 0);
    this.legs = [limb(shapes.leg(), -0.075, HIP), limb(shapes.leg(), 0.075, HIP)];
    this.arms = [limb(shapes.arm(), -0.135, SHOULDER), limb(shapes.arm(), 0.135, SHOULDER)];
    this.time = world.random() * 20;
    if (!costume) dress(world, this.body, look);
  }

  cheer(): void {
    this.cheering = CHEER;
    // Someone who is tapped nonstop keeps hopping instead of climbing into the sky.
    if (this.hop.y < 0.25) this.hop.bounce();
  }

  /** Strolls when `moved` is above zero; `heading` is where it wants to look. */
  walk(dt: number, moved: number, heading: number, lift = 0): void {
    this.time += dt;
    this.hop.update(dt);
    const waving = this.cheering > 0;
    if (waving) this.cheering -= dt;
    this.heading = easeAngle(this.heading, waving ? this.front : heading, waving ? 11 : 7, dt);
    this.root.ry = this.heading;
    this.hop.apply(this.root, this.ground + lift, this.size * this.presence);
    this.root.visible = this.presence > 0.02;

    this.stride = (this.stride + (moved / this.size) * 8.5) % (Math.PI * 2);
    this.swing = ease(this.swing, moved > 1e-5 && !waving ? 1 : 0, 10, dt);
    const s = Math.sin(this.stride) * this.swing;
    this.legs[0].rx = s * 0.75;
    this.legs[1].rx = -s * 0.75;
    this.body.y = Math.abs(Math.cos(this.stride)) * 0.055 * this.swing;
    this.body.rz = s * 0.07;
    this.body.rx = 0.05 * this.swing;
    this.wave(waving, s);
  }

  /** Sits with the legs forward; the seat is at the height of the root plus a hip. */
  sit(dt: number, armsUp = false): void {
    this.time += dt;
    if (this.cheering > 0) this.cheering -= dt;
    this.legs[0].rx = this.legs[1].rx = -1.35;
    this.wave(armsUp || this.cheering > 0, 0);
  }

  private wave(up: boolean, s: number): void {
    const [left, right] = this.arms;
    if (up) {
      const w = Math.sin(this.time * 17) * 0.35;
      left.turn(0, 0, -2.5 + w);
      right.turn(0, 0, 2.5 + w);
    } else {
      left.turn(-s * 0.8, 0, -0.42);
      right.turn(s * 0.8, 0, 0.42);
    }
  }
}
