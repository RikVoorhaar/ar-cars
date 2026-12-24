import * as THREE from 'three';
import { CRITTERS, FAMILY_OF, kindsOf, type CritterLook, type Family } from './critterLooks.ts';
import type { SolidPoint, TapTarget } from './layoutTypes.ts';
import { sculpt, type Sculpt } from './life/sculpt.ts';
import { Stage, type Part } from './life/stage.ts';
import { Mood } from './mood.ts';

/** How many hide at once, and how many make a full collection. */
const HIDING = 9;
export const COLLECTION = 10;
/** A full collection makes all cars race around this long, in seconds. */
export const CELEBRATION = 10;
/** One that was found hides somewhere else after this many seconds. */
const BACK_AFTER = 4;
/** New ones hide at least this far from the others and from where the last one was found. */
const APART = 9;
const FLY_AWAY = 1.6;
/** When the season changes, the animals of the last one leave one after the other. */
const LEAVE = 0.6;
const SIZE = 0.85;
/** For a finger: more than what one sees. */
const RADIUS = 0.7;
const DARK = 0x3a2b4d;

/** One look at one hiding place. `wings` are the parts that flap. */
interface Body {
  kind: number;
  part: Part;
  wings: Part[];
}
interface Critter {
  perch: number;
  body: Body;
  bodies: Record<Family, Body[]>;
  root: Part;
  turn: number;
  phase: number;
  /** Seconds since it was found, or -1 while it hides. */
  gone: number;
  /** Seconds since its season was over, or -1. */
  leaving: number;
  /** Seconds since it settled here. */
  here: number;
  target: TapTarget;
}

/**
 * Animals that hide on perches all over the city, of another family in each season. Finding one
 * makes it leave, and another one hides somewhere else, so there is always something to look for.
 */
export class Critters {
  readonly object: THREE.Object3D;
  readonly targets: TapTarget[];
  private readonly all: Critter[] = [];
  private readonly stage: Stage;
  private time = 0;

  constructor(
    private readonly perches: readonly SolidPoint[],
    /** Called with where it was and what it is, an index into CRITTERS. */
    private readonly onFound: (at: THREE.Vector3, kind: number) => void,
    private readonly mood = new Mood(),
    private readonly random: () => number = Math.random,
  ) {
    this.stage = new Stage(mood.uniforms);
    this.object = this.stage.object;
    const count = Math.min(HIDING, Math.floor(perches.length / 2));
    for (let i = 0; i < count; i++) {
      const root = this.stage.part(null);
      const bodies = {} as Record<Family, Body[]>;
      // Two looks of each family for each of them, so that all looks come by.
      for (const family of Object.values(FAMILY_OF)) {
        const kinds = kindsOf(family);
        bodies[family] = [i * 2, i * 2 + 1].map((n) => this.build(kinds[n % kinds.length]!, root));
      }
      const critter: Critter = {
        perch: -1,
        body: bodies.butterfly[0]!,
        bodies,
        root,
        turn: 0,
        phase: random() * 10,
        gone: -1,
        leaving: -1,
        here: 10,
        target: { position: new THREE.Vector3(), radius: RADIUS, tap: () => this.find(i) },
      };
      this.all.push(critter);
      this.hide(i, null);
      critter.here = 10; // these have been sitting here all along
    }
    this.targets = this.all.map((c) => c.target);
    this.stage.build();
  }

  /** The nearest one still hiding, for a hint. */
  nearest(x: number, z: number): THREE.Vector3 | null {
    let best: THREE.Vector3 | null = null;
    let distance = Infinity;
    for (const { gone, leaving, target } of this.all) {
      const d = Math.hypot(target.position.x - x, target.position.z - z);
      if (gone >= 0 || leaving >= 0 || d >= distance) continue;
      distance = d;
      best = target.position;
    }
    return best;
  }

  update(dt: number): void {
    this.time += dt;
    const family = FAMILY_OF[this.mood.season];
    this.all.forEach((c, i) => {
      if (c.gone >= 0) {
        c.gone += dt;
        if (c.gone > BACK_AFTER) this.hide(i, c.target.position.clone());
      } else if (c.leaving >= 0) {
        c.leaving += dt;
        if (c.leaving > LEAVE) this.hide(i, null);
      } else {
        c.here += dt;
        if (CRITTERS[c.body.kind]!.family !== family && this.random() < dt * 1.2) c.leaving = 0;
      }
      this.pose(c);
    });
    this.stage.update();
  }

  dispose(): void {
    this.stage.dispose();
  }

  private find(i: number): void {
    const c = this.all[i]!;
    if (c.gone >= 0) return;
    c.gone = 0;
    c.leaving = -1;
    c.target.radius = -1000; // out of reach until it hides again
    this.onFound(c.target.position.clone(), c.body.kind);
  }

  private hide(i: number, from: THREE.Vector3 | null): void {
    const c = this.all[i]!;
    const taken = this.all.filter((other) => other !== c && other.perch >= 0);
    const free = this.perches
      .map((_, index) => index)
      .filter((index) => index !== c.perch && !taken.some((other) => other.perch === index));
    const apart = free.filter((index) => {
      const p = this.perches[index]!;
      return [from, ...taken.map((other) => other.target.position)].every(
        (q) => !q || Math.hypot(q.x - p.x, q.z - p.z) > APART,
      );
    });
    const choice = apart.length > 0 ? apart : free;
    c.perch = choice[Math.floor(this.random() * choice.length)] ?? c.perch;
    const { x, y, z } = this.perches[c.perch]!;
    c.target.position.set(x, y + 0.2, z);
    c.target.radius = RADIUS;
    const looks = c.bodies[FAMILY_OF[this.mood.season]];
    c.body = looks[Math.floor(this.random() * looks.length)]!;
    for (const body of Object.values(c.bodies).flat()) body.part.visible = body === c.body;
    // Roughly facing the camera, so that a face or open wings are seen.
    c.turn = Math.PI / 4 + (this.random() - 0.5) * 1.6;
    c.gone = c.leaving = -1;
    c.here = 0;
  }

  private pose(c: Critter): void {
    const { root, body, gone, leaving, target } = c;
    const { family } = CRITTERS[body.kind]!;
    const t = this.time + c.phase;
    const { position } = target;
    root.at(position.x, position.y, position.z).turn(0, c.turn, 0);
    let scale = SIZE * Math.min(1, c.here / 0.6);
    if (leaving >= 0) scale *= Math.max(0, 1 - leaving / LEAVE);
    let flap: number;
    // Mostly quiet, with a quick flutter now and then that gives it away.
    const flutter = t % 5.5 < 0.7 ? Math.sin(((t % 5.5) / 0.7) * Math.PI) : 0;
    if (gone >= 0) {
      const g = gone;
      flap = 0.2 + 1.1 * Math.abs(Math.sin(g * 22));
      scale = SIZE * 1.4 * Math.max(0, 1 - Math.max(0, g - FLY_AWAY + 0.5) / 0.5);
      if (family === 'frog') {
        // Off in great leaps.
        const leap = (g * 1.9) % 1;
        root.x += Math.sin(c.turn) * g * 2.6;
        root.z += Math.cos(c.turn) * g * 2.6;
        root.y += leap * (1 - leap) * 6;
        root.rx = (leap - 0.5) * 1.2;
        flap = 1 - Math.abs(leap - 0.5) * 2;
      } else {
        root.x += Math.sin(g * 5) * g * 0.8;
        root.y += g * 3 + g * g * 1.5;
        root.z += (Math.cos(g * 5) - 1) * g * 0.5;
        root.ry += g * 5;
      }
    } else if (family === 'butterfly') {
      flap = flutter
        ? 0.2 + Math.abs(Math.sin(t * 20))
        : 0.35 + 0.3 * (1 + Math.sin(t * 2.2)) * 0.5;
      root.y += 0.18 * flutter;
      root.rx = -0.35;
    } else {
      flap = flutter * (0.3 + 0.7 * Math.abs(Math.sin(t * 20)));
      root.y += (family === 'beetle' ? 0.06 : 0.22) * flutter;
      // Looks around, or breathes.
      root.ry += family === 'bird' ? Math.sign(Math.sin(t * 1.3)) * 0.35 : 0;
      root.sy = 1;
    }
    if (family === 'bird') root.rx = flutter ? 0 : Math.max(0, Math.sin(t * 2.6) - 0.7) * 1.6;
    body.wings.forEach((wing, side) => {
      if (family === 'frog') wing.rx = -flap * 1.4;
      else wing.rz = side === 0 ? flap : -flap;
    });
    root.scale(Math.max(1e-4, scale));
    if (family === 'frog' && gone < 0) root.sy *= 1 + 0.05 * Math.sin(t * 4);
    // They should be found at night as well.
    const light = 1 + this.mood.dark * 1.1;
    for (const part of [body.part, ...body.wings]) part.red = part.green = part.blue = light;
  }

  private build(kind: number, root: Part): Body {
    const look = CRITTERS[kind]!;
    const [shape, ...limbs] = SHAPES[look.family](look);
    const part = this.stage.part(shape!, { parent: root });
    return { kind, part, wings: limbs.map((limb) => this.stage.part(limb, { parent: part })) };
  }
}

const hex = (color: string | undefined) => parseInt((color ?? '#ffffff').slice(1), 16);

/** The body, followed by the parts that flap: the left and the right one. All look towards +z. */
const SHAPES: Record<Family, (look: CritterLook) => Sculpt[]> = {
  butterfly(look) {
    const wing = (side: 1 | -1) => {
      const s = sculpt();
      const blob = (
        x: number,
        z: number,
        rx: number,
        rz: number,
        turn: number,
        y: number,
        color: number,
      ) =>
        s.add(
          new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2),
          color,
          side * x,
          y,
          z,
          [0, -side * turn, 0],
          [rx, 1, rz],
        );
      blob(0.3, 0.13, 0.33, 0.23, 0.5, 0, 0x2b1f33);
      blob(0.24, -0.17, 0.25, 0.19, -0.5, 0, 0x2b1f33);
      blob(0.29, 0.125, 0.27, 0.175, 0.5, 0.012, hex(look.main));
      blob(0.23, -0.165, 0.19, 0.135, -0.5, 0.012, hex(look.main));
      blob(0.38, 0.18, 0.07, 0.07, 0, 0.024, 0xffffff);
      blob(0.28, -0.2, 0.05, 0.05, 0, 0.024, 0xffffff);
      return s;
    };
    return [
      sculpt()
        .ball(0.055, DARK, 0, 0, 0, [1, 1, 4.2], 6)
        .bar([0, 0.02, 0.2], [0.09, 0.12, 0.34], 0.012, DARK, 3)
        .bar([0, 0.02, 0.2], [-0.09, 0.12, 0.34], 0.012, DARK, 3),
      wing(1),
      wing(-1),
    ];
  },
  frog(look) {
    const main = hex(look.main);
    const spot = hex(look.second);
    const { build, mark = 'dots', limbs, feet, eyes, extra } = look.frog ?? {};
    const arm = hex(limbs ?? look.main);
    const foot = hex(feet ?? limbs ?? look.main);
    // How wide, high and long, and how big the eyes are.
    const [w, h, l, eye] = (
      {
        tree: [0.84, 0.66, 1.12, 1.25],
        toad: [1.2, 0.74, 1.12, 0.9],
        round: [1.16, 0.95, 1.05, 0.95],
        plain: [1, 0.72, 1.1, 1],
      } as const
    )[build ?? 'plain'];
    const s = sculpt()
      .ball(0.3, main, 0, 0.02, -0.02, [w, h, l], 9)
      .ball(0.24, hex(look.third), 0, -0.05, 0.12, [w, 0.6 * (h / 0.72), 0.95], 8);
    /** How high the back is at a place. */
    const back = (x: number, z: number) =>
      0.02 +
      0.3 * h * Math.sqrt(Math.max(0, 1 - (x / (0.3 * w)) ** 2 - ((z + 0.02) / (0.3 * l)) ** 2));
    const blot = (x: number, z: number, r: number, wide = 1, long = 1, color = spot) =>
      s.dot(r, color, x, back(x, z), z, [wide, 0.5, long]);
    const top = back(0, 0.1) - 0.232;
    for (const side of [-1, 1]) {
      const x = side * 0.15 * w;
      s.ball(0.105 * eye, main, x, 0.24 + top, 0.12, undefined, 7);
      s.ball(
        0.08 * eye,
        hex(eyes),
        x + side * 0.012,
        0.255 + top,
        0.12 + 0.052 * eye,
        undefined,
        9,
      );
      s.ball(
        0.045 * eye,
        0x2b2430,
        x + side * 0.016,
        0.262 + top,
        0.12 + 0.104 * eye,
        undefined,
        7,
      );
      s.bar([side * 0.2 * w, -0.05, 0.18], [side * 0.27 * w, -0.17, 0.26], 0.04, arm, 4);
      s.ball(0.06, foot, side * 0.28 * w, -0.17, 0.29, [1.2, 0.4, 1.3], 5);
      if (extra === 'horns')
        s.cone(0.05, 0.15, spot, x * 1.15, 0.39 + top, 0.1, [0, 0, -side * 0.35], 5);
      if (mark === 'dots') blot(side * 0.14, -0.14, 0.05);
      if (mark === 'stripes') blot(side * 0.11, -0.1, 0.045, 0.7, 4);
      if (mark === 'patches') {
        blot(side * 0.15 * w, -0.02, 0.075, 1, 1.2);
        blot(side * 0.1 * w, -0.19, 0.07, 1.2, 1);
      }
    }
    if (mark === 'dots') {
      blot(0, -0.04, 0.055);
      blot(0, -0.22, 0.05);
      if (build === 'toad')
        for (const side of [-1, 1]) {
          blot(side * 0.24, -0.04, 0.045, 1, 1);
          blot(side * 0.08, -0.12, 0.035, 1, 1);
          blot(side * 0.2, -0.22, 0.035, 1, 1);
        }
    }
    if (mark === 'stripes') blot(0, -0.1, 0.045, 0.7, 4);
    if (mark === 'patches') blot(0, -0.07, 0.06);
    if (mark === 'bands')
      for (const z of [-0.04, -0.21])
        for (const x of [-0.2, -0.1, 0, 0.1, 0.2]) blot(x * w, z, 0.055, 1.4, 0.9);
    // A wide smile.
    const smile = build === 'round' ? 1.35 : 1;
    /** How far the front sticks out at a place: the body, or the belly over it. */
    const front = (x: number, y: number) =>
      Math.max(
        0.3 * l * Math.sqrt(Math.max(0, 1 - (x / (0.3 * w)) ** 2 - ((y - 0.02) / (0.3 * h)) ** 2)) -
          0.02,
        0.228 * Math.sqrt(Math.max(0, 1 - (x / (0.24 * w)) ** 2 - ((y + 0.05) / (0.2 * h)) ** 2)) +
          0.12,
      );
    const lip = (i: number): [number, number, number] => {
      const a = (i / 6 - 0.5) * 2.5;
      const [x, y] = [Math.sin(a) * 0.14 * smile, 0.115 - Math.cos(a) * 0.075 * smile];
      return [x, y, front(x, y) + 0.004];
    };
    for (let i = 0; i < 6; i++) s.bar(lip(i), lip(i + 1), 0.013, 0x2b2430, 4);
    if (extra === 'pouch') s.ball(0.17, hex(look.third), 0, -0.06, 0.27, [1.15, 0.8, 0.9], 8);
    if (extra === 'heart') {
      for (const side of [-1, 1]) s.dot(0.042, 0xff4d6d, side * 0.03, 0.0, 0.345, [1, 1, 0.5]);
      s.cone(0.062, 0.09, 0xff4d6d, 0, -0.05, 0.34, [Math.PI, 0, 0], 6);
    }
    if (extra === 'crown') {
      s.tube(0.1, 0.09, 0.07, 0xffc83d, 0, 0.29, -0.01, undefined, 8);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        s.cone(
          0.035,
          0.1,
          0xffc83d,
          Math.sin(a) * 0.08,
          0.36,
          Math.cos(a) * 0.08 - 0.01,
          undefined,
          4,
        );
        s.dot(
          0.02,
          i % 2 ? 0x4593ff : 0xff5a64,
          Math.sin(a) * 0.08,
          0.42,
          Math.cos(a) * 0.08 - 0.01,
        );
      }
    }
    if (extra === 'flower') {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        s.dot(
          0.045,
          0xffffff,
          0.2 + Math.sin(a) * 0.055,
          0.35 + Math.cos(a) * 0.055,
          0.06,
          [1, 1, 0.5],
        );
      }
      s.dot(0.035, 0xffd21f, 0.2, 0.35, 0.085);
    }
    const leg = (side: 1 | -1) =>
      sculpt()
        .ball(0.13, arm, side * 0.27 * w, -0.05, -0.12, [0.7, 0.85, 1.25], 6)
        .ball(0.08, foot, side * 0.33 * w, -0.16, 0.0, [1, 0.45, 1.8], 5);
    return [s, leg(1), leg(-1)];
  },
  beetle(look) {
    const main = hex(look.main);
    const second = hex(look.second);
    const s = sculpt()
      .ball(0.24, 0x2b2430, 0, -0.05, -0.04, [1, 0.5, 1.15], 8)
      .ball(0.145, hex(look.third), 0, 0.02, 0.27, [1, 0.8, 0.8], 7);
    for (const side of [-1, 1]) {
      s.ball(0.045, 0xffffff, side * 0.075, 0.07, 0.36, undefined, 5);
      s.dot(0.026, 0x2b2430, side * 0.075, 0.075, 0.4);
      for (const z of [-0.2, 0, 0.17])
        s.bar([side * 0.2, -0.05, z], [side * 0.36, -0.17, z * 1.3], 0.018, 0x2b2430, 3);
      if (look.pattern === 'horns') {
        s.bar([side * 0.06, 0.03, 0.36], [side * 0.17, 0.08, 0.52], 0.03, main, 4);
        s.bar([side * 0.17, 0.08, 0.52], [side * 0.08, 0.12, 0.64], 0.024, main, 4);
      } else s.bar([side * 0.05, 0.1, 0.36], [side * 0.13, 0.24, 0.44], 0.012, 0x2b2430, 3);
    }
    // Two halves of a shell.
    const shell = (side: 1 | -1) => {
      const half = sculpt().add(
        new THREE.SphereGeometry(
          0.27,
          6,
          5,
          side > 0 ? Math.PI / 2 : -Math.PI / 2,
          Math.PI,
          0,
          1.6,
        ),
        main,
        side * 0.006,
        -0.03,
        -0.05,
        undefined,
        [1, 0.92, 1.22],
      );
      const dot = (x: number, z: number, r: number, long = 1) => {
        const y = 0.25 * Math.sqrt(Math.max(0, 1 - (x / 0.27) ** 2 - (z / 0.33) ** 2)) - 0.03;
        half.ball(r, second, side * x, y, z - 0.05, [long, 0.45, 1], 5);
      };
      if (look.pattern === 'spots') {
        dot(0.12, 0.16, 0.055);
        dot(0.16, -0.03, 0.055);
        dot(0.09, -0.18, 0.05);
      } else if (look.pattern === 'stripes')
        for (const z of [0.17, 0, -0.17]) dot(0.09, z, 0.04, 2.6);
      else dot(0.1, 0.1, 0.05, 0.7);
      return half;
    };
    return [s, shell(1), shell(-1)];
  },
  bird(look) {
    const main = hex(look.main);
    const beak = look.longBeak ? 0.24 : 0.11;
    const s = sculpt()
      .ball(0.23, main, 0, 0.06, -0.03, [0.95, 0.95, 1.15], 8)
      .ball(0.205, hex(look.third), 0, 0.02, 0.07, [0.95, 0.95, 1], 8)
      .ball(0.17, main, 0, 0.3, 0.1, undefined, 8)
      .dome(0.178, hex(look.cap), 0, 0.31, 0.09, 0.42, [-0.1, 0, 0], 8)
      .cone(0.045, beak, 0xf0a030, 0, 0.28, 0.25 + beak / 2, [Math.PI / 2, 0, 0], 5)
      .box(0.12, 0.03, 0.26, hex(look.second), 0, 0.04, -0.36, [0.35, 0, 0]);
    for (const side of [-1, 1]) {
      s.ball(0.075, hex(look.cheek), side * 0.1, 0.26, 0.19, undefined, 6);
      s.ball(0.034, 0x2b2430, side * 0.085, 0.33, 0.235, undefined, 5);
      s.dot(0.012, 0xffffff, side * 0.085 + 0.01, 0.345, 0.268);
      s.bar([side * 0.07, -0.12, 0.02], [side * 0.08, -0.2, 0.05], 0.015, 0xd98a2b, 3);
    }
    const wing = (side: 1 | -1) =>
      sculpt().ball(0.15, hex(look.second), side * 0.23, 0.07, -0.06, [0.4, 0.75, 1.35], 6);
    return [s, wing(1), wing(-1)];
  },
};
