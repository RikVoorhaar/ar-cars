import * as THREE from 'three';
import type { CityLayout } from '../layoutTypes.ts';
import { BRIGHT, clamp, Hop, newVector, PALETTE } from './common.ts';
import type { Actor, World } from './common.ts';
import { Consist } from './railConsist.ts';
import { RailRun, type RailTrain } from './railRun.ts';
import { OLD_ENGINE, oldEngine, WAGON, wagon } from './railStock.ts';
import { RAIL_TOP, trackShape } from './railTrack.ts';
import { sculpt, type Sculpt } from './sculpt.ts';
import { newSpot, type Track } from './track.ts';

const CRUISE = 2.9;
const STOP = 5;
/** Lengths from the front, engine first, and the space between two of them. */
const LENGTHS = [2.1, 1.75, 1.75, 1.75, 1.75, 1.75] as const;
const GAP = 0.22;
/** Middle of every vehicle, behind the nose of the engine. */
export const OFFSETS: readonly number[] = LENGTHS.map(
  (length, i) => LENGTHS.slice(0, i).reduce((sum, l) => sum + l + GAP, 0) + length / 2,
);
const TRAIN = OFFSETS[OFFSETS.length - 1]! + LENGTHS[LENGTHS.length - 1]! / 2;

/** Keeps the time table: around and around, with a stop at the station. */
export class TrainRun {
  /** The whole line; scanned trains join it. */
  readonly line: RailRun;
  private readonly train: RailTrain;

  constructor(layout: Pick<CityLayout, 'railway' | 'station'>) {
    const { railway, station } = layout;
    this.line = new RailRun(
      { points: railway, stations: [railway[station] ? station : 0], tunnels: [] },
      { length: TRAIN, trains: 1, cruise: CRUISE, dwell: STOP, accelerate: 1.1 },
    );
    this.train = this.line.trains[0]!;
  }

  get track(): Track {
    return this.line.track;
  }
  /** Where the nose of the engine is, along the track. */
  get s(): number {
    return this.train.s % this.track.length;
  }
  get speed(): number {
    return this.train.speed;
  }
  /** Seconds it still stands at the station. */
  get wait(): number {
    return this.train.wait;
  }

  rush(): void {
    this.line.rush(this.train);
  }

  /** Returns how far it moved. */
  update(dt: number): number {
    this.line.update(dt);
    return this.train.moved;
  }
}

const RAIL = RAIL_TOP;
const WHEEL = 0.19;

function engineShape(): Sculpt {
  const s = sculpt()
    .box(0.74, 0.16, 2.0, 0x3a3550, 0, 0.36, 0)
    .tube(0.33, 0.33, 1.2, PALETTE.red, 0, 0.76, 0.32, [Math.PI / 2, 0, 0], 12)
    .tube(0.35, 0.35, 0.09, PALETTE.yellow, 0, 0.76, 0.05, [Math.PI / 2, 0, 0], 12)
    .tube(0.35, 0.35, 0.09, PALETTE.yellow, 0, 0.76, 0.6, [Math.PI / 2, 0, 0], 12)
    .tube(0.29, 0.34, 0.08, 0x3a3550, 0, 0.76, 0.95, [Math.PI / 2, 0, 0], 12)
    // The cab, with the driver looking out.
    .box(0.84, 0.75, 0.68, PALETTE.blue, 0, 0.8, -0.58)
    .box(0.88, 0.32, 0.36, 0xfff3cf, 0, 1.0, -0.58)
    .box(1.02, 0.09, 0.9, PALETTE.yellow, 0, 1.4, -0.58);
  for (const x of [-0.37, 0.37])
    for (const z of [-0.29, -0.87]) s.box(0.07, 0.24, 0.08, PALETTE.blue, x, 1.27, z);
  s.ball(0.17, 0xffd9b8, 0.18, 1.16, -0.5, undefined, 8)
    .dome(0.185, PALETTE.blue, 0.18, 1.2, -0.5, 0.5, undefined, 8)
    // Chimney, domes, lamp and a friendly face.
    .tube(0.15, 0.11, 0.42, 0x3a3550, 0, 1.24, 0.66, undefined, 9)
    .tube(0.18, 0.16, 0.09, PALETTE.yellow, 0, 1.47, 0.66, undefined, 9)
    .dome(0.16, PALETTE.yellow, 0, 1.05, 0.18, 0.5, undefined, 9)
    .ball(0.1, 0xffffff, -0.13, 0.85, 0.97, [1, 1.2, 0.5], 7)
    .ball(0.1, 0xffffff, 0.13, 0.85, 0.97, [1, 1.2, 0.5], 7)
    .dot(0.05, 0x2b2430, -0.115, 0.85, 1.03, [1, 1.3, 0.6])
    .dot(0.05, 0x2b2430, 0.115, 0.85, 1.03, [1, 1.3, 0.6])
    .ball(0.06, PALETTE.yellow, 0, 0.73, 1.02, undefined, 6)
    .ring(0.12, 0.022, 0xffffff, 0, 0.68, 0.995, [0, 0, Math.PI], 8, Math.PI);
  // The cow catcher.
  s.add(
    new THREE.CylinderGeometry(0.2, 0.46, 0.24, 4, 1).rotateY(Math.PI / 4),
    PALETTE.yellow,
    0,
    0.27,
    0.95,
    [0, 0, 0],
    [1.1, 1, 0.55],
  );
  return s;
}

function wagonShape(kind: number): Sculpt {
  const color = [PALETTE.green, PALETTE.yellow, PALETTE.purple, PALETTE.orange, PALETTE.red][kind]!;
  const s = sculpt()
    .box(0.72, 0.12, 1.7, 0x3a3550, 0, 0.34, 0)
    .box(0.1, 0.07, 0.3, 0x3a3550, 0, 0.34, 0.95);
  if (kind === 0) {
    // Passengers behind big windows.
    s.box(0.84, 0.42, 1.66, color, 0, 0.6, 0);
    s.box(0.96, 0.09, 1.8, 0xffffff, 0, 1.28, 0);
    for (const z of [-0.78, -0.26, 0.26, 0.78])
      for (const x of [-0.38, 0.38]) s.box(0.07, 0.46, 0.07, color, x, 1.02, z);
    for (const [i, z] of [-0.52, 0, 0.52].entries())
      for (const x of [-0.18, 0.18]) {
        const n = i * 2 + (x > 0 ? 1 : 0);
        s.ball(0.15, [0xffd9b8, 0x8a5533, 0xe0a071][n % 3]!, x, 0.95, z, undefined, 7);
        s.dome(
          0.165,
          [0x3b2a20, 0xf2c14e, PALETTE.red, 0xb5652b][n % 4]!,
          x,
          0.97,
          z,
          0.48,
          undefined,
          7,
        );
      }
    return s;
  }
  s.box(0.84, 0.36, 1.66, color, 0, 0.57, 0);
  s.box(0.9, 0.07, 1.72, 0xffffff, 0, 0.77, 0);
  if (kind === 1) {
    // A giraffe travels in the open one, together with an elephant.
    const spots = 0xb5714a;
    s.ball(0.24, 0xffd257, 0, 0.85, 0.35, [1, 0.8, 1.3], 8)
      .tube(0.085, 0.12, 0.95, 0xffd257, 0, 1.35, 0.52, [0.12, 0, 0], 7)
      .ball(0.15, 0xffd257, 0, 1.86, 0.64, [0.85, 0.85, 1.35], 8)
      .ball(0.09, 0xffe9b5, 0, 1.81, 0.81, undefined, 6)
      .dot(0.03, 0x2b2430, -0.11, 1.92, 0.68)
      .dot(0.03, 0x2b2430, 0.11, 1.92, 0.68)
      .bar([-0.06, 1.95, 0.56], [-0.07, 2.12, 0.54], 0.02, spots, 4)
      .bar([0.06, 1.95, 0.56], [0.07, 2.12, 0.54], 0.02, spots, 4)
      .ball(0.04, spots, -0.07, 2.13, 0.54, undefined, 5)
      .ball(0.04, spots, 0.07, 2.13, 0.54, undefined, 5);
    for (const [x, y, z] of [
      [0.09, 1.15, 0.52],
      [0.08, 1.45, 0.55],
      [-0.07, 1.3, 0.57],
      [0.0, 1.62, 0.63],
      [0.2, 0.9, 0.3],
    ] as const)
      s.dot(0.055, spots, x, y, z);
    s.ball(0.3, 0x9fb1c9, 0, 0.98, -0.38, [1, 0.95, 1], 8)
      .ball(0.2, 0x9fb1c9, 0, 1.18, -0.16, undefined, 8)
      .ball(0.17, 0xb9c8dc, -0.24, 1.2, -0.2, [0.9, 1.1, 0.35], 7)
      .ball(0.17, 0xb9c8dc, 0.24, 1.2, -0.2, [0.9, 1.1, 0.35], 7)
      .bar([0, 1.12, 0.0], [0, 1.0, 0.12], 0.06, 0x9fb1c9, 6)
      .dot(0.03, 0x2b2430, -0.09, 1.25, 0.01)
      .dot(0.03, 0x2b2430, 0.09, 1.25, 0.01);
  } else if (kind === 2) {
    // Candy balls.
    for (let i = 0; i < 13; i++)
      s.ball(
        0.17,
        BRIGHT[i % BRIGHT.length]!,
        ((i % 3) - 1) * 0.24,
        0.86 + (i > 8 ? 0.2 : 0),
        i > 8 ? (i - 10.5) * 0.32 : (Math.floor(i / 3) - 1) * 0.5 + (i % 2) * 0.1,
        undefined,
        6,
      );
  } else if (kind === 4) {
    // The guard's van, with a lookout on top, a red lamp behind and the guard's dog.
    s.box(0.8, 0.62, 1.12, color, 0, 1.08, 0.14)
      .box(0.84, 0.26, 0.86, 0xfff3cf, 0, 1.12, 0.14)
      .box(0.96, 0.08, 1.8, PALETTE.blue, 0, 1.42, 0)
      .box(0.56, 0.24, 0.5, color, 0, 1.56, 0.14)
      .box(0.6, 0.12, 0.38, 0xfff3cf, 0, 1.57, 0.14)
      .box(0.68, 0.07, 0.64, PALETTE.blue, 0, 1.71, 0.14)
      .ball(0.09, 0xff5040, 0, 1.28, -0.86, undefined, 6);
    for (const x of [-0.36, 0.36]) s.box(0.05, 0.6, 0.05, 0xffffff, x, 1.1, -0.8);
    s.ball(0.17, 0xd9985f, 0.12, 0.98, -0.62, [1, 1, 0.9], 7)
      .ball(0.15, 0xe8ab72, 0.12, 1.16, -0.74, undefined, 7)
      .ball(0.08, 0xfff1dc, 0.12, 1.12, -0.87, undefined, 5)
      .dot(0.03, 0x2b2430, 0.12, 1.14, -0.95);
    for (const side of [-1, 1])
      s.ball(0.07, 0x8a5533, 0.12 + side * 0.15, 1.16, -0.72, [0.6, 1.4, 0.8], 5).dot(
        0.024,
        0x2b2430,
        0.12 + side * 0.06,
        1.2,
        -0.87,
      );
  } else {
    // Presents.
    s.box(0.5, 0.44, 0.5, PALETTE.pink, 0, 1.02, -0.45)
      .box(0.52, 0.45, 0.1, 0xffffff, 0, 1.02, -0.45)
      .box(0.1, 0.45, 0.52, 0xffffff, 0, 1.02, -0.45)
      .ball(0.09, PALETTE.yellow, -0.07, 1.3, -0.45, undefined, 5)
      .ball(0.09, PALETTE.yellow, 0.07, 1.3, -0.45, undefined, 5)
      .box(0.42, 0.32, 0.42, PALETTE.blue, 0.1, 0.95, 0.12)
      .box(0.44, 0.33, 0.09, PALETTE.yellow, 0.1, 0.95, 0.12)
      .box(0.42, 0.6, 0.36, PALETTE.green, -0.08, 1.1, 0.58)
      .box(0.44, 0.61, 0.09, PALETTE.red, -0.08, 1.1, 0.58);
  }
  return s;
}

/** The green engine from the rail yard with its three wagons, half a round behind the other train. */
function createGreenTrain(world: World, line: RailRun, first: RailTrain): Actor {
  const { bits, effects } = world;
  const consist = new Consist(
    world,
    [
      { length: OLD_ENGINE, body: oldEngine() },
      ...(['fruit', 'duck', 'cars'] as const).map((load) => ({ length: WAGON, body: wagon(load) })),
    ],
    0.14,
  );
  const state = line.join(first.s + line.track.length / 2, consist.length);
  if (!state) throw new Error('No room for the green train');
  const spot = newVector();
  let steam = 0;
  let extra = 0;
  const smoke = (size: number) => {
    consist.cars[0]!.root.locate(spot, 0, 1.9, 0.84);
    bits.puff(spot.x, spot.y, spot.z, size);
  };
  consist.tappable(world, true, (car) => {
    line.rush(state);
    extra = 1.6;
    consist.ripple(car);
    world.play('whistle', 'green');
    if (car > 0) effects.sparkle(consist.cars[car]!.root.locate(spot, 0, 1.5, 0));
  });
  return {
    update(dt, time) {
      if (extra > 0) extra -= dt;
      steam -= dt * (extra > 0 ? 9 : 0.8 + state.speed * 0.5);
      consist.update(dt, time, line.track, state.s, state.speed / CRUISE);
      if (steam > 0) return;
      steam = 1;
      smoke(extra > 0 ? 0.45 : 0.3);
    },
  };
}

/** Two steam trains; the red one has a giraffe on board. */
export function createTrain(world: World): Actor & { line: RailRun } {
  const { stage, bits, layout } = world;
  const run = new TrainRun(layout);
  const { track } = run;
  stage.part(trackShape(track)).fix();

  const axle = (r: number) => {
    const s = sculpt();
    for (const x of [-0.35, 0.35]) {
      s.tube(r, r, 0.08, PALETTE.red, x, 0, 0, [0, 0, Math.PI / 2], 9);
      s.box(0.1, r * 1.5, 0.06, PALETTE.yellow, x, 0, 0);
      s.box(0.1, 0.06, r * 1.5, PALETTE.yellow, x, 0, 0);
    }
    return s;
  };
  const cars = LENGTHS.map((length, i) => {
    const root = stage.part(null);
    const body = stage.part(i === 0 ? engineShape() : wagonShape(i - 1), {
      parent: root,
      shadow: true,
    });
    const at = i === 0 ? [-0.62, 0.02, 0.6] : [-0.52, 0.52];
    const r = i === 0 ? WHEEL * 1.15 : WHEEL;
    const axles = at.map((z) => stage.part(axle(r), { parent: root }).at(0, r, z));
    return {
      root,
      body,
      axles,
      r,
      reach: length * 0.3,
      hop: new Hop(1.9),
      delay: -1,
      offset: OFFSETS[i]!,
    };
  });

  const spot = newVector();
  const a = newSpot();
  const b = newSpot();
  let steam = 0;
  let extra = 0;
  const smoke = (size: number) => {
    cars[0]!.body.locate(spot, 0, 1.6, 0.66);
    bits.puff(spot.x, spot.y, spot.z, size);
  };
  const choo = () => {
    run.rush();
    extra = 1.6;
    for (let i = 0; i < 4; i++) smoke(0.42);
    // A wave of hops from front to back; a car that is still waiting for its turn keeps it.
    cars.forEach((car, i) => {
      if (car.delay < 0) car.delay = i * 0.12;
    });
    world.play('choo', 'train');
  };
  for (const car of cars) world.tappable(car.root, 0.8, 0.85, choo).follow = true;

  const green = createGreenTrain(world, run.line, run.line.trains[0]!);

  return {
    line: run.line,
    update(dt, time) {
      const moved = run.update(dt);
      green.update(dt, time);
      if (extra > 0) extra -= dt;
      steam -= dt * (extra > 0 ? 9 : moved > 0 ? 1.3 + run.speed * 0.45 : 0.8);
      if (steam <= 0) {
        steam = 1;
        smoke(extra > 0 ? 0.42 : 0.3);
      }
      cars.forEach((car, i) => {
        const middle = run.s - car.offset;
        track.sample(middle + car.reach, a);
        track.sample(middle - car.reach, b);
        const { root, body, hop } = car;
        root.at((a.x + b.x) / 2, (a.y + b.y) / 2 + RAIL, (a.z + b.z) / 2);
        const dx = a.x - b.x;
        const dz = a.z - b.z;
        root.ry = Math.atan2(dx, dz);
        root.rx = -Math.atan2(a.y - b.y, Math.hypot(dx, dz));
        if (car.delay >= 0) {
          car.delay -= dt;
          if (car.delay < 0) hop.bounce();
        }
        hop.update(dt);
        hop.apply(body);
        const lively = clamp(run.speed / CRUISE, 0, 1.4);
        body.y += Math.abs(Math.sin(time * 7 + i * 1.3)) * 0.02 * lively;
        body.rz = Math.sin(time * 5 + i) * 0.012 * lively;
        for (const wheels of car.axles) wheels.rx = (wheels.rx + moved / car.r) % (Math.PI * 2);
      });
    },
  };
}
