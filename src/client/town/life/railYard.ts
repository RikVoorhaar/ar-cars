import type { LifeSound } from '../../audio.ts';
import { ease, newVector, Hop, type Actor, type World } from './common.ts';
import { Consist, type CarPlan } from './railConsist.ts';
import type { GuestSiding } from './railGuests.ts';
import { METRO, metroCar, S_TRAIN, sTrainCar } from './railModels.ts';
import {
  brush,
  OLD_ENGINE,
  oldEngine,
  passenger,
  PLOUGH,
  SHUNTER,
  shunter,
  snowPlough,
  WAGON,
  wagon,
  WASH,
  washArch,
  type Load,
} from './railStock.ts';
import { RAIL_TOP, trackShape } from './railTrack.ts';
import { sculpt } from './sculpt.ts';
import { newSpot, Track } from './track.ts';

const GAP = 0.14;
const SPEED = 1.1;
const PUSH = 0.5;

/** To and fro over a stretch of siding, with long rests: pure maths. */
export class Shuttle {
  /** Distance from the near end of the stretch. */
  at = 0;
  speed = 0;
  private way: 1 | -1 = -1;

  constructor(
    /** May change on the way; it then drives back if it has gone too far. */
    public reach: number,
    private readonly pause = 9,
    private rest = 4,
  ) {}

  /** Sets off right away, or turns the rest of this trip into a short one. */
  go(): void {
    this.rest = Math.min(this.rest, 0.4);
  }

  update(dt: number): void {
    for (let left = Math.min(dt, 5); left > 1e-9; left -= 0.05) this.step(Math.min(0.05, left));
  }

  private step(dt: number): void {
    if (this.at > this.reach) {
      this.at = Math.max(this.reach, this.at - SPEED * dt);
      this.speed = 0;
      return;
    }
    if (this.reach < 0.5) return;
    if (this.rest > 0) {
      this.rest -= dt;
      if (this.rest <= 0) this.way = this.way > 0 ? -1 : 1;
      return;
    }
    const room = this.way > 0 ? this.reach - this.at : this.at;
    const safe = -PUSH * dt + Math.sqrt((PUSH * dt) ** 2 + 2 * PUSH * Math.max(0, room));
    this.speed = Math.min(SPEED, safe, this.speed + PUSH * dt);
    const step = Math.min(room, this.speed * dt);
    this.at += this.way * step;
    if (room - step < 0.004) {
      this.at = this.way > 0 ? this.reach : 0;
      this.speed = 0;
      this.rest = this.pause;
    }
  }
}

/** Free track before the bumpers, and between two trains. */
const END = 0.45;
const BETWEEN = 0.75;
/** How far the metro rolls through the wash. */
const ROLL = 1.2;

const row = (lengths: readonly number[]) => lengths.reduce((total, l) => total + l + GAP, -GAP);

/**
 * Finds a place for every train, given as [preferred siding, length]; null if there is none. The
 * siding with most room left is for the shunter, from `start`; on the others the trains share the
 * free track: each can drive `reach` ahead from its `nose` without meeting another one.
 */
export function arrange(
  sidings: readonly number[],
  trains: readonly (readonly [number, number])[],
): {
  noses: ({ track: number; nose: number; reach: number } | null)[];
  own: number;
  start: number;
  guests: number | null;
} {
  const used = sidings.map(() => END);
  const noses = trains.map(([wish, length]) => {
    for (let k = 0; k < sidings.length; k++) {
      const track = (wish + k) % sidings.length;
      if (used[track]! + length > sidings[track]! - END) continue;
      used[track] = used[track]! + length + BETWEEN;
      return { track, nose: used[track]! - BETWEEN, reach: 0 };
    }
    return null;
  });
  const left = used.map((u, i) => sidings[i]! - END - u);
  // The last empty siding is for scanned trains, if the shunter has another one.
  const empty = used.flatMap((u, i) => (u === END ? [i] : []));
  const guests = empty.length > 1 ? empty[empty.length - 1]! : null;
  const own = left.indexOf(Math.max(...left.filter((_, i) => i !== guests)));
  sidings.forEach((_, i) => {
    const here = noses.filter((n) => n?.track === i);
    if (i !== own)
      here.forEach((n, k) => {
        // `left` lacks the gap that is kept behind the last one.
        n!.reach = (left[i]! + BETWEEN) / here.length;
        n!.nose += n!.reach * k;
      });
  });
  return { noses, own, start: used[own]!, guests };
}

const single = (length: number, body: CarPlan['body']): CarPlan => ({ length, body });

/** Resting trains of all kinds; each does its own trick and drives to and fro. */
export function createRailYard(world: World): Actor & { siding: GuestSiding | null } {
  const { stage, layout, bits, effects } = world;
  const tracks = layout.railYard.tracks
    .filter((points) => points.length > 1)
    .map((points) => new Track(points, false));
  if (tracks.length === 0) return { siding: null, update() {} };
  for (const track of tracks) {
    stage.part(trackShape(track)).fix();
    // A bumper at each end.
    for (const s of [0, track.length]) {
      const spot = track.sample(s, newSpot());
      stage
        .part(
          sculpt()
            .box(0.95, 0.16, 0.12, 0xf2545b, 0, 0.5, 0)
            .box(0.3, 0.17, 0.13, 0xffffff, 0, 0.5, 0)
            .box(0.1, 0.5, 0.12, 0x6d6a80, -0.33, 0.25, 0)
            .box(0.1, 0.5, 0.12, 0x6d6a80, 0.33, 0.25, 0),
        )
        .at(spot.x, spot.y, spot.z)
        .turn(0, Math.atan2(spot.tx, spot.tz), 0)
        .fix();
    }
  }

  const spot = newVector();
  const actors: Actor[] = [];
  const goods = ['fruit', 'duck', 'cars'] as const;
  const reds = ['front', 'middle', 'back'] as const;
  const spots = arrange(
    tracks.map((track) => track.length),
    [
      [0, OLD_ENGINE],
      [0, row(goods.map(() => WAGON))],
      [1, row(reds.map(() => S_TRAIN.length))],
      [1, PLOUGH],
      [2, METRO.length * 2 + GAP + ROLL],
      [2, WAGON],
    ],
  );
  let next = 0;
  const free = () => {
    const found = spots.noses[next++];
    return found ? { track: tracks[found.track]!, nose: found.nose, reach: found.reach } : null;
  };

  /** Everyone sets off at another moment. */
  const stroll = (reach: number) =>
    new Shuttle(reach, 6 + ((actors.length * 3) % 7), 2 + actors.length * 2.5);

  interface Trick {
    sound: LifeSound | ((car: number) => LifeSound);
    act(consist: Consist, car: number): void;
    update?(dt: number, time: number, consist: Consist): void;
  }
  const park = (plans: () => CarPlan[], trick: Trick): Consist | null => {
    const place = free();
    if (!place) return null;
    const consist = new Consist(world, plans(), GAP);
    const key = `yard${actors.length}`;
    const shuttle = stroll(place.reach);
    consist.tappable(world, true, (car) => {
      shuttle.go();
      const { sound } = trick;
      world.play(typeof sound === 'string' ? sound : sound(car), key);
      consist.ripple(car);
      trick.act(consist, car);
    });
    actors.push({
      update(dt, time) {
        shuttle.update(dt);
        consist.update(dt, time, place.track, place.nose + shuttle.at, shuttle.speed / SPEED);
        trick.update?.(dt, time, consist);
      },
    });
    return consist;
  };
  const locate = (consist: Consist, car: number, y: number, z = 0) =>
    consist.cars[car]!.root.locate(spot, 0, y, z);
  // The old steam engine blows a mighty cloud, and dozes in between.
  let steam = 0;
  let doze = 0;
  park(() => [single(OLD_ENGINE, oldEngine())], {
    sound: 'whistle',
    act: () => {
      steam = 1.5;
    },
    update(dt, _time, consist) {
      doze -= dt * (steam > 0 ? 12 : 0.5);
      if (steam > 0) steam -= dt;
      if (doze > 0) return;
      doze = 1;
      locate(consist, 0, 1.9, 0.84);
      bits.puff(spot.x, spot.y, spot.z, steam > 0 ? 0.5 : 0.2);
    },
  });

  // Wagons with fun loads.
  park(() => goods.map((load) => single(WAGON, wagon(load))), {
    sound: 'clank',
    act(consist, car) {
      locate(consist, car, 1.5);
      effects.sparkle(spot);
    },
  });

  // A red train that is having a rest; its passengers are not.
  let doors = 0;
  park(() => reds.map((kind, i) => ({ length: S_TRAIN.length, ...sTrainCar(kind, i * 2 + 3) })), {
    sound: 'sTrain',
    act(consist, car) {
      doors = 2.4;
      consist.waving = 2.4;
      locate(consist, car, 1.7);
      bits.heart(spot.x, spot.y, spot.z, 3);
    },
    update(dt, _time, consist) {
      if (doors > 0) doors -= dt;
      consist.open = ease(consist.open, doors > 0 ? 1 : 0, 6, dt);
    },
  });

  // The snow plough throws up snow, in summer too.
  let snow = 0;
  park(() => [single(PLOUGH, snowPlough())], {
    sound: 'plough',
    act: () => {
      snow = 1.2;
    },
    update(dt, _time, consist) {
      if (snow <= 0) return;
      const before = Math.ceil(snow / 0.2);
      snow -= dt;
      if (Math.ceil(snow / 0.2) === before) return;
      locate(consist, 0, 0.6, 0.85);
      bits.splash(spot.x, spot.y, spot.z, 9, 3.4, 1.6, 0xffffff);
    },
  });

  wash();

  // The stable on wheels.
  const stable = park(() => [single(WAGON, wagon('animals'))], {
    sound: () => (['moo', 'oink', 'baa'] as const)[turn++ % 3]!,
    act(consist) {
      herd.forEach(({ hop }, i) => hop.bounce(1 + (i % 2) * 0.3));
      locate(consist, 0, 1.8);
      bits.heart(spot.x, spot.y, spot.z, 2);
    },
    update(dt, time) {
      herd.forEach(({ part, hop }, i) => {
        hop.update(dt);
        hop.apply(part, 1.0 + Math.sin(time * 1.7 + i * 2) * 0.025);
        part.rz = Math.sin(time * 1.3 + i) * 0.08;
      });
    },
  });
  let turn = 0;
  const herd = stable
    ? ([0, 1, 2] as const).map((kind, i) => ({
        // They look at the side of the camera.
        part: stage
          .part(passenger(kind), { parent: stable.cars[0]!.body })
          .at(0.12, 1, (i - 1) * 0.5),
        hop: new Hop(2),
      }))
    : [];
  if (stable) {
    const track = tracks[0]!;
    const { tx, tz } = track.sample(track.length / 2, newSpot());
    // The camera looks from (+, +): is that the +x side of a car that heads this way?
    const side = tz - tx >= 0 ? 1 : -1;
    for (const { part } of herd) {
      part.ry = (side * Math.PI) / 2;
      part.x *= side;
    }
  }

  // The shunter has the emptiest siding, with whatever else fits.
  const track = tracks[spots.own]!;
  const start = spots.start;
  const room = track.length - END - start;
  const withWagon = room > SHUNTER + WAGON + 3;
  const plans = [single(SHUNTER, shunter()), ...(withWagon ? [single(WAGON, wagon('logs'))] : [])];
  const length = row(plans.map((p) => p.length));
  if (room > length + 0.5) {
    const engine = new Consist(world, plans, GAP);
    const shuttle = new Shuttle(room - length);
    engine.tappable(world, true, (car) => {
      shuttle.go();
      engine.ripple(car);
      world.play(car === 0 ? 'diesel' : 'clank', 'shunter');
      locate(engine, 0, 1.4, 0.5);
      for (let i = 0; i < 3; i++) bits.puff(spot.x, spot.y, spot.z, 0.26, 0xd9d4e3);
    });
    actors.push({
      update(dt, time) {
        shuttle.update(dt);
        engine.update(dt, time, track, start + length + shuttle.at, shuttle.speed / SPEED);
      },
    });
  }

  /** A metro half in the train wash, with brushes that spin and bubbles. */
  function wash(): void {
    const kinds = ['front', 'back'] as const;
    const site = free();
    if (!site) return;
    const metro = new Consist(
      world,
      kinds.map((kind, i) => ({ length: METRO.length, ...metroCar(kind, i * 2 + 2) })),
      GAP,
    );
    const at = site.track.sample(site.nose - 0.55, newSpot());
    const arch = stage
      .part(washArch(), { shadow: true })
      .at(at.x, at.y + RAIL_TOP, at.z)
      .turn(0, Math.atan2(at.tx, at.tz), 0)
      .fix();
    const brushes = [-1, 1].map((side) =>
      stage.part(brush(), { parent: arch }).at(side * 0.66, 0.76, WASH / 2 + 0.12),
    );
    let busy = 0;
    let bubble = 0;
    let spin = 0;
    const scrub = () => {
      busy = 2.6;
      world.play('wash', 'yard');
      metro.waving = 2.6;
    };
    const shuttle = stroll(ROLL + site.reach);
    metro.tappable(world, true, (car) => {
      shuttle.go();
      metro.ripple(car);
      metro.party = 1.6;
      scrub();
    });
    world.tappable(arch, 1.2, 0.9, scrub);
    actors.push({
      update(dt, time) {
        if (busy > 0) busy -= dt;
        spin = ease(spin, busy > 0 ? 14 : 0, 3, dt);
        brushes.forEach((b, i) => {
          b.ry = (b.ry + spin * dt * (i ? 1 : -1)) % (Math.PI * 2);
        });
        bubble -= dt * (busy > 0 ? 14 : 0.6);
        if (bubble <= 0) {
          bubble = 1;
          arch.locate(spot, (world.random() - 0.5) * 1.5, 0.5 + world.random(), WASH / 2);
          bits.puff(spot.x, spot.y, spot.z, 0.2, world.random() < 0.5 ? 0xffffff : 0xbfeaff, 0.5);
        }
        // It drives through and back.
        shuttle.update(dt);
        const nose = site.nose - ROLL + shuttle.at;
        metro.update(dt, time, site.track, nose, shuttle.speed / SPEED);
      },
    });
  }

  const guests = spots.guests === null ? null : tracks[spots.guests]!;
  return {
    siding: guests && { track: guests, from: END, to: guests.length - END },
    update(dt, time) {
      for (let i = 0; i < actors.length; i++) actors[i]!.update(dt, time);
    },
  };
}
