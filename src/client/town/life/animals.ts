import type { LifeSound } from '../../audio.ts';
import { Hop, newVector, TO_CAMERA, Wander, type World } from './common.ts';
import { Sleep } from './sleep.ts';
import { sculpt, type Sculpt } from './sculpt.ts';
import type { Part } from './stage.ts';

type Pair = { shape: Sculpt; y: number; z: number };
interface Design {
  body: Sculpt;
  head: Sculpt;
  /** Where the neck is. */
  neck: readonly [number, number];
  legs: readonly Pair[];
  sound: LifeSound;
  height: number;
  /** How far the head goes down to eat, in radians. */
  graze: number;
}

const EYE = 0x2b2430;
const spot = newVector();

const legs = (color: number, x: number, r: number, h: number, hoof = color): Sculpt => {
  const s = sculpt();
  for (const side of [-1, 1]) {
    s.tube(r, r * 0.9, h, color, side * x, -h / 2, 0, undefined, 5, true);
    s.tube(r * 1.12, r * 1.2, h * 0.25, hoof, side * x, -h * 0.88, 0, undefined, 5);
  }
  return s;
};

/** Closed eyes for a head, see `face`. */
const eyesOf = new WeakMap<Sculpt, readonly [x: number, y: number, z: number, r: number]>();
function closedEyes(head: Sculpt, color: number): Sculpt {
  const [x, y, z, r] = eyesOf.get(head)!;
  const s = sculpt();
  for (const side of [-1, 1])
    s.dot(r * 1.45, color, side * x, y, z, [0.9, 1.1, 0.9]).box(
      r * 2.2,
      r * 0.5,
      r * 0.6,
      EYE,
      side * x,
      y - r * 0.2,
      z + r * 1.3,
    );
  return s;
}
const LIDS = { cow: 0xf1e4e4, pig: 0xff8fa8, sheep: 0x5a4a58, chicken: 0xffffff, dog: 0xc98a4f };

function face(s: Sculpt, x: number, y: number, z: number, r: number): Sculpt {
  eyesOf.set(s, [x, y, z, r]);
  for (const side of [-1, 1]) s.dot(r, EYE, side * x, y, z, [0.8, 1.2, 0.8]);
  return s;
}

function cow(random: () => number): Design {
  const patch = random() < 0.5 ? 0x4a3b45 : 0xb5714a;
  const body = sculpt()
    .ball(0.34, 0xffffff, 0, 0.6, 0, [0.9, 0.85, 1.55], 10)
    .ball(0.22, patch, 0.13, 0.7, 0.18, [1, 0.9, 1], 7)
    .ball(0.24, patch, -0.12, 0.68, -0.22, [1, 0.95, 1.1], 7)
    .ball(0.1, 0xffa9b8, 0, 0.32, -0.2, undefined, 6)
    .bar([0, 0.72, -0.5], [0, 0.35, -0.6], 0.025, 0xffffff, 4)
    .ball(0.06, patch, 0, 0.33, -0.6, undefined, 5);
  const head = face(
    sculpt()
      .ball(0.2, 0xffffff, 0, 0.06, 0.12, [0.95, 1, 1.05])
      .ball(0.15, 0xffb3c0, 0, -0.05, 0.28, [1.05, 0.75, 0.8])
      .ball(0.1, patch, 0.1, 0.14, 0.17, undefined, 6)
      .cone(0.04, 0.13, 0xf5e6c8, -0.12, 0.27, 0.08, [0, 0, 0.35], 5)
      .cone(0.04, 0.13, 0xf5e6c8, 0.12, 0.27, 0.08, [0, 0, -0.35], 5)
      .ball(0.08, patch, -0.22, 0.15, 0.06, [1.3, 0.6, 0.6], 5)
      .ball(0.08, patch, 0.22, 0.15, 0.06, [1.3, 0.6, 0.6], 5),
    0.09,
    0.1,
    0.3,
    0.032,
  );
  const pair = () => legs(0xffffff, 0.15, 0.07, 0.36, 0x4a3b45);
  return {
    body,
    head,
    neck: [0.74, 0.44],
    legs: [
      { shape: pair(), y: 0.37, z: 0.3 },
      { shape: pair(), y: 0.37, z: -0.3 },
    ],
    sound: 'moo',
    height: 0.6,
    graze: 0.95,
  };
}

function pig(): Design {
  const pink = 0xffa0b4;
  const body = sculpt()
    .ball(0.25, pink, 0, 0.33, 0, [0.95, 0.9, 1.35], 9)
    .ring(0.05, 0.018, 0xff8099, 0, 0.42, -0.36, [0, 0, 0], 7);
  const head = face(
    sculpt()
      .ball(0.17, pink, 0, 0.02, 0.07)
      .tube(0.08, 0.085, 0.09, 0xff7f98, 0, -0.01, 0.25, [Math.PI / 2, 0, 0], 8)
      .dot(0.02, 0xb84a63, -0.03, 0, 0.3)
      .dot(0.02, 0xb84a63, 0.03, 0, 0.3)
      .cone(0.065, 0.13, 0xff8099, -0.1, 0.17, 0.05, [0.3, 0, 0.3], 4)
      .cone(0.065, 0.13, 0xff8099, 0.1, 0.17, 0.05, [0.3, 0, -0.3], 4),
    0.075,
    0.075,
    0.205,
    0.028,
  );
  const pair = () => legs(0xff8fa6, 0.11, 0.055, 0.18, 0xd96b83);
  return {
    body,
    head,
    neck: [0.38, 0.27],
    legs: [
      { shape: pair(), y: 0.18, z: 0.17 },
      { shape: pair(), y: 0.18, z: -0.17 },
    ],
    sound: 'oink',
    height: 0.35,
    graze: 0.5,
  };
}

function sheep(): Design {
  const wool = 0xfffaf0;
  const body = sculpt().ball(0.24, wool, 0, 0.42, 0, [1, 0.95, 1.3], 8);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    body.ball(
      0.12,
      wool,
      Math.cos(a) * 0.17,
      0.46 + (i % 3) * 0.055,
      Math.sin(a) * 0.25,
      undefined,
      5,
    );
  }
  const head = face(
    sculpt()
      .ball(0.13, 0x4e4450, 0, 0, 0.08, [0.85, 1, 1.15])
      .ball(0.12, wool, 0, 0.11, 0.02, undefined, 6)
      .ball(0.06, 0x4e4450, -0.15, 0.04, 0.03, [1.4, 0.6, 0.6], 5)
      .ball(0.06, 0x4e4450, 0.15, 0.04, 0.03, [1.4, 0.6, 0.6], 5)
      .dot(0.035, 0xffffff, -0.05, 0.03, 0.195)
      .dot(0.035, 0xffffff, 0.05, 0.03, 0.195),
    0.05,
    0.03,
    0.215,
    0.021,
  );
  const pair = () => legs(0x4e4450, 0.1, 0.04, 0.24);
  return {
    body,
    head,
    neck: [0.55, 0.28],
    legs: [
      { shape: pair(), y: 0.25, z: 0.16 },
      { shape: pair(), y: 0.25, z: -0.16 },
    ],
    sound: 'baa',
    height: 0.45,
    graze: 0.9,
  };
}

function chicken(random: () => number): Design {
  const color = random() < 0.6 ? 0xffffff : 0xd98a4b;
  const body = sculpt()
    .ball(0.15, color, 0, 0.23, 0, [0.85, 0.9, 1.15], 8)
    .cone(0.1, 0.2, color, 0, 0.33, -0.17, [-0.75, 0, 0], 5)
    .ball(0.08, color, -0.12, 0.24, -0.02, [0.5, 0.8, 1.3], 5)
    .ball(0.08, color, 0.12, 0.24, -0.02, [0.5, 0.8, 1.3], 5);
  const head = face(
    sculpt()
      .ball(0.09, color, 0, 0.05, 0.02, undefined, 7)
      .cone(0.035, 0.09, 0xffa51f, 0, 0.04, 0.13, [Math.PI / 2, 0, 0], 4)
      .ball(0.035, 0xf2445b, 0, 0.15, 0.04, [0.6, 1, 1.2], 5)
      .ball(0.03, 0xf2445b, 0, 0.13, -0.02, [0.6, 1, 1.2], 5)
      .ball(0.025, 0xf2445b, 0, -0.03, 0.1, [0.7, 1.3, 0.7], 5),
    0.055,
    0.075,
    0.08,
    0.02,
  );
  const pair = sculpt();
  for (const side of [-1, 1])
    pair
      .tube(0.014, 0.014, 0.12, 0xffa51f, side * 0.05, -0.06, 0, undefined, 4)
      .box(0.05, 0.015, 0.08, 0xffa51f, side * 0.05, -0.115, 0.02);
  return {
    body,
    head,
    neck: [0.34, 0.1],
    legs: [{ shape: pair, y: 0.12, z: 0 }],
    sound: 'cluck',
    height: 0.25,
    graze: 1.2,
  };
}

function dog(random: () => number): Design {
  const color = [0xc98a4f, 0xf3e3c8, 0x6b4a36, 0xffffff][Math.floor(random() * 4)]!;
  const ear = color === 0x6b4a36 ? 0x3d2a20 : 0x8a5a36;
  const body = sculpt()
    .ball(0.13, color, 0, 0.24, 0, [0.9, 0.9, 1.6], 8)
    .bar([0, 0.3, -0.17], [0, 0.44, -0.25], 0.022, color, 4)
    .ring(0.09, 0.02, 0xf2445b, 0, 0.31, 0.15, [0.6, 0, 0], 8);
  const head = face(
    sculpt()
      .ball(0.12, color, 0, 0.04, 0.04)
      .ball(0.07, color, 0, 0, 0.15, [0.9, 0.8, 1.1], 6)
      .dot(0.03, EYE, 0, 0.03, 0.23)
      .ball(0.06, ear, -0.11, 0.05, 0.02, [0.5, 1.4, 0.9], 5)
      .ball(0.06, ear, 0.11, 0.05, 0.02, [0.5, 1.4, 0.9], 5),
    0.05,
    0.08,
    0.135,
    0.021,
  );
  const pair = () => legs(color, 0.065, 0.032, 0.16);
  return {
    body,
    head,
    neck: [0.36, 0.17],
    legs: [
      { shape: pair(), y: 0.16, z: 0.12 },
      { shape: pair(), y: 0.16, z: -0.12 },
    ],
    sound: 'woof',
    height: 0.3,
    graze: 0.2,
  };
}

const DESIGNS = { cow, pig, sheep, chicken, dog };
export type Species = keyof typeof DESIGNS;

/** An animal on legs. Whoever owns it decides where it goes. */
export class Animal {
  readonly root: Part;
  private readonly body: Part;
  private readonly head: Part;
  private readonly legs: Part[];
  readonly hop = new Hop(2.6);
  readonly design: Design;
  private stride = 0;
  private time: number;
  private excited = 0;
  private readonly sleep: Sleep;
  private readonly lids: Part;

  constructor(
    private readonly world: World,
    species: Species,
    parent: Part | null,
    readonly size: number,
    private readonly seed: string,
  ) {
    const { stage, random } = world;
    this.design = DESIGNS[species](random);
    this.root = stage.part(null, { parent });
    this.body = stage.part(this.design.body, { parent: this.root, shadow: true });
    const [y, z] = this.design.neck;
    const closed = closedEyes(this.design.head, LIDS[species]);
    this.head = stage.part(this.design.head, { parent: this.body, shadow: true }).at(0, y, z);
    this.legs = this.design.legs.map((l) =>
      stage.part(l.shape, { parent: this.root }).at(0, l.y, l.z),
    );
    this.time = random() * 30;
    this.sleep = new Sleep(world, species === 'dog');
    this.lids = stage.part(closed, { parent: this.head });
    this.lids.visible = false;
  }

  tap(): void {
    this.hop.bounce();
    this.excited = 0.9;
    this.sleep.wake();
    this.world.play(this.design.sound, this.seed);
  }

  get asleep(): boolean {
    return this.sleep.asleep;
  }

  get busy(): boolean {
    return this.excited > 0;
  }

  update(dt: number, moved: number, ground: number): void {
    this.time += dt;
    if (this.excited > 0) this.excited -= dt;
    this.hop.update(dt);
    this.hop.apply(this.root, ground, this.size);
    this.stride = (this.stride + (moved / this.size) * 13) % (Math.PI * 2);
    const walking = moved > 1e-5;
    const s = walking ? Math.sin(this.stride) : 0;
    this.legs.forEach((leg, i) => {
      leg.rx = (i ? -1 : 1) * s * 0.6;
    });
    this.body.y = walking ? Math.abs(Math.cos(this.stride)) * 0.025 : 0;
    this.body.rz = s * 0.04;
    // Now and then it has a bite of grass.
    const bite = Math.sin(this.time * 0.7);
    const down = walking || this.excited > 0 ? 0 : Math.min(1, Math.max(0, (bite - 0.1) * 4));
    const target =
      this.excited > 0
        ? -0.4 + Math.sin(this.time * 24) * 0.12
        : down * this.design.graze + (down > 0.5 ? Math.sin(this.time * 9) * 0.07 : 0);
    const asleep = this.sleep.update(dt, () =>
      this.root.locate(spot, 0.1, this.design.height + 0.45, 0.2),
    );
    this.lids.visible = asleep;
    if (asleep) {
      // The head hangs down a little, and it breathes slowly.
      this.head.rx += (0.45 - this.head.rx) * (1 - Math.exp(-3 * dt));
      this.head.ry = 0;
      this.body.sy = 1 + Math.sin(this.time * 1.5) * 0.03;
      return;
    }
    this.body.sy = 1;
    this.head.rx += (target - this.head.rx) * (1 - Math.exp(-9 * dt));
    this.head.ry = down ? 0 : Math.sin(this.time * 0.9) * 0.3;
  }
}

/** An animal that potters around in its own corner. */
export function grazing(
  world: World,
  species: Species,
  parent: Part,
  size: number,
  home: { x: number; z: number; rx: number; rz: number },
  seed: string,
): (dt: number) => void {
  const animal = new Animal(world, species, parent, size, seed);
  const wander = new Wander(home, species === 'chicken' ? 0.7 : 0.4, world.random, 4);
  world.tappable(animal.root, animal.design.height, 0.42 * size + 0.12, () => {
    animal.tap();
    wander.stay(1.2);
  });
  return (dt) => {
    const before = wander.walked;
    if (!animal.busy && !animal.asleep) wander.update(dt);
    const { root } = animal;
    root.x = wander.x;
    root.z = wander.z;
    root.ry = animal.busy ? TO_CAMERA - parent.ry : wander.heading;
    animal.update(dt, wander.walked - before, 0);
  };
}
