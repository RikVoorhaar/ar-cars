import type { LifeSound } from '../../audio.ts';
import type { CityLayout } from '../layoutTypes.ts';
import { Animal } from './animals.ts';
import { BRIGHT, ease, Hop, PALETTE, pick, TO_CAMERA } from './common.ts';
import type { Actor, World } from './common.ts';
import { umbrella } from './outfits.ts';
import { torch } from './shine.ts';
import { Person, randomLook } from './person.ts';
import { sculpt } from './sculpt.ts';
import type { Part } from './stage.ts';
import { newSpot, Track } from './track.ts';

const COUNT = 30;
/** Sidewalks are too narrow to pass, so everybody on one goes the same way and keeps a distance. */
const ROOM = 0.34;

export interface Stroller {
  /** Distance along the loop. */
  s: number;
  speed: number;
  /** Space taken before and behind it, for a dog or a pram. */
  before: number;
  behind: number;
  /** Seconds of standing still. */
  wait: number;
  /** How far it moved in the last step. */
  moved: number;
}

/** Walkers on one closed loop, in order, that never overtake or bump into each other. */
export class Procession {
  constructor(
    readonly length: number,
    readonly walkers: readonly Stroller[],
  ) {}

  step(dt: number): void {
    const n = this.walkers.length;
    // The one behind keeps its distance from where the one ahead was, so the order does not matter.
    for (let i = 0; i < n; i++) {
      const a = this.walkers[i]!;
      a.moved = 0;
      if (a.wait > 0) {
        a.wait -= dt;
        continue;
      }
      let step = a.speed * dt;
      if (n > 1) {
        const b = this.walkers[(i + 1) % n]!;
        let gap = (b.s - a.s) % this.length;
        if (gap <= 0) gap += this.length;
        const free = gap - a.before - b.behind - ROOM;
        step = Math.max(0, Math.min(step, free * Math.min(1, dt * 2.5)));
      }
      a.moved = step;
      a.s = (a.s + step) % this.length;
    }
  }
}

type Extra = 'none' | 'dog' | 'pram' | 'balloon' | 'scooter' | 'ice';
const EXTRAS: readonly Extra[] = [
  'none',
  'dog',
  'balloon',
  'none',
  'pram',
  'scooter',
  'none',
  'ice',
  'dog',
  'none',
];

/** People out for a stroll around every block. */
export const createWalkers = (world: World): Actor =>
  createStrollers(world, world.layout.walkways, COUNT, 'walker');

/** Spreads this many people over closed paths. `name` starts the names of their voices. */
export function createStrollers(
  world: World,
  paths: CityLayout['walkways'],
  people: number,
  name: string,
): Actor {
  const { random, stage, bits } = world;
  const tracks = paths.map(({ points, y }, i) => ({
    track: new Track(i % 2 ? [...points].reverse() : points, true, 0.5),
    y,
  }));
  const total = tracks.reduce((sum, t) => sum + t.track.length, 0);
  const place = newSpot();
  const updates: ((dt: number, time: number) => void)[] = [];
  let number = 0;

  tracks.forEach(({ track, y }, loop) => {
    // Shares by length, with rounding that adds up.
    const before = tracks.slice(0, loop).reduce((sum, t) => sum + t.track.length, 0);
    const share = (at: number) => Math.round((at / total) * people);
    const count = Math.min(
      share(before + track.length) - share(before),
      Math.floor(track.length / 2.5),
    );
    const walkers: Stroller[] = [];
    const group = new Procession(track.length, walkers);
    updates.push((dt) => group.step(dt));
    for (let i = 0; i < count; i++) {
      const extra = EXTRAS[number % EXTRAS.length]!;
      const kid = extra === 'scooter' || extra === 'balloon' || number % 3 === 2;
      const stroller: Stroller = {
        s: ((i + random() * 0.5) / count) * track.length,
        speed: (extra === 'scooter' ? 0.95 : kid ? 0.62 : 0.5) + random() * 0.18,
        before: extra === 'dog' ? 0.8 : extra === 'pram' ? 0.62 : 0.05,
        behind: 0,
        wait: 0,
        moved: 0,
      };
      walkers.push(stroller);
      updates.push(createWalker(world, stroller, track, y, kid, extra, number));
      number++;
    }
  });

  function createWalker(
    { tappable, play }: World,
    me: Stroller,
    track: Track,
    ground: number,
    kid: boolean,
    extra: Extra,
    id: number,
  ): (dt: number, time: number) => void {
    const person = new Person(world, randomLook(random, kid), null, kid ? 1.12 : 1.05);
    person.ground = ground;
    track.sample(me.s, place);
    person.heading = Math.atan2(place.tx, place.tz);
    const shelter = extra === 'none' || extra === 'ice' ? umbrella(world, person.body, id) : null;
    // Half of them go home for the night. Of the others, some take a flashlight.
    const home = id % 2 === 0 ? 0.4 + ((id * 0.37) % 0.5) : 9;
    if (id % 4 === 1 && !kid) world.glow.part(torch(), { parent: person.root }).at(0.1, 0.02, 0.25);
    const sounds: LifeSound[] = kid ? ['whee', 'giggle'] : ['hello', 'giggle'];
    let taps = id;
    let nextRest = 4 + random() * 22;
    let looking = 0;
    const cheer = () => {
      person.cheer();
      me.wait = Math.max(me.wait, 1.5);
      play(sounds[taps++ % sounds.length]!, `${name}${id}`);
    };
    const target = tappable(person.root, 0.55, 0.36, cheer);

    let balloon: Part | null = null;
    const balloonHop = new Hop(2, 8);
    if (extra === 'balloon') {
      balloon = stage.part(
        sculpt()
          .ball(0.2, pick(BRIGHT, random), 0, 0.85, 0, [1, 1.18, 1], 9)
          .cone(0.04, 0.06, 0xffffff, 0, 0.6, 0, undefined, 4)
          .bar([0, 0, 0], [0, 0.6, 0], 0.011, 0xffffff, 3),
        { parent: person.root, shadow: true },
      );
    }
    let ice: Part | null = null;
    if (extra === 'ice') {
      ice = stage
        .part(
          sculpt()
            .cone(0.05, 0.14, 0xe8a552, 0, 0, 0, [Math.PI, 0, 0], 6)
            .ball(0.07, 0xffa6c9, 0, 0.1, 0, undefined, 6)
            .ball(0.055, 0xfff6e0, 0, 0.18, 0, undefined, 6),
          { parent: person.body },
        )
        .at(0.12, 0.47, 0.24);
    }
    if (extra === 'scooter') {
      const color = pick(BRIGHT, random);
      const s = sculpt()
        .box(0.12, 0.035, 0.46, color, 0, 0.075, 0.03)
        .bar([0, 0.07, 0.25], [0, 0.52, 0.2], 0.022, color)
        .bar([-0.13, 0.52, 0.2], [0.13, 0.52, 0.2], 0.022, 0x3a3550);
      for (const z of [-0.2, 0.27])
        s.tube(0.055, 0.055, 0.05, 0x3a3550, 0, 0.055, z, [0, 0, Math.PI / 2], 7);
      stage.part(s, { parent: person.root });
    }

    let pram: Part | null = null;
    if (extra === 'pram') {
      const color = pick(BRIGHT, random);
      const s = sculpt()
        .box(0.27, 0.15, 0.4, color, 0, 0.27, 0.02)
        .dome(0.18, color, 0, 0.32, 0.11, 0.5, [0.5, 0, 0], 8)
        .ball(0.085, 0xffd9b8, 0, 0.38, -0.03, undefined, 6)
        .dot(0.014, 0x2b2430, -0.03, 0.4, -0.108)
        .dot(0.014, 0x2b2430, 0.03, 0.4, -0.108)
        .box(0.22, 0.06, 0.18, 0xffffff, 0, 0.35, -0.08)
        .bar([-0.11, 0.33, -0.18], [-0.11, 0.46, -0.32], 0.016, 0x5b6170, 4)
        .bar([0.11, 0.33, -0.18], [0.11, 0.46, -0.32], 0.016, 0x5b6170, 4)
        .bar([-0.12, 0.46, -0.32], [0.12, 0.46, -0.32], 0.02, 0x3a3550, 4);
      for (const x of [-0.13, 0.13])
        for (const z of [-0.13, 0.16])
          s.tube(0.075, 0.075, 0.035, 0x3a3550, x, 0.075, z, [0, 0, Math.PI / 2], 8);
      pram = stage.part(s, { shadow: true });
    }

    let dog: Animal | null = null;
    let lead: Part | null = null;
    if (extra === 'dog') {
      dog = new Animal(world, 'dog', null, 1.15, `${name}dog${id}`);
      const pet = dog;
      tappable(dog.root, 0.25, 0.28, () => {
        pet.tap();
        me.wait = Math.max(me.wait, 1);
      });
      lead = stage.part(sculpt().box(0.018, 0.018, 1, PALETTE.red, 0, 0, 0.5));
    }

    return (dt, time) => {
      person.presence = ease(person.presence, world.mood.dark > home ? 0 : 1, 3, dt);
      const present = person.presence > 0.02;
      target.off = !present;
      if (dog) dog.root.visible = present;
      if (lead) lead.visible = present;
      if (pram) pram.visible = present;
      // Nobody has an ice cream in the snow or in the rain.
      if (ice) ice.visible = world.mood.share.winter < 0.5 && world.mood.weather.rain < 0.1;
      nextRest -= dt;
      if (nextRest < 0) {
        nextRest = 10 + random() * 25;
        me.wait = Math.max(me.wait, 1.6 + random() * 1.8);
        // Stops to look around: at us, or into a window.
        looking = random() < 0.7 ? 1 : -1;
      }
      track.sample(me.s, place);
      const { root } = person;
      const x = place.x;
      const z = place.z;
      const ahead = Math.atan2(place.tx, place.tz);
      root.x = x;
      root.z = z;
      const standing = me.wait > 0.35 && me.moved === 0 && looking !== 0;
      if (me.wait <= 0) looking = 0;
      const heading =
        standing && !pram ? (looking > 0 ? TO_CAMERA : ahead + Math.sin(time * 1.6) * 0.9) : ahead;
      const riding = extra === 'scooter';
      person.walk(dt, me.moved * (riding ? 0.45 : 1), heading, riding ? 0.02 : 0);

      const sheltered = shelter?.(time) ?? false;
      if (person.cheering <= 0) {
        if (pram) {
          person.arms[0].turn(-1.0, 0, 0.05);
          person.arms[1].turn(-1.0, 0, -0.05);
        } else if (riding) {
          person.arms[0].turn(-1.2, 0, -0.15);
          person.arms[1].turn(-1.2, 0, 0.15);
          person.legs[0].rx = 0; // this one stays on the board
        } else if (ice?.visible) person.arms[1].turn(-1.5, 0, 0);
        else if (sheltered) person.arms[1].turn(-0.9, 0, 0.25);
        else if (balloon) person.arms[1].turn(-0.5, 0, 1.1);
        else if (lead) person.arms[1].turn(-0.7, 0, 0.1);
      }
      if (balloon) {
        if (person.cheering > 1.4) balloonHop.bounce();
        balloonHop.update(dt);
        balloon.at(0.3, 0.45 + balloonHop.y * 0.5, 0.02);
        balloon.rx = -0.16 * (me.moved > 0 ? 1 : 0.2) + Math.sin(time * 1.4 + id) * 0.09;
        balloon.rz = Math.sin(time * 1.1 + id) * 0.12;
      }
      if (pram) {
        track.sample(me.s + 0.42, place);
        pram.at(place.x, ground + person.hop.y * 0.25, place.z);
        pram.ry = Math.atan2(place.tx, place.tz);
        pram.rx = -person.hop.y * 0.15;
      }
      if (dog && lead) {
        track.sample(me.s + 0.72 + Math.sin(time * 0.8 + id) * 0.06, place);
        const r = dog.root;
        r.x = place.x;
        r.z = place.z;
        r.ry = dog.busy ? TO_CAMERA : Math.atan2(place.tx, place.tz);
        dog.update(dt, me.moved, ground);
        // From the hand to the collar.
        const hx = x + Math.sin(ahead) * 0.2;
        const hz = z + Math.cos(ahead) * 0.2;
        const hy = ground + 0.42 + person.hop.y;
        const dx = r.x - hx;
        const dz = r.z - hz;
        const dy = r.y + 0.36 - hy;
        const flat = Math.hypot(dx, dz);
        lead.at(hx, hy, hz);
        lead.ry = Math.atan2(dx, dz);
        lead.rx = -Math.atan2(dy, flat);
        lead.sz = Math.hypot(flat, dy);
      }
      if (riding && person.cheering > 1.45) bits.puff(x, ground + 0.1, z, 0.2);
    };
  }

  return {
    update(dt, time) {
      for (const update of updates) update(dt, time);
    },
  };
}
