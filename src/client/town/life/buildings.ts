import * as THREE from 'three';
import type { LifeSound } from '../../audio.ts';
import type { CityLayout } from '../layoutTypes.ts';
import { BRIGHT, pick, TO_CAMERA } from './common.ts';
import type { Actor, World } from './common.ts';
import { Person, randomLook } from './person.ts';
import { sculpt } from './sculpt.ts';
import type { Part } from './stage.ts';

type Building = CityLayout['buildings'][number];

const SHOW = 2.4;
const STARS = 16;

/** Somebody who pops out of a roof. `size` is how much of it comes out. */
interface Guest {
  part: Part;
  size: number;
  sound: LifeSound | null;
  /** The building it is in, and how long it stays out. */
  host: Building | null;
  left: number;
  y: number;
  wave(dt: number, time: number): void;
}

/** What ordinary buildings do when tapped: a doorbell, stars, and somebody on the roof. */
export function createBuildings(world: World): Actor {
  const { stage, bits, random, layout } = world;

  const animal = (shape: ReturnType<typeof sculpt>, size: number, sound: LifeSound): Guest => {
    const part = stage.part(shape);
    return {
      part,
      size,
      sound,
      host: null,
      left: 0,
      y: 0,
      wave(_dt, time) {
        part.rz = Math.sin(time * 9) * 0.13;
      },
    };
  };
  const eyes = (s: ReturnType<typeof sculpt>, x: number, y: number, z: number, r = 0.045) =>
    s.ball(r, 0x2b2430, -x, y, z, [1, 1.3, 0.6], 6).ball(r, 0x2b2430, x, y, z, [1, 1.3, 0.6], 6);
  const cat = eyes(
    sculpt()
      .ball(0.26, 0xff9f43, 0, 0.2, 0, [0.9, 1.15, 0.8], 9)
      .ball(0.27, 0xff9f43, 0, 0.62, 0.04, [1.1, 0.95, 0.95], 10)
      .cone(0.1, 0.2, 0xff9f43, -0.18, 0.9, 0.02, [0, 0, 0.25], 4)
      .cone(0.1, 0.2, 0xff9f43, 0.18, 0.9, 0.02, [0, 0, -0.25], 4)
      .ball(0.1, 0xffffff, 0, 0.55, 0.26, [1.3, 0.8, 0.6], 7)
      .dot(0.035, 0xff6f91, 0, 0.6, 0.33)
      .bar([-0.12, 0.55, 0.3], [-0.34, 0.6, 0.24], 0.009, 0xffffff, 3)
      .bar([0.12, 0.55, 0.3], [0.34, 0.6, 0.24], 0.009, 0xffffff, 3)
      .ball(0.08, 0xffffff, -0.2, 0.28, 0.2, undefined, 6)
      .ball(0.08, 0xffffff, 0.2, 0.28, 0.2, undefined, 6),
    0.11,
    0.68,
    0.28,
  );
  const bear = eyes(
    sculpt()
      .ball(0.32, 0xb5714a, 0, 0.2, 0, [1, 1.1, 0.85], 9)
      .ball(0.29, 0xb5714a, 0, 0.66, 0.03, undefined, 10)
      .ball(0.1, 0xb5714a, -0.22, 0.9, 0, undefined, 6)
      .ball(0.1, 0xb5714a, 0.22, 0.9, 0, undefined, 6)
      .ball(0.13, 0xf0cfa8, 0, 0.58, 0.25, [1.1, 0.85, 0.8], 7)
      .dot(0.05, 0x2b2430, 0, 0.64, 0.36)
      .ball(0.1, 0xb5714a, -0.36, 0.38, 0.12, [0.8, 1.5, 0.8], 6)
      .ball(0.1, 0xb5714a, 0.36, 0.38, 0.12, [0.8, 1.5, 0.8], 6),
    0.11,
    0.73,
    0.28,
  );
  const owl = eyes(
    sculpt()
      .ball(0.3, 0x9b7bd4, 0, 0.42, 0, [1, 1.25, 0.9], 10)
      .ball(0.14, 0xffffff, -0.12, 0.62, 0.2, [1, 1, 0.5], 8)
      .ball(0.14, 0xffffff, 0.12, 0.62, 0.2, [1, 1, 0.5], 8)
      .cone(0.055, 0.13, 0xffa51f, 0, 0.52, 0.3, [Math.PI / 2 + 0.4, 0, 0], 4)
      .cone(0.08, 0.2, 0x9b7bd4, -0.18, 0.84, 0, [0, 0, 0.35], 4)
      .cone(0.08, 0.2, 0x9b7bd4, 0.18, 0.84, 0, [0, 0, -0.35], 4)
      .ball(0.17, 0xe4d8ff, 0, 0.32, 0.16, [1, 1.1, 0.7], 7)
      .ball(0.15, 0x7a5cb8, -0.29, 0.42, 0, [0.45, 1.4, 0.8], 6)
      .ball(0.15, 0x7a5cb8, 0.29, 0.42, 0, [0.45, 1.4, 0.8], 6),
    0.12,
    0.62,
    0.29,
    0.055,
  );
  const people = [0, 1, 2].map((i): Guest => {
    const person = new Person(
      world,
      { ...randomLook(random, i === 1), hat: i === 2 ? 'cap' : 'none' },
      null,
      1.15,
    );
    return {
      part: person.root,
      size: 0.75,
      sound: null,
      host: null,
      left: 0,
      y: 0,
      wave(dt) {
        const { y } = person.root;
        person.cheering = 1;
        person.ground = 0;
        person.walk(dt, 0, TO_CAMERA);
        person.root.y = y;
      },
    };
  });
  const animals = [animal(cat, 0.85, 'meow'), animal(bear, 0.9, 'dino'), animal(owl, 0.9, 'tweet')];
  const guests = [people[0]!, animals[0]!, people[1]!, animals[1]!, people[2]!, animals[2]!];
  for (const guest of guests) {
    guest.part.visible = false;
    guest.part.ry = TO_CAMERA;
  }
  let nextGuest = 0;

  /** Somebody comes up; hammering keeps the same one bouncing. */
  function invite(building: Building): Guest {
    let guest = guests.find((g) => g.host === building && g.left > 0);
    if (guest) {
      guest.left = SHOW - 0.35;
      return guest;
    }
    guest = guests.find((g, i) => g.left <= 0 && i === nextGuest % guests.length);
    guest ??= guests.reduce((a, b) => (a.left <= b.left ? a : b));
    nextGuest++;
    guest.host = building;
    guest.left = SHOW;
    guest.y = 0;
    const { part } = guest;
    part.x = building.x;
    part.z = building.z;
    part.visible = true;
    return guest;
  }

  // Stars that wind their way up around one tower at a time, whatever its shape.
  const stars = Array.from({ length: STARS }, (_, i) => {
    const part = stage.part(sculpt().add(starShape(), 0xffffff));
    part.tint(i % 3 ? 0xffe14d : [0xff8fb0, 0x8fe3ff][(i / 3) % 2]!, 1.35);
    part.visible = false;
    return part;
  });
  let climb = 0;
  let starTower: Building | null = null;
  function sendStars(tower: Building): void {
    // Tapped again on their way up: they just go on, or hammering would keep them at the door.
    if (starTower === tower && climb < 1.2) return;
    starTower = tower;
    climb = 0;
  }

  layout.buildings.forEach((building, i) => {
    const { kind, x, z, width, depth, height } = building;
    if (kind === 'church' || kind === 'orthodox') return; // have their own bells
    // A handle in the middle, so that the target sits on the walls rather than on the doorstep.
    const handle = stage.part(null).at(x, 0, z).fix();
    const hearts = () => bits.heart(x, height + 0.5, z, 2);
    let taps = i;
    const reach = Math.min(1.3, (Math.min(width, depth) / 2) * 1.05);
    const react = () => {
      taps++;
      const seed = `building${i}`;
      if (kind === 'tower') {
        sendStars(building);
        world.play('tower', seed);
        if (taps % 2) invite(building);
        else bits.note(x, height + 0.6, z, 4);
        return;
      }
      const guest = invite(building);
      if (kind === 'shop') {
        world.play('shop', seed);
        for (let k = 0; k < 3; k++)
          bits.splash(x, height + 0.7, z, 5, 3.4, 1.4, pick(BRIGHT, random));
      } else if (kind === 'station') {
        world.play('station', seed);
        bits.note(x, height + 0.8, z, 4);
      } else {
        // First the doorbell, then whoever opened.
        world.play(taps % 2 && guest.sound ? guest.sound : 'dingdong', seed);
        hearts();
      }
    };
    // Tall towers can be hit at any height.
    const levels = kind === 'tower' ? Math.max(1, Math.round(height / 2)) : 1;
    for (let k = 0; k < levels; k++)
      world.tappable(handle, (height * (k + 0.6)) / levels, reach, react);
  });

  return {
    update(dt, time) {
      for (const guest of guests) {
        if (guest.left <= 0 || !guest.host) continue;
        guest.left -= dt;
        const { part, host } = guest;
        if (guest.left <= 0) {
          part.visible = false;
          guest.host = null;
          continue;
        }
        const age = SHOW - guest.left;
        const t = Math.min(1, age * 4);
        // Comes up with a little overshoot, and sinks back at the end.
        const out = Math.min(t * (1 + 0.55 * Math.sin(t * Math.PI)), guest.left * 5);
        const roof = host.kind === 'tower' ? 0.1 : Math.min(host.width, host.depth) * 0.5;
        part.y = host.height + roof - guest.size + out * guest.size;
        part.y += Math.abs(Math.sin(time * 7)) * 0.08 * out;
        guest.wave(dt, time);
      }
      if (starTower) {
        climb += dt;
        const { x, z, width, depth, height } = starTower;
        const reach = Math.max(width, depth) * 0.62 + 0.25;
        let busy = false;
        for (let i = 0; i < stars.length; i++) {
          const part = stars[i]!;
          const t = (climb - i * 0.055) / 1.5;
          part.visible = t > 0 && t < 1;
          busy ||= t < 1;
          if (!part.visible) continue;
          const a = TO_CAMERA + t * Math.PI * 3.5 + (i % 2) * Math.PI;
          // At the top they close in over the roof.
          const r = reach * Math.min(1, t * 8, (1 - t) * 5 + 0.15);
          part.at(x + Math.sin(a) * r, 0.3 + t * (height + 0.6), z + Math.cos(a) * r);
          part.turn(-0.5, TO_CAMERA, climb * 5 + i);
          part.scale(0.42 * Math.min(1, t * 8, (1 - t) * 8));
        }
        if (!busy) starTower = null;
      }
    },
  };
}

function starShape(): THREE.BufferGeometry {
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 5) * Math.PI;
    const r = i % 2 ? 0.27 : 0.55;
    if (i === 0) star.moveTo(0, r);
    else star.lineTo(Math.sin(a) * r, Math.cos(a) * r);
  }
  return new THREE.ExtrudeGeometry(star, { depth: 0.14, bevelEnabled: false });
}
