import { newVector, smoothstep, type Actor, type World } from './common.ts';
import { Person, randomLook } from './person.ts';
import { sculpt, type Sculpt } from './sculpt.ts';
import { playJump } from './seasonSounds.ts';

const TAU = Math.PI * 2;
const spot = newVector();

/** What figure skaters do. Skaters go counterclockwise around themselves. */
export interface Move {
  name: string;
  kind: 'jump' | 'spin';
  /** Around, in the air or on the ice. */
  turns: number;
  /** Seconds in the air, or of spinning. */
  air: number;
  height: number;
  /** Only an axel starts forwards; that is why it has half a turn more. */
  forwards?: boolean;
  /** The point of the other skate gives a push. */
  toe?: boolean;
  /** How it looks in the air. */
  pose: 'tight' | 'open' | 'split' | 'upright' | 'sit' | 'camel';
}
export const MOVES: readonly Move[] = [
  {
    name: 'triple axel',
    kind: 'jump',
    turns: 3.5,
    air: 1.1,
    height: 1.05,
    forwards: true,
    pose: 'tight',
  },
  {
    name: 'waltz jump',
    kind: 'jump',
    turns: 0.5,
    air: 0.55,
    height: 0.4,
    forwards: true,
    pose: 'open',
  },
  { name: 'sit spin', kind: 'spin', turns: 5, air: 2.4, height: 0, pose: 'sit' },
  {
    name: 'double toe loop',
    kind: 'jump',
    turns: 2,
    air: 0.8,
    height: 0.65,
    toe: true,
    pose: 'tight',
  },
  {
    name: 'split jump',
    kind: 'jump',
    turns: 0.5,
    air: 0.75,
    height: 0.7,
    toe: true,
    pose: 'split',
  },
  { name: 'single salchow', kind: 'jump', turns: 1, air: 0.6, height: 0.5, pose: 'open' },
  { name: 'camel spin', kind: 'spin', turns: 4, air: 2.6, height: 0, pose: 'camel' },
  { name: 'triple lutz', kind: 'jump', turns: 3, air: 1, height: 0.9, toe: true, pose: 'tight' },
  { name: 'upright spin', kind: 'spin', turns: 7, air: 2.2, height: 0, pose: 'upright' },
];
/** Turning around and bending the knees, and gliding out of it on one leg. */
const BEFORE = 0.55;
const AFTER = 0.9;
export const lengthOf = (move: Move): number => BEFORE + move.air + AFTER;

/** Where a skater is in a move: how high, and how far around from the way it goes. */
export function moveAt(move: Move, t: number): { height: number; turn: number; phase: number } {
  // Jumps start backwards, except for the axel. All end up a multiple of half a turn further.
  const start = move.forwards || move.kind === 'spin' ? 0 : Math.PI;
  const end = start + move.turns * TAU;
  // The rest of the way until it looks forwards again.
  const rest = (Math.ceil(end / TAU - 1e-6) * TAU - end) % TAU;
  if (t < BEFORE) return { height: 0, turn: start * smoothstep(t / (BEFORE * 0.8)), phase: 0 };
  const u = (t - BEFORE) / move.air;
  if (u < 1)
    return {
      height: move.height * 4 * u * (1 - u),
      turn: start + move.turns * TAU * (move.kind === 'spin' ? smoothstep(u) : u),
      phase: 1,
    };
  const v = (t - BEFORE - move.air) / AFTER;
  return { height: 0, turn: end + rest * smoothstep((v - 0.6) / 0.4), phase: 2 };
}

/** A white boot with a blade under it, over the shoe at the end of a leg. */
const BLADE = 0.075;
const skate = (): Sculpt =>
  sculpt()
    .ball(0.088, 0xffffff, 0, -0.2, 0.025, [0.95, 0.72, 1.35], 7)
    .tube(0.075, 0.075, 0.11, 0xffffff, 0, -0.135, 0, undefined, 7)
    .box(0.05, 0.03, 0.03, 0xff6f91, 0, -0.13, 0.075)
    .box(0.03, 0.035, 0.03, 0x8f9bb0, 0, -0.262, -0.05)
    .box(0.03, 0.035, 0.03, 0x8f9bb0, 0, -0.262, 0.09)
    .box(0.024, 0.045, 0.34, 0xc3d0e0, 0, -0.302, 0.03)
    // The front curls up.
    .box(0.024, 0.045, 0.06, 0xc3d0e0, 0, -0.288, 0.215, [-0.7, 0, 0]);

const chair = () =>
  sculpt()
    .box(0.3, 0.05, 0.28, 0xc98d57, 0, 0.3, 0)
    .box(0.3, 0.34, 0.05, 0xc98d57, 0, 0.5, 0.13)
    .bar([-0.12, 0, -0.1], [-0.12, 0.3, -0.1], 0.025, 0x9b6a3c, 4)
    .bar([0.12, 0, -0.1], [0.12, 0.3, -0.1], 0.025, 0x9b6a3c, 4)
    .bar([-0.12, 0, 0.12], [-0.12, 0.3, 0.12], 0.025, 0x9b6a3c, 4)
    .bar([0.12, 0, 0.12], [0.12, 0.3, 0.12], 0.025, 0x9b6a3c, 4);

const ICE = 0.045;
/** Still needs a chair to hold on to, and only twirls. */
const LEARNER = 1;
const TWIRL = 1.9;

/** Figure skaters on the pond. Each tap shows another jump or spin; they also do them unasked. */
export function createSkaters(world: World): Actor {
  const { stage, bits, random, layout } = world;
  const { pond } = layout.sites;
  const root = stage.part(null).at(pond.x, pond.y, pond.z).turn(0, pond.turn, 0);
  const rx = pond.width * 0.42;
  const rz = pond.depth * 0.4;
  // Tracks on the ice.
  const lines = sculpt();
  for (const [r, from] of [
    [0.45, 0.3],
    [0.72, 2.2],
    [0.6, 4],
  ] as const)
    for (let i = 0; i < 9; i++) {
      const a = from + i * 0.16;
      lines.box(
        0.02,
        0.004,
        rz * r * 0.2,
        0xffffff,
        Math.sin(a) * rx * r,
        ICE,
        Math.cos(a) * rz * r,
        [0, a + Math.PI / 2, 0],
      );
    }
  stage.part(lines, { parent: root });
  const skaters = [0, 1, 2, 3, 4].map((i) => {
    const person = new Person(world, { ...randomLook(random, i % 2 > 0), hat: 'none' }, root);
    for (const leg of person.legs) stage.part(skate(), { parent: leg });
    person.ground = ICE + BLADE * person.size;
    if (i === LEARNER)
      stage.part(chair(), { parent: person.root, shadow: true }).at(0, -BLADE, 0.42);
    const one = {
      person,
      way: i * 1.26,
      r: [0.74, 0.4, 0.62, 0.8, 0.28][i]!,
      pace: [0.9, 0.35, 0.75, 1.1, 0.6][i]!,
      twirl: 0,
      /** Everybody starts with the most beautiful one, and then with something else each. */
      next: 0,
      move: null as Move | null,
      t: 0,
      wait: 3 + i * 2.3,
    };
    world.tappable(person.root, 0.5, 0.36, () => {
      if (i === LEARNER) {
        if (one.twirl <= 0) one.twirl = TWIRL;
        world.play('whee', `skater${i}`);
        splash(one, 9);
        return;
      }
      // Let them finish what they are doing.
      if (one.move) return;
      begin(one, MOVES[one.next]!);
      one.next =
        one.next === 0 ? 1 + ((i * 2) % (MOVES.length - 1)) : (one.next + 1) % MOVES.length;
      playJump(`skater${i}`, one.move!.turns, one.move!.air);
    });
    return one;
  });
  type Skater = (typeof skaters)[number];
  function begin(one: Skater, move: Move): void {
    one.move = move;
    one.t = 0;
    one.wait = 6 + random() * 8;
  }
  function splash({ person }: Skater, count: number): void {
    person.root.locate(spot, 0, 0, 0);
    bits.splash(spot.x, pond.y + ICE, spot.z, count, 1.6, 1.3, 0xeaf6ff);
  }

  /** Bends it into shape; `person.walk` has just put it upright. */
  function perform(one: Skater, move: Move, dt: number, heading: number): void {
    const { person } = one;
    const { body, legs, arms, size } = person;
    const [left, right] = legs;
    const before = moveAt(move, one.t).phase;
    one.t += dt;
    const { height, turn, phase } = moveAt(move, one.t);
    person.root.ry = heading + turn;
    person.root.y += height * size;
    if (phase !== before && move.kind === 'jump') splash(one, phase === 1 ? 7 : 10);
    if (phase === 0) {
      // Deep into the knee, with the arms back to swing.
      const k = Math.sin(Math.min(1, one.t / BEFORE) * Math.PI * 0.8);
      body.rx = 0.32 * k;
      left.sy = right.sy = 1 - 0.22 * k;
      body.y = -0.055 * k;
      right.turn(move.toe ? 0.95 * k : 0.55 * k, 0, 0.1);
      left.turn(0, 0, 0);
      arms[0].turn(0.9 * k, 0, -0.9);
      arms[1].turn(0.9 * k, 0, 0.9);
      return;
    }
    if (phase === 2) {
      // Backwards on one leg, the other one stretched behind, and both arms wide.
      const v = (one.t - BEFORE - move.air) / AFTER;
      const k = Math.sin(Math.min(1, v + 0.25) * Math.PI);
      body.rx = 0.4 * k;
      right.turn(1.25 * k, 0, 0.25 * k);
      left.turn(-0.35 * k, 0, 0);
      arms[0].turn(0, 0, -0.5 - 1.1 * k);
      arms[1].turn(0, 0, 0.5 + 1.1 * k);
      return;
    }
    const u = (one.t - BEFORE) / move.air;
    /** Goes into the pose and out of it. */
    const k = smoothstep(Math.min(u, 1 - u) * 6);
    switch (move.pose) {
      case 'tight':
        // Arms on the chest and the ankles crossed: that is how to go around so fast.
        left.turn(0.12 * k, 0, 0.2 * k);
        right.turn(-0.12 * k, 0, -0.2 * k);
        arms[0].turn(-1.15 * k, 0, 0.75 * k);
        arms[1].turn(-1.15 * k, 0, -0.75 * k);
        body.rz = 0.1 * k;
        break;
      case 'open':
        left.turn(-0.9 * k, 0, 0);
        right.turn(0.7 * k, 0, 0.1);
        arms[0].turn(-0.5 * k, 0, -1.5 * k);
        arms[1].turn(-0.5 * k, 0, 1.5 * k);
        break;
      case 'split':
        left.turn(-1.5 * k, 0, 0);
        right.turn(1.5 * k, 0, 0);
        arms[0].turn(0, 0, -1.75 * k);
        arms[1].turn(0, 0, 1.75 * k);
        break;
      case 'upright':
        left.turn(0, 0, 0);
        right.turn(-0.25 * k, 0, -0.2 * k);
        arms[0].turn(0, 0, -0.42 - 2.5 * k);
        arms[1].turn(0, 0, 0.42 + 2.5 * k);
        break;
      case 'sit':
        // Low on one bent leg, with the other one forwards.
        left.sy = 1 - 0.5 * k;
        body.y = -(HIP_TO_BLADE * 0.5) * k;
        body.rx = 0.3 * k;
        left.turn(-0.3 * k, 0, 0);
        right.turn(-1.65 * k, 0, 0);
        arms[0].turn(-1.3 * k, 0, 0.1);
        arms[1].turn(-1.3 * k, 0, -0.1);
        break;
      case 'camel':
        // Flat like a table, on one leg.
        body.rx = 1.15 * k;
        body.y = 0.03 * k;
        body.z = -0.02 * k;
        left.turn(-1.15 * k, 0, 0);
        right.turn(0.4 * k, 0, 0);
        arms[0].turn(0, 0, -1.5 * k);
        arms[1].turn(0, 0, 1.5 * k);
        break;
    }
    if (move.kind === 'spin' && Math.floor(one.t * 6) !== Math.floor((one.t - dt) * 6))
      splash(one, 1);
  }

  return {
    update(dt, time) {
      skaters.forEach((one, i) => {
        const { person, move } = one;
        const { body, legs, arms } = person;
        one.twirl = Math.max(0, one.twirl - dt);
        // Whoever comes too close from behind waits a moment.
        const { x, z, ry } = person.root;
        const close =
          !move &&
          skaters.some(({ person: { root: other } }) => {
            const [dx, dz] = [other.x - x, other.z - z];
            const ahead = dx * Math.sin(ry) + dz * Math.cos(ry);
            return other !== person.root && ahead > 0 && Math.hypot(dx, dz) < 0.85;
          });
        // One jumps far, but spins on the spot.
        const slow =
          one.twirl > 0 ? 0.25 : move?.kind === 'spin' ? 0.12 : move ? 1.25 : close ? 0.2 : 1;
        one.way += (one.pace * slow * dt) / (one.r * 2.2);
        const a = one.way;
        person.root.x = Math.sin(a) * rx * one.r;
        person.root.z = Math.cos(a) * rz * one.r;
        const heading = Math.atan2(Math.cos(a) * rx, -Math.sin(a) * rz);
        person.walk(dt, 0, heading);
        legs[0].sy = legs[1].sy = 1;
        body.z = 0;
        if (move) {
          legs[0].turn(0, 0, 0);
          legs[1].turn(0, 0, 0);
          perform(one, move, dt, heading);
          if (one.t >= lengthOf(move)) one.move = null;
          return;
        }
        if (one.twirl > 0) {
          person.root.ry = heading + (TWIRL - one.twirl) * 11;
          arms[0].turn(0, 0, -2.9);
          arms[1].turn(0, 0, 2.9);
          return;
        }
        // Long strokes, from one leg to the other.
        const glide = Math.sin(time * 2.6 + i * 2);
        body.rz = glide * 0.13;
        body.rx = 0.16;
        legs[0].turn(Math.max(0, glide) * 0.7, 0, -Math.max(0, glide) * 0.35);
        legs[1].turn(Math.max(0, -glide) * 0.7, 0, Math.max(0, -glide) * 0.35);
        if (i === LEARNER) {
          for (const arm of arms) arm.turn(-1.3, 0, 0);
          return;
        }
        arms[0].turn(glide * 0.5, 0, -0.9);
        arms[1].turn(-glide * 0.5, 0, 0.9);
        one.wait -= dt;
        // One at a time, so that there is something to watch.
        if (one.wait <= 0 && skaters.every((s) => !s.move))
          begin(one, MOVES[Math.floor(random() * MOVES.length)]!);
      });
    },
  };
}
const HIP_TO_BLADE = 0.325;
