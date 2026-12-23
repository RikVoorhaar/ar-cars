import * as THREE from 'three';
import { easeAngle, PALETTE } from './common.ts';
import { Person, randomLook } from './person.ts';
import { sculpt } from './sculpt.ts';
import { newSpot, Track } from './track.ts';
import { Procession, type Stroller } from './walkers.ts';
import { bridgeHeight, type ZooBridge } from '../zooBridges.ts';
import { Fun, type Zoo } from './zooCreature.ts';
import type { ZooPlan } from './zooPlan.ts';
import { playZoo } from './zooSounds.ts';

const camera = () =>
  sculpt()
    .box(0.17, 0.12, 0.08, 0x3a3550, 0, 0, 0)
    .tube(0.045, 0.045, 0.07, 0x8fd0f5, 0, 0, 0.07, [Math.PI / 2, 0, 0], 7)
    .box(0.05, 0.03, 0.05, PALETTE.red, 0.05, 0.07, 0);

const cone = () =>
  sculpt()
    .cone(0.05, 0.15, 0xe0a860, 0, -0.02, 0, [Math.PI, 0, 0], 6)
    .ball(0.065, 0xff9ec0, 0, 0.08, 0, undefined, 6);

/** Waves and hops, but stays near the ground under a very busy finger. */
function greet(person: Person): void {
  if (person.hop.y < 0.25) person.cheer();
  else person.cheering = 1.5;
}

/** What the visitors need to know about the half across the railways, from the middle of this one. */
export interface OtherHalf {
  plan: ZooPlan;
  x: number;
  z: number;
  bridges: ZooBridge[];
}

/** Families that stroll around the enclosures and stop to point and take pictures. */
function strollers(zoo: Zoo, west: OtherHalf | null): void {
  const { world, plan, root } = zoo;
  const { stage, random } = world;
  const spots = plan.promenade.map(([x, z]) => ({ x, z }));
  // Over one bridge, around the other half and back over the other one.
  if (west) for (const [x, z] of west.plan.promenade) spots.push({ x: x + west.x, z: z + west.z });
  const track = new Track(spots, true, 1);
  const place = newSpot();
  const rooms: { x: number; z: number; hw: number; hd: number }[] = Object.values(plan.rooms);
  if (west)
    for (const { x, z, hw, hd } of Object.values(west.plan.rooms))
      rooms.push({ x: x + west.x, z: z + west.z, hw, hd });
  /** Above the ground, in the zoo's own coordinates. */
  const climb = (x: number, z: number): number => {
    if (!west) return 0;
    const [north, south] = west.bridges as [ZooBridge, ZooBridge];
    return bridgeHeight(root.z + z < (north.east.z + south.east.z) / 2 ? north : south, root.x + x);
  };
  const walkers: Stroller[] = [];
  const group = new Procession(track.length, walkers);
  zoo.updates.push((dt) => group.step(dt));
  const COUNT = west ? 18 : 8;
  for (let i = 0; i < COUNT; i++) {
    const kid = i % 2 === 1;
    // A child right behind each grown-up.
    const me: Stroller = {
      s: ((Math.floor(i / 2) * 2 + (kid ? 0 : 0.42)) / COUNT) * track.length,
      speed: 0.42 + (kid ? 0.1 : 0) + random() * 0.05,
      before: 0.1,
      behind: 0,
      wait: 0,
      moved: 0,
    };
    walkers.push(me);
    const person = new Person(world, randomLook(random, kid), root, kid ? 1.1 : 1.02);
    person.ground = 0.03;
    const snaps = i % 4 === 0;
    const held = snaps ? stage.part(camera(), { parent: person.body }).at(0, 0.62, 0.3) : null;
    const ice =
      i % 4 === 3 ? stage.part(cone(), { parent: person.arms[1] }).at(0, -0.24, 0.05) : null;
    if (ice) ice.rx = 1.2;
    let next = 3 + random() * 9;
    let looking = 0;
    let shot = 0;
    zoo.tappable('visitor', person.root, 0.5, 0.32, () => {
      greet(person);
      me.wait = Math.max(me.wait, 1.6);
      world.play(kid ? 'giggle' : 'hello', `zoo${i}`);
    });
    zoo.updates.push((dt) => {
      next -= dt;
      if (next <= 0 && me.wait <= 0 && person.ground < 0.05) {
        next = 8 + random() * 12;
        me.wait = 2.5 + random() * 2.5;
        shot = 1.1;
        // Looks at whatever is nearest.
        let best = Infinity;
        for (const room of rooms) {
          const dx = room.x - person.root.x;
          const dz = room.z - person.root.z;
          const d = Math.hypot(dx / room.hw, dz / room.hd);
          if (d < best) {
            best = d;
            looking = Math.atan2(dx, dz);
          }
        }
      }
      track.sample(me.s, place);
      person.root.x = place.x;
      person.root.z = place.z;
      person.ground = 0.03 + climb(place.x, place.z);
      const standing = me.wait > 0;
      person.walk(dt, me.moved, standing ? looking : Math.atan2(place.tx, place.tz));
      if (held) {
        held.y = standing ? 0.72 : 0.5;
        held.z = standing ? 0.32 : 0.2;
      }
      if (standing && person.cheering <= 0) {
        const [left, right] = person.arms;
        if (snaps) {
          left.turn(-1.9, 0.35, 0);
          right.turn(-1.9, -0.35, 0);
          if (shot > 0 && (shot -= dt) <= 0) zoo.puff(person.body, 0, 0.75, 0.42, 0.16);
        } else right.turn(-1.75 + Math.sin(me.wait * 6) * 0.12, 0, 0.15);
      }
    });
  }
}

/** A striped cart with a parasol; every tap serves another ice cream. */
function iceCart(zoo: Zoo): void {
  const { world, plan, root } = zoo;
  const { stage, random } = world;
  const [x, z] = plan.place(-1.15, 3.95);
  const cart = sculpt().box(0.85, 0.42, 0.46, 0xffffff, 0, 0.42, 0);
  for (let i = 0; i < 4; i++) cart.box(0.106, 0.43, 0.47, PALETTE.pink, -0.32 + i * 0.213, 0.42, 0);
  cart
    .box(0.95, 0.06, 0.56, 0xfff1d6, 0, 0.66, 0)
    .bar([0.34, 0.6, -0.15], [0.34, 1.55, -0.15], 0.025, 0xffffff, 5);
  for (const wx of [-0.27, 0.27])
    cart
      .tube(0.15, 0.15, 0.06, 0x5b5470, wx, 0.15, 0.25, [Math.PI / 2, 0, 0], 10)
      .tube(0.06, 0.06, 0.07, PALETTE.yellow, wx, 0.15, 0.26, [Math.PI / 2, 0, 0], 6);
  const colors = [0xff9ec0, 0xfff1b8, 0x9b6a4a];
  colors.forEach((c, i) => cart.ball(0.1, c, -0.32 + i * 0.18, 0.7, 0.08, [1, 0.7, 1], 6));
  const turn = zoo.front;
  const me = stage.part(cart, { parent: root, shadow: true }).at(x, 0, z).turn(0, turn, 0);
  const parasol = sculpt();
  for (let i = 0; i < 8; i++) {
    const g = [i % 2 ? 0xffffff : PALETTE.pink] as const;
    parasol.add(
      new THREE.ConeGeometry(0.62, 0.26, 1, 1, true, (i / 8) * Math.PI * 2, Math.PI / 4),
      g[0],
    );
  }
  const shade = stage.part(parasol, { parent: me, shadow: true }).at(0.34, 1.6, -0.15);
  const big = stage
    .part(
      sculpt()
        .cone(0.15, 0.42, 0xe0a860, 0, 0, 0, [Math.PI, 0, 0], 8)
        .ball(0.17, 0xff9ec0, 0, 0.27, 0, undefined, 8)
        .ball(0.14, 0xfff1b8, 0, 0.47, 0, undefined, 7)
        .dot(0.05, 0xf2414f, 0, 0.62, 0),
      { parent: me, shadow: true },
    )
    .at(-0.18, 0.9, 0);
  big.visible = false;
  const seller = new Person(
    world,
    { ...randomLook(random, false), hat: 'cap', hatColor: 0xffffff, top: PALETTE.pink },
    root,
  );
  seller.root.at(x - Math.sin(turn) * 0.55, 0, z - Math.cos(turn) * 0.55);
  seller.heading = turn;
  const fun = new Fun(1.8, 9);
  zoo.tappable('ice cream', me, 0.8, 0.7, () => {
    fun.start();
    greet(seller);
    world.play('twinkle', 'zoo-ice');
  });
  zoo.updates.push((dt, time) => {
    fun.update(dt);
    seller.walk(dt, 0, turn + Math.sin(time * 0.6) * 0.3);
    shade.ry = time * 0.25;
    big.visible = fun.level > 0.02;
    big.y = 0.8 + fun.level * 0.35 + Math.abs(Math.sin(time * 6)) * 0.12 * fun.level;
    big.scale(Math.max(0.01, fun.level));
    big.ry = time * 5;
  });
}

/** Rings a bell: feeding time for everybody, one enclosure after the other. */
function keeper(zoo: Zoo): void {
  const { world, plan, root } = zoo;
  const { stage, random } = world;
  const [x, z] = plan.place(1.25, 4.05);
  const person = new Person(
    world,
    {
      ...randomLook(random, false),
      hat: 'sun',
      hatColor: 0x4f8f4a,
      top: 0x5a9e54,
      bottom: 0x8a6a45,
      dress: false,
    },
    root,
    1.08,
  );
  person.root.at(x, 0, z);
  person.heading = zoo.front;
  const bucket = stage
    .part(
      sculpt()
        .tube(0.17, 0.13, 0.24, PALETTE.steel, 0, 0.12, 0, undefined, 9)
        .cone(0.05, 0.22, 0xff8a2b, -0.05, 0.27, 0.02, [0.4, 0, 0.5], 5)
        .cone(0.05, 0.22, 0xff8a2b, 0.06, 0.28, -0.02, [-0.3, 0, -0.4], 5)
        .dot(0.07, 0x5cc84f, 0, 0.27, 0.07),
      { parent: root, shadow: true },
    )
    .at(x + plan.near * 0.38, 0, z + 0.12);
  let rest = 0;
  const ring = () => {
    greet(person);
    playZoo('bell', 'keeper');
    if (rest > 0) return;
    rest = 3;
    zoo.feasts.forEach((feast, i) => feast((i % 9) * 0.16));
  };
  zoo.tappable('keeper', person.root, 0.5, 0.45, ring);
  let heading = person.heading;
  zoo.updates.push((dt, time) => {
    rest = Math.max(0, rest - dt);
    heading = easeAngle(heading, zoo.front + Math.sin(time * 0.35) * 0.8, 3, dt);
    person.walk(dt, 0, heading);
    bucket.rz = rest > 0 ? Math.sin(time * 20) * 0.12 * (rest / 3) : 0;
  });
}

function benches(zoo: Zoo): void {
  const { world, plan, root } = zoo;
  const { stage, random } = world;
  for (const [i, bx] of [-7.7, 5.1].entries()) {
    const x = plan.near * bx * plan.u;
    const z = plan.depth / 2 - 0.62;
    const s = sculpt();
    for (const k of [0, 1]) s.box(1.1, 0.04, 0.13, 0xd1935a, 0, 0.27, k * 0.15 - 0.07);
    s.box(1.1, 0.12, 0.04, 0xd1935a, 0, 0.45, -0.17).box(
      0.06,
      0.5,
      0.06,
      0x6a6480,
      -0.45,
      0.25,
      -0.17,
    );
    s.box(0.06, 0.5, 0.06, 0x6a6480, 0.45, 0.25, -0.17)
      .box(0.06, 0.27, 0.06, 0x6a6480, -0.45, 0.13, 0.1)
      .box(0.06, 0.27, 0.06, 0x6a6480, 0.45, 0.13, 0.1);
    stage.part(s, { parent: root, shadow: true }).at(x, 0, z).fix();
    const kid = i === 1;
    const person = new Person(world, randomLook(random, kid), root, kid ? 1.1 : 1);
    person.root.at(x + 0.2, kid ? 0.1 : 0.06, z + 0.02);
    const cream = stage.part(cone(), { parent: person.arms[1] }).at(0, -0.25, 0.05);
    cream.rx = 1.9;
    zoo.tappable('visitor', person.root, 0.5, 0.4, () => {
      greet(person);
      world.play(kid ? 'whee' : 'hello', `bench${i}`);
    });
    zoo.updates.push((dt, time) => {
      person.sit(dt);
      if (person.cheering <= 0) person.arms[1].turn(-1.7 + Math.sin(time * 2 + i) * 0.25, -0.5, 0);
    });
  }
}

export function createVisitors(zoo: Zoo, west: OtherHalf | null): void {
  strollers(zoo, west);
  iceCart(zoo);
  keeper(zoo);
  benches(zoo);
}
