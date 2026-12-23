import { clamp, ease, easeAngle, Hop, newVector, TO_CAMERA, Wander, type World } from './common.ts';
import { sculpt } from './sculpt.ts';
import { Sleep } from './sleep.ts';
import type { Part } from './stage.ts';
import { lids, type Design } from './zooKinds.ts';
import type { HomeId, ZooPlan } from './zooPlan.ts';
import { playZoo, type ZooSound } from './zooSounds.ts';

/** Every animal, for the tests: where it is and how much room its body takes. */
export interface Resident {
  kind: string;
  id: string;
  root: Part;
  radius: number;
  home?: HomeId;
}

export interface Zoo {
  world: World;
  plan: ZooPlan;
  root: Part;
  /** Heading within the zoo that looks at the camera. */
  front: number;
  residents: Resident[];
  /** What everybody does at feeding time. */
  feasts: ((delay: number) => void)[];
  updates: ((dt: number, time: number) => void)[];
  tappable(kind: string, part: Part, height: number, radius: number, tap: () => void): void;
  splash(part: Part, x: number, y: number, z: number, count?: number, up?: number): void;
  hearts(part: Part, height: number, count?: number): void;
  puff(part: Part, x: number, y: number, z: number, size: number, color?: number): void;
}

export function openZoo(world: World, plan: ZooPlan, root: Part, feasts: Zoo['feasts'] = []): Zoo {
  const at = newVector();
  const { bits } = world;
  return {
    world,
    plan,
    root,
    front: TO_CAMERA - root.ry,
    residents: [],
    feasts,
    updates: [],
    tappable(_kind, part, height, radius, tap) {
      world.tappable(part, height, radius, tap);
    },
    splash(part, x, y, z, count = 8, up = 2.6) {
      part.locate(at, x, y, z);
      bits.splash(at.x, at.y, at.z, count, up, 0.9);
    },
    hearts(part, height, count = 1) {
      part.locate(at, 0, height, 0);
      bits.heart(at.x, at.y, at.z, count);
    },
    puff(part, x, y, z, size, color) {
      part.locate(at, x, y, z);
      bits.puff(at.x, at.y, at.z, size, color);
    },
  };
}

/** A jump, but not from up in the air: with a very busy finger it would never come down. */
export function leap(hop: Hop, strength = 1): void {
  if (hop.y < 0.25) hop.bounce(strength);
}

/** Something that goes on for a while after a tap; tapping again makes it last longer. */
export class Fun {
  /** Seconds since it started, and how long it still lasts. */
  age = 0;
  left = 0;
  /** 0 is rest and 1 is full swing, with soft ends. */
  level = 0;

  constructor(
    readonly duration: number,
    private readonly rate = 12,
  ) {}

  start(): void {
    if (this.left <= 0) this.age = 0;
    this.left = this.duration;
  }
  get on(): boolean {
    return this.left > 0;
  }
  update(dt: number): void {
    this.age += dt;
    if (this.left > 0) this.left -= dt;
    this.level = ease(this.level, this.left > 0 ? 1 : 0, this.rate, dt);
    if (this.level < 0.002 && this.left <= 0) this.level = 0;
  }
}

/** Whole turns that a tap adds to: somersaults always end the right way up. */
export class Turns {
  angle = 0;
  private goal = 0;
  constructor(private readonly speed: number) {}
  add(): void {
    // A second tap adds one more, and hammering does not pile up hours of tumbling.
    if (this.goal - this.angle < Math.PI * 2.5) this.goal += Math.PI * 2;
  }
  get on(): boolean {
    return this.goal > this.angle;
  }
  update(dt: number): number {
    if (!this.on) return (this.angle = this.goal = 0);
    // Slower near the end.
    const speed = this.speed * clamp((this.goal - this.angle) * 0.7, 0.25, 1);
    this.angle = Math.min(this.goal, this.angle + speed * dt);
    return this.angle;
  }
}

/** Rolls a part sideways around a line at height `middle`, sinking to `low` when upside down. */
export function rollOver(part: Part, middle: number, low: number, angle: number): void {
  const height = middle + ((low - middle) * (1 - Math.cos(angle))) / 2;
  part.rz = angle;
  part.x = middle * Math.sin(angle);
  part.y = height - middle * Math.cos(angle);
}

/** Stands a part up on its hind legs, whose hips are at `height` and `hind`; `angle` is how far. */
export function rearUp(part: Part, height: number, hind: number, angle: number): void {
  part.rx = -angle;
  part.y = height * (1 - Math.cos(angle)) - hind * Math.sin(angle);
  part.z = hind * (1 - Math.cos(angle)) + height * Math.sin(angle);
}

const spot = newVector();

export interface CreatureOptions {
  kind: string;
  home: HomeId;
  id?: string;
  design: Design;
  size?: number;
  speed?: number;
  rest?: number;
  /** Height of its feet; below zero for swimmers. */
  ground?: number;
  /** How long its reaction lasts. */
  fun?: number;
  sound: ZooSound;
  higher?: number;
  bounce?: number;
  /** Stays on its spot, looking at the camera and a little around. */
  settled?: boolean;
  /** Does not sleep at night. */
  awake?: boolean;
  food?: number;
  /** How far it turns away from the camera for its reaction, to be seen from the side. */
  pose?: number;
}

/** An animal that potters around in its own home and does something silly when tapped. */
export class Creature {
  readonly root: Part;
  readonly body: Part;
  readonly head: Part;
  readonly legs: Part[];
  readonly hop = new Hop(2.4);
  readonly fun: Fun;
  readonly size: number;
  readonly wander: Wander | null;
  heading: number;
  time: number;
  walking = false;
  /** Extra behavior, after the ordinary movements of this frame. */
  act: ((dt: number, time: number) => void) | null = null;
  onTap: (() => void) | null = null;
  meal = 0;
  private lid: Part | null = null;
  private blink: number;
  private readonly sleep: Sleep;
  private step = 0;
  private look = 0;
  /** Where it looks while it rests: always more or less at us, so that we see its face. */
  private side = 0;
  private readonly food: Part;
  private readonly ground: number;

  constructor(
    readonly zoo: Zoo,
    readonly options: CreatureOptions,
  ) {
    const { world, plan, root } = zoo;
    const { stage, random } = world;
    const { design, size = 1, home: homeId, settled = false } = options;
    const home = plan.homes[homeId];
    this.size = size;
    this.ground = options.ground ?? 0;
    this.fun = new Fun(options.fun ?? 1.4);
    this.root = stage.part(null, { parent: root }).at(home.x, this.ground, home.z).scale(size);
    this.body = stage.part(design.body, { parent: this.root, shadow: true });
    const [y, z] = design.neck;
    this.head = stage
      .part(design.head.parts.length ? design.head : null, {
        parent: this.body,
        shadow: size > 1.1,
      })
      .at(0, y, z);
    this.legs = design.legs.map((l) => stage.part(l.shape, { parent: this.body }).at(0, l.y, l.z));
    this.food = stage
      .part(
        sculpt()
          .dot(0.09, options.food ?? 0x5cc84f, -0.05, 0.05, 0, [1.4, 0.8, 1])
          .dot(0.08, options.food ?? 0x5cc84f, 0.07, 0.06, 0.05, [1, 0.9, 1.4]),
        { parent: this.root },
      )
      .at(0, 0.01, z + 0.32);
    this.food.visible = false;
    if (design.head.parts.length) this.addLids(this.head, design.eyes);
    this.wander = settled
      ? null
      : new Wander(home, options.speed ?? 0.4, random, options.rest ?? 4);
    this.heading = zoo.front + (settled ? 0 : random() * 1.8 - 0.9);
    if (this.wander) this.wander.heading = this.heading;
    this.time = random() * 40;
    this.sleep = new Sleep(world, options.awake);
    this.blink = random() * 4;
    zoo.residents.push({
      kind: options.kind,
      id: options.id ?? options.home,
      root: this.root,
      radius: home.radius,
      home: homeId,
    });
    zoo.tappable(options.kind, this.root, design.height, Math.max(0.35, home.radius * 0.8), () =>
      this.tap(),
    );
    zoo.updates.push((dt, time) => this.update(dt, time));
    zoo.feasts.push((delay) => {
      this.meal = 3.2 + delay;
    });
  }

  addLids(parent: Part, eyes: Design['eyes']): void {
    this.lid = this.zoo.world.stage.part(lids(eyes), { parent });
    this.lid.visible = false;
  }

  tap(): void {
    this.sleep.wake();
    this.fun.start();
    leap(this.hop, this.options.bounce ?? 0.8);
    playZoo(this.options.sound, this.options.id ?? this.options.home, this.options.higher ?? 0);
    this.onTap?.();
  }

  private update(dt: number, time: number): void {
    const { root, body, head, wander, fun, size, legs } = this;
    const { design } = this.options;
    this.time += dt;
    fun.update(dt);
    this.hop.update(dt);

    let moved = 0;
    const eating = this.meal > 0 && this.meal < 3.2;
    if (this.meal > 0) {
      const before = this.meal;
      this.meal -= dt;
      if (before > 3.2 && this.meal <= 3.2) {
        leap(this.hop, 0.7);
        this.zoo.hearts(root, design.height + 0.5);
      }
    }
    this.food.visible = eating && this.meal > 0;
    if (this.food.visible) this.food.scale(clamp(this.meal / 2.4, 0.05, 1));

    const busy = fun.level > 0.05 || this.meal > 0;
    const asleep = this.sleep.update(dt, () => root.locate(spot, 0.1, design.height + 0.35, 0.1));
    if (busy)
      this.heading = easeAngle(this.heading, this.zoo.front + (this.options.pose ?? 0), 8, dt);
    else if (asleep) this.heading = easeAngle(this.heading, this.zoo.front + this.side, 1, dt);
    else if (wander) {
      const before = wander.walked;
      wander.heading = this.heading;
      wander.update(dt);
      moved = wander.walked - before;
      this.heading = wander.heading;
      if (wander.moving) this.side = Math.sin(this.time * 5) * 0.95;
      else this.heading = easeAngle(this.heading, this.zoo.front + this.side, 2.2, dt);
      root.x = wander.x;
      root.z = wander.z;
    } else
      this.heading = easeAngle(
        this.heading,
        this.zoo.front + Math.sin(this.time * 0.37) * 0.35,
        2,
        dt,
      );
    root.ry = this.heading;
    this.hop.apply(root, this.ground, size);
    this.walking = moved > 1e-6;

    this.step = (this.step + (moved / size) * (design.stride ?? 11)) % (Math.PI * 2);
    const s = this.walking ? Math.sin(this.step) : 0;
    for (let i = 0; i < legs.length; i++) legs[i]!.rx = (i ? -1 : 1) * s * 0.5;
    body.y = this.walking ? Math.abs(Math.cos(this.step)) * 0.025 : 0;
    body.rz = s * 0.035;
    // Breathing, looking around and now and then a bite.
    body.sy = 1 + Math.sin(this.time * (asleep ? 1.4 : 2.1)) * (asleep ? 0.03 : 0.012);
    const bite = Math.sin(this.time * 0.6);
    const down =
      eating || (!this.walking && !busy && wander !== null) ? clamp((bite - 0.25) * 4, 0, 1) : 0;
    const low = eating ? 1 : down;
    this.look = ease(this.look, asleep ? 0.3 : low * design.graze, asleep ? 2 : 7, dt);
    head.rx = this.look + (low > 0.5 ? Math.sin(this.time * 9) * 0.06 : 0);
    head.ry = asleep ? 0 : Math.sin(this.time * 0.8) * 0.3 * (1 - low);

    if (this.lid) {
      this.blink -= dt;
      if (this.blink < 0) this.blink = 2.4 + ((this.time * 7.3) % 2.6);
      this.lid.visible = asleep || this.blink < 0.14;
    }
    this.act?.(dt, time);
  }
}
