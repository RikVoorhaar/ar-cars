import * as THREE from 'three';
import type { LifeSound } from '../../audio.ts';
import type { Season } from '../../../shared/climate.ts';
import type { Effects } from '../effects.ts';
import type { CityLayout, CrossingControl, Site, TapTarget } from '../layoutTypes.ts';
import type { Mood } from '../mood.ts';
import type { Random } from '../random.ts';
import type { Bits } from './bits.ts';
import type { Fireworks } from './night.ts';
import { sculpt } from './sculpt.ts';
import type { SharedCrossing } from './overpass.ts';
import type { Lock } from './railRun.ts';
import type { Part, Stage } from './stage.ts';

/** What every lively thing is made with. */
export interface World {
  stage: Stage;
  /** Lights that only show in the dark. Their parents may be parts of any stage. */
  glow: Stage;
  /**
   * The same world, for what is only there in one season: it has a stage of its own that is hidden
   * at other times. Null where there are no seasons.
   */
  during: ((season: Season) => World) | null;
  /** The time of day, the season and the weather. */
  mood: Mood;
  bits: Bits;
  fireworks: Fireworks;
  effects: Effects;
  layout: CityLayout;
  crossings: CrossingControl;
  /** The streets that both the railway and the S-train cross, as in the layout. */
  overpasses: readonly SharedCrossing[];
  /** How many times faster everything on rails and on water goes at this moment. */
  pace(): number;
  /** For each place where the railway and the S-train cross. */
  locks: readonly Lock[];
  random: Random;
  /** Makes something tappable; the target follows the part. */
  tappable(part: Part, height: number, radius: number, tap: () => void): TapTarget;
  play(kind: LifeSound, seed?: string): void;
}

/** `time` is seconds since the start. */
export interface Actor {
  update(dt: number, time: number): void;
}

/** Heading on the ground that faces the camera, so that a tapped face is seen. */
export const TO_CAMERA = Math.PI / 4;

export const PALETTE = {
  red: 0xf2545b,
  orange: 0xff9248,
  yellow: 0xffd23f,
  green: 0x3ddc84,
  teal: 0x1fb6a6,
  blue: 0x3d8bfd,
  purple: 0x9b5de5,
  pink: 0xff6f91,
  white: 0xffffff,
  cream: 0xfff1d6,
  wood: 0xb07a4a,
  darkWood: 0x8a5a36,
  steel: 0xb9c3cf,
  dark: 0x3a3550,
  water: 0x5cc8f2,
  foam: 0xd8f4ff,
  sand: 0xf7dfa0,
  leaf: 0x55b84d,
  darkLeaf: 0x3fa368,
  grass: 0x9fde6e,
} as const;

export const BRIGHT = [
  PALETTE.red,
  PALETTE.yellow,
  PALETTE.blue,
  PALETTE.green,
  PALETTE.purple,
  PALETTE.orange,
  PALETTE.pink,
  PALETTE.teal,
] as const;

export function pick<T>(items: readonly T[], random: Random): T {
  return items[Math.floor(random() * items.length)]!;
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Moves `from` towards `to`, faster for a higher `rate`; independent of the frame rate. */
export const ease = (from: number, to: number, rate: number, dt: number) =>
  to + (from - to) * Math.exp(-rate * dt);

/** Turns a heading towards another the short way round. */
export function easeAngle(from: number, to: number, rate: number, dt: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return from + d * (1 - Math.exp(-rate * dt));
}

export const smoothstep = (t: number) => {
  const u = clamp(t, 0, 1);
  return u * u * (3 - 2 * u);
};

/** A jump with squash and stretch. Bouncing again in the air just keeps it up there. */
export class Hop {
  y = 0;
  private speed = 0;
  private squash = 0;
  private squashSpeed = 0;

  constructor(
    private readonly up = 3,
    private readonly gravity = 13,
  ) {}

  bounce(strength = 1): void {
    this.speed = Math.max(this.speed, this.up * strength * (this.y > this.up * 0.2 ? 0.6 : 1));
    this.squashSpeed = 3;
  }

  get resting(): boolean {
    return this.y === 0 && this.speed === 0;
  }

  update(dt: number): void {
    if (this.speed !== 0 || this.y > 0) {
      this.speed -= this.gravity * dt;
      this.y += this.speed * dt;
      if (this.y <= 0) {
        this.y = 0;
        this.squashSpeed = Math.max(-5, this.speed * 1.4);
        this.speed = this.speed < -2.2 ? -this.speed * 0.3 : 0;
      }
    }
    // A stiff damped spring, in small steps so that a slow frame cannot blow it up.
    for (let left = dt; left > 1e-6; left -= 0.016) {
      const h = Math.min(0.016, left);
      this.squashSpeed += (-420 * this.squash - 17 * this.squashSpeed) * h;
      this.squash += this.squashSpeed * h;
    }
  }

  /** Vertical stretch; sideways it is the opposite. */
  get stretch(): number {
    return 1 + clamp(this.squash, -0.3, 0.3);
  }

  /** `ground` is where the part rests, `size` its normal scale. */
  apply(part: Part, ground = 0, size = 1): void {
    const s = this.stretch;
    part.y = ground + this.y;
    part.sy = size * s;
    part.sx = part.sz = size * (2 - s);
  }
}

export interface Plot {
  root: Part;
  width: number;
  depth: number;
  /** Which side of the plot, seen along its x, is towards the camera: put low things there. */
  near: 1 | -1;
}

/** The frame of a site: x along its width and z out of its open front. */
export function openPlot(world: World, site: Site): Plot {
  const root = world.stage.part(null).at(site.x, site.y, site.z).turn(0, site.turn, 0).fix();
  // Local +x is (cos, -sin) in the world, and the camera looks from (+, +).
  const near = Math.cos(site.turn) - Math.sin(site.turn) >= -1e-6 ? 1 : -1;
  return { root, width: site.width, depth: site.depth, near };
}

/** A picket fence from post to post, in one shape. */
export function fence(
  points: readonly (readonly [number, number])[],
  color: number,
  height = 0.42,
): ReturnType<typeof sculpt> {
  const s = sculpt();
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1]!;
    const [bx, bz] = points[i]!;
    const length = Math.hypot(bx - ax, bz - az);
    const turn = Math.atan2(-(bz - az), bx - ax);
    for (const h of [0.45, 0.85])
      s.box(length, 0.06, 0.04, color, (ax + bx) / 2, height * h, (az + bz) / 2, [0, turn, 0]);
    const n = Math.max(1, Math.round(length / 0.75));
    for (let k = i === 1 ? 0 : 1; k <= n; k++)
      s.box(
        0.08,
        height,
        0.08,
        color,
        ax + ((bx - ax) * k) / n,
        height / 2,
        az + ((bz - az) * k) / n,
      );
  }
  return s;
}

/** Drifts around a home spot: walks to a random place nearby, stands a while, and so on. */
export class Wander {
  x: number;
  z: number;
  heading: number;
  /** How far it walked, for the legs. */
  walked = 0;
  moving = false;
  private toX: number;
  private toZ: number;
  private wait: number;

  constructor(
    private readonly home: { x: number; z: number; rx: number; rz: number },
    private readonly speed: number,
    private readonly random: Random,
    private readonly rest = 3,
  ) {
    this.x = this.toX = home.x;
    this.z = this.toZ = home.z;
    this.heading = random() * Math.PI * 2;
    this.wait = random() * rest;
  }

  stay(seconds: number): void {
    this.wait = Math.max(this.wait, seconds);
  }

  update(dt: number): void {
    this.moving = false;
    if (this.wait > 0) {
      this.wait -= dt;
      return;
    }
    const dx = this.toX - this.x;
    const dz = this.toZ - this.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.05) {
      const a = this.random() * Math.PI * 2;
      const r = Math.sqrt(this.random());
      this.toX = this.home.x + Math.cos(a) * r * this.home.rx;
      this.toZ = this.home.z + Math.sin(a) * r * this.home.rz;
      this.wait = this.rest * (0.3 + this.random());
      return;
    }
    this.moving = true;
    this.heading = easeAngle(this.heading, Math.atan2(dx, dz), 6, dt);
    const step = Math.min(d, this.speed * dt);
    this.x += (dx / d) * step;
    this.z += (dz / d) * step;
    this.walked += step;
  }
}

export const newVector = () => new THREE.Vector3();

/** Whether a building stands between the camera and this spot on the ground. */
export function isHidden(layout: CityLayout, x: number, z: number): boolean {
  return layout.buildings.some((b) => {
    const dx = b.x - x;
    const dz = b.z - z;
    const nearer = (dx + dz) * Math.SQRT1_2;
    const aside = Math.abs(dx - dz) * Math.SQRT1_2;
    // The camera looks down at about 40 degrees.
    return nearer > 0 && nearer < b.height * 1.25 + 1.5 && aside < (b.width + b.depth) * 0.36 + 0.9;
  });
}
