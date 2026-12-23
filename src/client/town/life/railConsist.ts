import type { TapTarget } from '../layoutTypes.ts';
import { clamp, ease, Hop, type World } from './common.ts';
import type { CarShape } from './railModels.ts';
import { headlights, tailLights } from './shine.ts';
import { RAIL_TOP } from './railTrack.ts';
import type { Part } from './stage.ts';
import { newSpot, type Track } from './track.ts';

export interface CarPlan extends CarShape {
  length: number;
}

interface Car {
  root: Part;
  body: Part;
  doors: [Part, Part] | null;
  arms: Part | null;
  hop: Hop;
  /** Seconds until this car hops, when a wave runs along the train; negative when it does not. */
  delay: number;
  offset: number;
  reach: number;
}

const a = newSpot();
const b = newSpot();

/** A row of coupled cars that follows a track, with doors, waving passengers and hops. */
export class Consist {
  readonly cars: Car[];
  /** From the nose of the first car to the tail of the last. */
  readonly length: number;
  /** 0 is closed, 1 is open. */
  open = 0;
  waving = 0;
  /** Seconds that all its colors dance. */
  party = 0;

  constructor(world: World, plans: readonly CarPlan[], gap: number, hop = 1.7) {
    let at = 0;
    this.cars = plans.map(({ length, body, detail, doors, arms }) => {
      const offset = at + length / 2;
      at += length + gap;
      const root = world.stage.part(null);
      const hull = world.stage.part(body, { parent: root, shadow: true });
      const child = (shape: NonNullable<CarShape['arms']>) =>
        world.stage.part(shape, { parent: hull });
      if (detail) child(detail);
      const waving = arms ? child(arms) : null;
      if (waving) waving.visible = false;
      return {
        root,
        body: hull,
        doors: doors ? [child(doors[0]), child(doors[1])] : null,
        arms: waving,
        hop: new Hop(hop),
        delay: -1,
        offset,
        reach: length * 0.3,
      };
    });
    this.length = at - gap;
    const last = this.cars.length - 1;
    headlights(world, this.cars[0]!.body, { front: plans[0]!.length / 2, y: 0.55, low: 0.04 });
    tailLights(world, this.cars[last]!.body, -plans[last]!.length / 2);
  }

  /** One tap target for every two cars. */
  tappable(world: World, follow: boolean, tap: (car: number) => void): TapTarget[] {
    const targets: TapTarget[] = [];
    const every = this.cars.length > 3 ? 2 : 1;
    for (let i = 0; i < this.cars.length; i += every) {
      const target = world.tappable(this.cars[i]!.root, 0.7, 0.95, () => tap(i));
      if (follow) target.follow = true;
      targets.push(target);
    }
    return targets;
  }

  /** Hops from the tapped car towards both ends. Cars that are still waiting keep their turn. */
  ripple(from = 0): void {
    this.cars.forEach((car, i) => {
      if (car.delay < 0) car.delay = Math.abs(i - from) * 0.09;
    });
  }

  /** `hide` tells which stretches cannot be seen; the places of the cars stay right. */
  update(
    dt: number,
    time: number,
    track: Pick<Track, 'sample'>,
    nose: number,
    pace: number,
    hide?: (from: number, to: number) => boolean,
  ): void {
    if (this.waving > 0) this.waving -= dt;
    if (this.party > 0) this.party -= dt;
    const { cars, open } = this;
    for (let i = 0; i < cars.length; i++) {
      const car = cars[i]!;
      const { root, body, hop } = car;
      const middle = nose - car.offset;
      track.sample(middle + car.reach, a);
      track.sample(middle - car.reach, b);
      root.at((a.x + b.x) / 2, (a.y + b.y) / 2 + RAIL_TOP, (a.z + b.z) / 2);
      const dx = a.x - b.x;
      const dz = a.z - b.z;
      root.ry = Math.atan2(dx, dz);
      root.rx = -Math.atan2(a.y - b.y, Math.hypot(dx, dz));

      if (car.delay >= 0) {
        car.delay -= dt;
        if (car.delay < 0) hop.bounce();
      }
      hop.update(dt);
      body.visible = !hide?.(middle - car.reach * 1.9, middle + car.reach * 1.9);
      if (!body.visible) continue;
      hop.apply(body);
      body.rz = Math.sin(time * 4 + i * 1.7) * 0.008 * clamp(pace, 0, 1.3);
      if (this.party > 0) {
        const phase = time * 9 - i * 1.1;
        body.red = 1.1 + Math.sin(phase) * 0.35;
        body.green = 1.1 + Math.sin(phase + 2.1) * 0.35;
        body.blue = 1.1 + Math.sin(phase + 4.2) * 0.35;
      } else body.red = body.green = body.blue = 1;
      if (car.doors) {
        const [front, back] = car.doors;
        front.z = -0.16 * open;
        back.z = 0.16 * open;
        const glow = 1 + 0.5 * open;
        for (const leaf of car.doors) leaf.red = leaf.green = leaf.blue = glow;
      }
      if (car.arms) {
        car.arms.visible = this.waving > 0;
        if (car.arms.visible) {
          const swing = Math.sin(time * 13 + i * 2);
          car.arms.z = swing * 0.05;
          car.arms.rx = swing * 0.09;
        }
      }
    }
  }

  /** Lets the doors open and close by themselves around a stop. */
  station(dt: number, wait: number): void {
    const standing = wait > 0.7;
    this.open = ease(this.open, standing ? 1 : 0, standing ? 5 : 8, dt);
    if (standing) this.waving = Math.max(this.waving, 0.4);
  }
}
