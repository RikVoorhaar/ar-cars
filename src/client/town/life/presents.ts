import type { Vector3 } from 'three';
import { Hop, newVector, type World } from './common.ts';
import { giftBox, giftLid, PAPERS } from './gifts.ts';
import { CHEERS, playCheer } from './seasonSounds.ts';
import type { Part } from './stage.ts';

interface Present {
  root: Part;
  box: Part;
  lid: Part;
  hop: Hop;
  size: number;
  height: number;
  state: 'away' | 'flying' | 'waiting' | 'open';
  /** Seconds in this state. */
  age: number;
  from: Vector3;
  to: Vector3;
  arc: number;
  seconds: number;
}

/** So deep that no finger gets there. */
const AWAY = -60;
/** One that nobody opens is gone after this many seconds. */
const STAY = 70;
const OPENING = 1.1;
const spot = newVector();
/** Which sound is next, whoever the present is from. */
let nextCheer = 0;

/** Closed presents of one giver. They fly to a place, wait there, and open with a tap. */
export class Presents {
  private readonly all: Present[];

  constructor(
    private readonly world: World,
    count: number,
    size = 0.46,
  ) {
    const { stage } = world;
    this.all = Array.from({ length: count }, (_, i) => {
      const look = i % PAPERS;
      const { shape, height } = giftBox(look);
      const root = stage.part(null).at(0, AWAY, 0);
      const box = stage.part(shape, { parent: root, shadow: true });
      const lid = stage.part(giftLid(look), { parent: box });
      const present: Present = {
        root,
        box,
        lid,
        height,
        hop: new Hop(2, 12),
        size: size * (0.9 + (i % 3) * 0.1),
        state: 'away',
        age: 0,
        from: newVector(),
        to: newVector(),
        arc: 0,
        seconds: 1,
      };
      world.tappable(root, size * 0.5, size * 0.75, () => this.open(present));
      return present;
    });
  }

  /** Whether one lies, or will lie, this close. */
  near(x: number, z: number, distance: number): boolean {
    return this.all.some(
      ({ state, to }) => state !== 'away' && Math.hypot(to.x - x, to.z - z) < distance,
    );
  }

  /** `where` gets the number of the present, and sets the place to which it goes. */
  give(from: Vector3, where: (out: Vector3, i: number) => void, arc = 1.3, seconds = 0.8): void {
    // One that is not in use, or else the one that waits longest.
    const present = this.all.reduce((best, one) =>
      best.state === 'away' || (one.state !== 'away' && one.age <= best.age) ? best : one,
    );
    // Its old place does not count.
    present.state = 'away';
    where(present.to, this.all.indexOf(present));
    present.state = 'flying';
    present.age = 0;
    present.arc = arc;
    present.seconds = seconds;
    present.from.copy(from);
    present.root.at(from.x, from.y, from.z);
    present.lid.at(0, present.height, 0).turn(0, 0, 0).scale(1);
  }

  private open(present: Present): void {
    if (present.state !== 'flying' && present.state !== 'waiting') return;
    present.state = 'open';
    present.age = 0;
    present.hop.bounce();
    const { effects, bits } = this.world;
    const { x, y, z } = present.root;
    effects.confetti(spot.set(x, y + 0.4, z));
    bits.heart(x, y + 0.7, z, 2);
    bits.note(x, y + 0.7, z, 3);
    playCheer(nextCheer);
    nextCheer = (nextCheer + 1) % CHEERS;
  }

  update(dt: number): void {
    for (const present of this.all) {
      const { root, box, lid, hop, from, to, size, state } = present;
      if (state === 'away') continue;
      const before = present.age;
      const age = (present.age += dt);
      hop.update(dt);
      let grown = 1;
      if (state === 'flying') {
        const t = Math.min(1, age / present.seconds);
        root.at(
          from.x + (to.x - from.x) * t,
          from.y + (to.y - from.y) * t * t + present.arc * 4 * t * (1 - t),
          from.z + (to.z - from.z) * t,
        );
        root.ry = Math.PI / 4 + (1 - t) * 7;
        grown = Math.min(1, 0.4 + t * 2);
        if (t === 1) {
          present.state = 'waiting';
          present.age = 0;
          hop.bounce(0.6);
          this.world.bits.splash(to.x, to.y + 0.05, to.z, 6, 1.8, 1, 0xffffff);
        }
      } else if (state === 'waiting') {
        // A little jump now and then: open me!
        if (Math.floor(age / 2.6) !== Math.floor(before / 2.6)) hop.bounce(0.7);
        box.rz = hop.y > 0 ? Math.sin(age * 26) * 0.12 : 0;
        grown = Math.min(1, (STAY - age) * 2);
      } else {
        // The lid flies off, and the box shrinks away.
        lid.at(age * 0.5, present.height + age * 5 - age * age * 5.5, -age * 0.8);
        lid.turn(-age * 5, 0, -age * 7);
        box.rz = 0;
        grown = Math.min(1, (OPENING - age) * 3);
      }
      hop.apply(box, 0, Math.max(0.001, size * grown));
      if (grown <= 0) {
        present.state = 'away';
        root.y = AWAY;
      }
    }
  }
}
