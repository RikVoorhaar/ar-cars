import * as THREE from 'three';
import { BRIGHT, pick, TO_CAMERA } from './common.ts';
import type { Random } from '../random.ts';
import { sculpt, type Sculpt } from './sculpt.ts';
import type { Part, Stage } from './stage.ts';

interface Bit {
  part: Part;
  age: number;
  life: number;
  size: number;
  /** Growth over its life: smoke swells, hearts do not. */
  grow: number;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  sway: number;
}

class Pool {
  readonly items: Bit[] = [];
  private next = 0;

  constructor(stage: Stage, shape: () => Sculpt, count: number, flat: boolean) {
    for (let i = 0; i < count; i++) {
      const part = stage.part(shape());
      if (flat) part.turn(-0.5, TO_CAMERA, 0);
      part.visible = false;
      this.items.push({
        part,
        age: 1,
        life: 0,
        size: 1,
        grow: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        gravity: 0,
        sway: 0,
      });
    }
  }

  /** The oldest one, ready to be used again. */
  take(x: number, y: number, z: number): Bit {
    const bit = this.items[this.next]!;
    this.next = (this.next + 1) % this.items.length;
    bit.part.at(x, y, z).scale(0.001);
    bit.part.visible = true;
    bit.age = 0;
    bit.gravity = bit.sway = 0;
    return bit;
  }

  update(dt: number): void {
    for (let i = 0; i < this.items.length; i++) {
      const bit = this.items[i]!;
      if (bit.age >= bit.life) continue;
      bit.age += dt;
      const { part } = bit;
      if (bit.age >= bit.life) {
        part.visible = false;
        continue;
      }
      const t = bit.age / bit.life;
      bit.vy -= bit.gravity * dt;
      part.x += bit.vx * dt;
      part.y += bit.vy * dt;
      part.z += bit.vz * dt;
      if (bit.sway) part.rz = Math.sin(bit.age * 6 + i) * bit.sway;
      part.scale(
        Math.max(
          0.001,
          bit.size * Math.min(1, t * 7) * Math.min(1, (1 - t) * 3) * (1 + bit.grow * t),
        ),
      );
    }
  }
}

function heartShape(): Sculpt {
  const heart = new THREE.Shape()
    .moveTo(0, -0.42)
    .bezierCurveTo(-0.75, 0.1, -0.45, 0.55, 0, 0.22)
    .bezierCurveTo(0.45, 0.55, 0.75, 0.1, 0, -0.42);
  return sculpt().add(
    new THREE.ExtrudeGeometry(heart, { depth: 0.16, bevelEnabled: false, curveSegments: 5 }),
    0xffffff,
  );
}

const noteShape = () =>
  sculpt()
    .ball(0.17, 0xffffff, -0.12, -0.3, 0, [1.2, 0.9, 0.6], 6)
    .box(0.07, 0.75, 0.07, 0xffffff, 0.06, 0.05, 0)
    .box(0.3, 0.12, 0.07, 0xffffff, 0.18, 0.36, 0, [0, 0, -0.5]);

const zShape = () =>
  sculpt()
    .box(0.5, 0.12, 0.08, 0xffffff, 0, 0.24, 0)
    .box(0.5, 0.12, 0.08, 0xffffff, 0, -0.24, 0)
    .box(0.58, 0.12, 0.08, 0xffffff, 0, 0, 0, [0, 0, 0.79]);

const SOAP = [0xffffff, 0xd3f1ff, 0xa9e4ff, 0xffd6ec, 0xe3d4ff, 0xd2fbe4] as const;

/** Hearts, music notes, smoke, soap and water: small pools that never run out. */
export class Bits {
  private readonly hearts: Pool;
  private readonly notes: Pool;
  private readonly letters: Pool;
  private readonly puffs: Pool;
  private readonly drops: Pool;
  private readonly bubbles: Pool;

  constructor(
    stage: Stage,
    private readonly random: Random,
  ) {
    this.hearts = new Pool(stage, heartShape, 18, true);
    this.notes = new Pool(stage, noteShape, 16, true);
    this.letters = new Pool(stage, zShape, 26, true);
    this.puffs = new Pool(
      stage,
      () => sculpt().ball(0.5, 0xffffff, 0, 0, 0, undefined, 6),
      90,
      false,
    );
    this.drops = new Pool(stage, () => sculpt().dot(0.5, 0xffffff), 200, false);
    this.bubbles = new Pool(
      stage,
      () => sculpt().ball(0.5, 0xffffff, 0, 0, 0, undefined, 6),
      260,
      false,
    );
  }

  heart(x: number, y: number, z: number, count = 1): void {
    for (let i = 0; i < count; i++) {
      const bit = this.hearts.take(x, y, z);
      bit.part.tint(i % 2 ? 0xff6f91 : 0xf2445b, 1.15);
      bit.life = 1.1 + this.random() * 0.4;
      bit.size = 0.42 + this.random() * 0.14;
      bit.grow = 0;
      bit.vx = (this.random() - 0.5) * 1.1;
      bit.vz = (this.random() - 0.5) * 1.1;
      bit.vy = 1.3 + this.random() * 0.6;
      bit.sway = 0.35;
    }
  }

  note(x: number, y: number, z: number, count = 1): void {
    for (let i = 0; i < count; i++) {
      const bit = this.notes.take(x, y, z);
      bit.part.tint(pick(BRIGHT, this.random), 1.1);
      bit.life = 1.3 + this.random() * 0.4;
      bit.size = 0.55;
      bit.grow = 0;
      bit.vx = (this.random() - 0.5) * 1.6;
      bit.vz = (this.random() - 0.5) * 1.6;
      bit.vy = 1.2 + this.random() * 0.7;
      bit.sway = 0.4;
    }
  }

  /** A letter Z from somebody who sleeps. */
  zzz(x: number, y: number, z: number): void {
    const bit = this.letters.take(x, y, z);
    bit.part.tint(0xdfe8ff, 1.6);
    bit.life = 2.4;
    bit.size = 0.24;
    bit.grow = 1;
    bit.vx = 0.16;
    bit.vz = -0.16;
    bit.vy = 0.42;
    bit.sway = 0.25;
  }

  puff(x: number, y: number, z: number, size = 0.4, color = 0xffffff, spread = 0.3): void {
    const bit = this.puffs.take(x, y, z);
    bit.part.tint(color);
    bit.life = 1.2 + this.random() * 0.5;
    bit.size = size * (0.8 + this.random() * 0.4);
    bit.grow = 1.3;
    bit.vx = (this.random() - 0.5) * spread * 2;
    bit.vz = (this.random() - 0.5) * spread * 2;
    bit.vy = 0.9 + this.random() * 0.4;
  }

  splash(x: number, y: number, z: number, count = 12, up = 3, out = 1.2, color = 0x9fe2ff): void {
    for (let i = 0; i < count; i++) {
      const bit = this.drops.take(x, y, z);
      const a = this.random() * Math.PI * 2;
      const r = out * (0.3 + this.random() * 0.7);
      bit.part.tint(i % 3 ? color : 0xffffff, 1.1);
      bit.life = 0.55 + (up / 9.8) * 1.6 * (0.7 + this.random() * 0.3);
      bit.size = 0.16 + this.random() * 0.14;
      bit.grow = 0;
      bit.vx = Math.cos(a) * r;
      bit.vz = Math.sin(a) * r;
      bit.vy = up * (0.6 + this.random() * 0.5);
      bit.gravity = 8;
    }
  }

  /** A soap bubble that floats up; `vx` and `vz` are the wind. */
  bubble(x: number, y: number, z: number, vx = 0, vz = 0): void {
    const bit = this.bubbles.take(x, y, z);
    bit.part.tint(pick(SOAP, this.random), 1.1);
    bit.life = 1.6 + this.random() * 1.6;
    bit.size = 0.15 + this.random() ** 2 * 0.42;
    bit.grow = 0.4;
    bit.vx = vx + (this.random() - 0.5) * 1.3;
    bit.vz = vz + (this.random() - 0.5) * 1.3;
    bit.vy = 0.5 + this.random() * 0.9;
  }

  update(dt: number): void {
    this.bubbles.update(dt);
    this.hearts.update(dt);
    this.notes.update(dt);
    this.letters.update(dt);
    this.puffs.update(dt);
    this.drops.update(dt);
  }
}
