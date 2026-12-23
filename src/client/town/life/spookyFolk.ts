import type { SpookyTown } from '../spooky.ts';
import { Hop, newVector, TO_CAMERA, type World } from './common.ts';
import { Person, randomLook } from './person.ts';
import { playBones } from './spooky.ts';
import { HEAD_HEIGHT, skeletonCostume, skull, zombieCostume } from './spookyShapes.ts';
import { newSpot, Track } from './track.ts';
import { Procession, type Stroller } from './walkers.ts';

type Kind = 'skeleton' | 'zombie' | 'child';
/** Who walks behind whom on the way around the neighborhood. */
const PARADE: readonly Kind[] = [
  'skeleton',
  'child',
  'zombie',
  'zombie',
  'child',
  'skeleton',
  'skeleton',
  'zombie',
  'child',
  'child',
  'skeleton',
  'zombie',
  'zombie',
  'child',
  'skeleton',
  'child',
];

/** A skeleton whose head comes off when it laughs. */
function skeleton(world: World, id: string) {
  const { stage, random } = world;
  const person = new Person(world, randomLook(random, false), null, 1.12, skeletonCostume());
  const head = stage.part(skull(0.2), { parent: person.body, shadow: true });
  const off = new Hop(3.4, 11);
  let spin = 0;
  let taps = 0;
  return {
    person,
    tap() {
      person.cheer();
      off.bounce();
      spin = 1;
      playBones(id, taps++);
    },
    update(dt: number, time: number) {
      off.update(dt);
      spin = off.resting ? 0 : Math.max(0, spin - dt / 0.6);
      head.at(0, HEAD_HEIGHT + off.y, 0.02);
      head.turn(-0.25, (1 - spin) * Math.PI * 2, Math.sin(time * 2.3) * 0.09);
    },
  };
}

/** Skeletons, zombies and children share the sidewalk around the neighborhood. */
export function createPromenade(world: World, town: SpookyTown) {
  const { random, tappable, play, bits } = world;
  const { points, y } = town.promenade;
  const track = new Track(points, true, 0.5);
  const walkers: Stroller[] = [];
  const parade = new Procession(track.length, walkers);
  const place = newSpot();
  const spot = newVector();
  const updates: ((dt: number, time: number) => void)[] = [];

  PARADE.forEach((kind, i) => {
    const me: Stroller = {
      s: ((i + random() * 0.4) / PARADE.length) * track.length,
      speed: { skeleton: 0.52, zombie: 0.46, child: 0.52 }[kind] + random() * 0.04,
      before: kind === 'zombie' ? 0.25 : 0.05,
      behind: 0,
      wait: 0,
      moved: 0,
    };
    walkers.push(me);
    const bony = kind === 'skeleton' ? skeleton(world, `walker${i}`) : null;
    const person =
      bony?.person ??
      (kind === 'zombie'
        ? new Person(world, randomLook(random, false), null, 1.12, zombieCostume(i))
        : new Person(world, randomLook(random, true), null, 1.12));
    person.ground = y;
    track.sample(me.s, place);
    person.heading = Math.atan2(place.tx, place.tz);
    let rest = 5 + random() * 20;
    let taps = i;
    tappable(person.root, 0.55, 0.36, () => {
      me.wait = Math.max(me.wait, 1.6);
      if (bony) bony.tap();
      else {
        person.cheer();
        if (kind === 'child') play(taps++ % 2 ? 'whee' : 'giggle', `spooky${i}`);
        else {
          play('groan', `zombie${i}`);
          const at = person.root.locate(spot, 0, 1.1, 0);
          bits.heart(at.x, at.y, at.z, 2);
        }
      }
    });
    updates.push((dt, time) => {
      rest -= dt;
      if (rest < 0) {
        rest = 10 + random() * 22;
        me.wait = Math.max(me.wait, 1.8 + random() * 1.5);
      }
      track.sample(me.s, place);
      person.root.x = place.x;
      person.root.z = place.z;
      const ahead = Math.atan2(place.tx, place.tz);
      const standing = me.wait > 0.35 && me.moved === 0;
      person.walk(dt, me.moved, standing ? TO_CAMERA : ahead);
      bony?.update(dt, time);
      if (kind === 'zombie' && person.cheering <= 0) {
        // Arms out, and a sway as if on a ship.
        const sway = Math.sin(time * 2.1 + i);
        person.arms[0].turn(-1.45 + sway * 0.12, 0, -0.08);
        person.arms[1].turn(-1.35 - sway * 0.12, 0, 0.08);
        person.body.rz = sway * 0.13;
        person.body.rx = 0.1;
      }
    });
  });

  // The stationmaster, and someone who has been waiting for quite a while.
  const { platform } = town;
  for (const [i, x] of [-1.2, 1].entries()) {
    const waiting = skeleton(world, `station${i}`);
    const { root } = waiting.person;
    root.x = platform.x + x;
    root.z = platform.z + 0.05;
    waiting.person.ground = platform.y;
    waiting.person.heading = TO_CAMERA;
    tappable(root, 0.55, 0.36, () => waiting.tap());
    updates.push((dt, time) => {
      waiting.person.walk(dt, 0, TO_CAMERA + Math.sin(time * 0.6 + i * 2) * 0.6);
      waiting.update(dt, time);
    });
  }

  return (dt: number, time: number) => {
    parade.step(dt);
    for (const update of updates) update(dt, time);
  };
}
