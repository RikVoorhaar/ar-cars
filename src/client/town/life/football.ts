import * as THREE from 'three';
import { easeAngle, newVector, openPlot, PALETTE } from './common.ts';
import type { Actor, World } from './common.ts';
import { Person, randomLook } from './person.ts';
import { sculpt } from './sculpt.ts';

const SHOT = 0.5;

/** Two teams of three passing a ball around. A tap is always a goal. */
export function createFootball(world: World): Actor {
  const { stage, effects, random } = world;
  const { root, width: w, depth: d } = openPlot(world, world.layout.sites.football);
  const X = w / 2 - 0.55;
  const Z = d / 2 - 0.35;
  const spot = newVector();

  const pitch = sculpt();
  const stripes = 6;
  for (let i = 0; i < stripes; i++)
    pitch.add(
      new THREE.PlaneGeometry((2 * X) / stripes, 2 * Z).rotateX(-Math.PI / 2),
      i % 2 ? 0x7ccf52 : 0x8bdc60,
      -X + ((i + 0.5) * 2 * X) / stripes,
      0.012,
      0,
    );
  const line = (lw: number, ld: number, x: number, z: number) =>
    pitch.add(new THREE.PlaneGeometry(lw, ld).rotateX(-Math.PI / 2), 0xffffff, x, 0.022, z);
  for (const s of [-1, 1]) {
    line(2 * X, 0.07, 0, s * Z);
    line(0.07, 2 * Z, s * X, 0);
    line(0.06, 1.9, s * (X - 0.95), 0);
    line(0.95, 0.06, s * (X - 0.475), 0.95);
    line(0.95, 0.06, s * (X - 0.475), -0.95);
  }
  line(0.07, 2 * Z, 0, 0);
  pitch.add(new THREE.RingGeometry(0.62, 0.69, 26).rotateX(-Math.PI / 2), 0xffffff, 0, 0.022, 0);
  const field = stage.part(pitch, { parent: root }).fix();

  const goals = [-1, 1].map((s) => {
    const g = sculpt();
    for (const z of [-0.72, 0.72]) g.bar([0, 0, z], [0, 0.95, z], 0.05, 0xffffff, 6);
    g.bar([0, 0.95, -0.76], [0, 0.95, 0.76], 0.05, 0xffffff, 6);
    for (let i = 0; i <= 6; i++) {
      const z = -0.72 + i * 0.24;
      g.bar([0, 0.95, z], [0.42, 0, z], 0.011, 0xe8f0fa, 3);
    }
    for (let i = 1; i < 4; i++)
      g.bar(
        [i * 0.105, 0.95 - i * 0.24, -0.72],
        [i * 0.105, 0.95 - i * 0.24, 0.72],
        0.011,
        0xe8f0fa,
        3,
      );
    const part = stage.part(g, { parent: root, shadow: true });
    return part.at(s * X, 0, 0).turn(0, s > 0 ? 0 : Math.PI, 0);
  });
  const bulge = [0, 0];

  const HOMES = [
    [-0.62, -0.5],
    [-0.3, 0.5],
    [0.28, -0.42],
    [0.64, 0.4],
    [-0.02, 0.02],
    [0.05, 0.78],
  ] as const;
  const kids = HOMES.map(([x, z], i) => {
    const person = new Person(
      world,
      {
        ...randomLook(random, true),
        hat: 'none',
        dress: false,
        top: i % 2 ? PALETTE.blue : PALETTE.red,
        bottom: 0xffffff,
      },
      root,
      1.05,
    );
    const kid = { person, x: x * X, z: z * Z, hx: x * X, hz: z * Z, kick: 0 };
    person.root.at(kid.x, 0, kid.z);
    return kid;
  });

  const ballShape = sculpt().ball(0.13, 0xffffff, 0, 0, 0, undefined, 8);
  for (const [x, y, z] of [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ] as const)
    ballShape.ball(0.055, 0x3a3550, x * 0.092, y * 0.092, z * 0.092, undefined, 5);
  const ball = stage.part(ballShape, { parent: root, shadow: true }).at(0, 0.13, 0);

  /** The ball flies from one place to another; `to` is a kid, or null for a goal. */
  const flight = { fromX: 0, fromZ: 0, toX: 0, toZ: 0, t: 1, time: 1, high: 0.3 };
  let receiver = 0;
  let rest = 0.5;
  let shooting = -1;
  let side = 1;
  let party = 0;

  const send = (toX: number, toZ: number, time: number, high: number) => {
    flight.fromX = ball.x;
    flight.fromZ = ball.z;
    flight.toX = toX;
    flight.toZ = toZ;
    flight.t = 0;
    flight.time = time;
    flight.high = high;
  };
  const shoot = () => {
    world.play('goal', 'football');
    for (const kid of kids) kid.person.cheer();
    if (shooting >= 0 && flight.t < 1) return; // this one is already on its way in
    side = -side;
    shooting = side > 0 ? 1 : 0;
    send(side * (X + 0.2), (random() - 0.5) * 0.8, SHOT, 0.5);
  };
  world.tappable(field, 0.3, Math.min(X, Z) * 0.9, shoot);
  for (const goal of goals) world.tappable(goal, 0.5, 0.6, shoot);
  world.tappable(ball, 0, 0.4, shoot);

  return {
    update(dt, time) {
      if (party > 0) party -= dt;
      if (flight.t < 1) {
        flight.t = Math.min(1, flight.t + dt / flight.time);
        const { t } = flight;
        ball.x = flight.fromX + (flight.toX - flight.fromX) * t;
        ball.z = flight.fromZ + (flight.toZ - flight.fromZ) * t;
        ball.y = 0.13 + 4 * flight.high * t * (1 - t);
        ball.rx += dt * 9;
        ball.ry += dt * 4;
        if (t >= 1) {
          rest = 0.25 + random() * 0.5;
          if (shooting >= 0) {
            bulge[shooting] = 1;
            ball.locate(spot);
            goals[shooting]!.locate(spot, 0, 1.1, 0);
            effects.confetti(spot);
            shooting = -1;
            rest = 1.3;
            party = 1.3;
          } else kids[receiver]!.kick = 0.35;
        }
      } else {
        rest -= dt;
        if (rest <= 0) {
          let next = Math.floor(random() * (kids.length - 1));
          if (next >= receiver) next++;
          receiver = next;
          const kid = kids[next]!;
          const distance = Math.hypot(kid.x - ball.x, kid.z - ball.z);
          send(kid.x * 0.94, kid.z * 0.94 + 0.12, 0.45 + distance * 0.14, 0.12 + distance * 0.1);
        }
      }
      goals.forEach((goal, i) => {
        bulge[i] = Math.max(0, bulge[i]! - dt * 1.6);
        goal.sx = 1 + Math.sin(bulge[i]! * 14) * bulge[i]! * 0.35;
      });
      kids.forEach((kid, i) => {
        // Everybody trots around a little, each in a loop of its own.
        const a = time * (0.55 + i * 0.07) + i * 1.9;
        const x = kid.hx + Math.cos(a) * 0.42;
        const z = kid.hz + Math.sin(a * 1.3) * 0.3;
        const moved = party > 0 ? 0 : Math.min(dt * 1.2, Math.hypot(x - kid.x, z - kid.z));
        if (moved > 0) {
          kid.x = x;
          kid.z = z;
        }
        const { person } = kid;
        person.root.x = kid.x;
        person.root.z = kid.z;
        const look = Math.atan2(ball.x - kid.x, ball.z - kid.z);
        person.walk(dt, moved, easeAngle(person.heading, look, 9, dt));
        if (kid.kick > 0) {
          kid.kick -= dt;
          person.legs[1].rx = -Math.sin((kid.kick / 0.35) * Math.PI) * 1.4;
        }
        if (party > 0 && person.hop.resting) person.hop.bounce(0.6 + (i % 3) * 0.1);
      });
    },
  };
}
