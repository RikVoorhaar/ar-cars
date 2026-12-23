import type { LifeSound } from '../../audio.ts';
import { ease, newVector, Hop, PALETTE, type Actor, type World } from './common.ts';
import { Consist, type CarPlan } from './railConsist.ts';
import { makeSidings, RailDepot, type Mover, type Siding } from './railDepot.ts';
import type { GuestSiding } from './railGuests.ts';
import { METRO, metroCar, S_TRAIN, sTrainCar } from './railModels.ts';
import type { RailRun } from './railRun.ts';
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
import { onStreet, RAIL_TOP, trackShape } from './railTrack.ts';
import { newSpot } from './track.ts';
import { CRUISE, createRedTrain, TrainRun } from './train.ts';

const GAP = 0.14;
/** Counted from the back: the siding with the train wash, and the one for scanned trains. */
const WASHING = 0;
const GUESTS = 6;

interface Trick {
  sound: LifeSound | ((car: number) => LifeSound);
  act(consist: Consist, car: number): void;
  update?(dt: number, time: number, consist: Consist, mover: Mover): void;
}

const load = (kind: Load): CarPlan => ({ length: WAGON, body: wagon(kind) });

/**
 * The steam railway and its yard. Two trains drive around, the others rest; tapping one that rests
 * sends it off, and then the next one that comes along takes a rest.
 */
export function createRailYard(
  world: World,
): Actor & { line: RailRun; siding: GuestSiding | null; depot: RailDepot } {
  const { stage, layout, bits, effects } = world;
  const { overpass } = layout;
  const street = overpass && { ...overpass, ...overpass.on.railway, index: 0 };
  const run = new TrainRun(
    layout,
    world.locks,
    street && world.overpass ? { crossings: [street], control: world.overpass.join() } : undefined,
  );
  const { line } = run;
  const sidings = makeSidings(line.track, layout.railYard);
  stage.part(trackShape(line.track, { flush: onStreet(line.track, street ? [street] : []) })).fix();
  const guests: Siding | undefined = sidings[GUESTS];
  if (guests) guests.reserved = true;
  if (sidings[WASHING]) sidings[WASHING].low = true;
  layTracks();

  const depot = new RailDepot(line, sidings);
  const actors: Actor[] = [];
  /** Seconds that the train wash keeps going. */
  let busy = 0;
  const spot = newVector();
  const locate = (consist: Consist, car: number, y: number, z = 0) =>
    consist.cars[car]!.root.locate(spot, 0, y, z);

  // The red one with a giraffe on board, and the green one half a round behind it.
  const first = line.trains[0]!;
  const red = depot.adopt(first, true);
  actors.push(createRedTrain(world, red, () => depot.tap(red)));

  /** Adds a train at rest on the wished siding, or one that drives half a round behind the first. */
  const add = (plans: CarPlan[], wish: number | 'driving', trick: Trick): Consist | null => {
    const length = plans.reduce((sum, p) => sum + p.length + GAP, -GAP);
    let mover: Mover | null = null;
    if (wish === 'driving') {
      const train = line.join(first.s + line.track.length / 2, length);
      if (train) mover = depot.adopt(train);
    } else mover = depot.park(length, false, wish);
    if (!mover) return null;
    const place = mover;
    const consist = new Consist(world, plans, GAP);
    const key = `yard${actors.length}`;
    consist.tappable(world, true, (car) => {
      depot.tap(place);
      const { sound } = trick;
      world.play(typeof sound === 'string' ? sound : sound(car), key);
      consist.ripple(car);
      trick.act(consist, car);
    });
    actors.push({
      update(dt, time) {
        consist.update(dt, time, place, place.nose, Math.abs(place.speed) / CRUISE);
        trick.update?.(dt, time, consist, place);
      },
    });
    return consist;
  };

  /** Steam engines blow a mighty cloud when tapped, and doze in between. */
  const steamer = (update?: Trick['update']): Trick => {
    let steam = 0;
    let doze = 0;
    return {
      sound: 'whistle',
      act(consist, car) {
        steam = 1.6;
        if (car === 0) return;
        locate(consist, car, 1.5);
        effects.sparkle(spot);
      },
      update(dt, time, consist, mover) {
        doze -= dt * (steam > 0 ? 10 : 0.5 + Math.abs(mover.speed) * 0.5);
        if (steam > 0) steam -= dt;
        if (doze <= 0) {
          doze = 1;
          locate(consist, 0, 1.9, 0.84);
          bits.puff(spot.x, spot.y, spot.z, steam > 0 ? 0.48 : mover.speed > 0.5 ? 0.3 : 0.2);
        }
        update?.(dt, time, consist, mover);
      },
    };
  };
  add(
    [
      { length: OLD_ENGINE, body: oldEngine() },
      ...(['fruit', 'duck', 'cars'] as const).map((kind) => load(kind)),
    ],
    'driving',
    steamer(),
  );

  metro();

  // A red train whose doors open to let everybody wave.
  let doors = 0;
  add(
    (['front', 'middle', 'back'] as const).map((kind, i) => ({
      length: S_TRAIN.length,
      ...sTrainCar(kind, i * 2 + 3),
    })),
    1,
    {
      sound: 'sTrain',
      act(consist, car) {
        doors = 2.4;
        consist.waving = 2.4;
        locate(consist, car, 1.7);
        bits.heart(spot.x, spot.y, spot.z, 3);
      },
      update(dt, _time, consist, mover) {
        if (doors > 0) doors -= dt;
        consist.open = ease(consist.open, doors > 0 || mover.wait > 0.7 ? 1 : 0, 6, dt);
      },
    },
  );

  // A blue engine with a stable on wheels, whose animals look at whoever is watching.
  let side = 1;
  let turn = 0;
  const calls = ['whistle', 'moo', 'oink', 'baa'] as const;
  const farm = steamer((dt, time, consist) => {
    const { ry } = consist.cars[1]!.root;
    // The camera looks from (+, +): is that the +x side of a car that heads this way?
    side = ease(side, Math.cos(ry) - Math.sin(ry) >= 0 ? 1 : -1, 4, dt);
    herd.forEach(({ part, hop }, i) => {
      part.x = 0.12 * side;
      part.ry = (side * Math.PI) / 2;
      hop.update(dt);
      hop.apply(part, 1.0 + Math.sin(time * 1.7 + i * 2) * 0.025);
      part.rz = Math.sin(time * 1.3 + i) * 0.08;
    });
  });
  const stable = add(
    [{ length: OLD_ENGINE, body: oldEngine(PALETTE.blue) }, load('animals'), load('fruit')],
    2,
    {
      ...farm,
      sound: (car) => (car === 1 ? calls[1 + (turn++ % 3)]! : 'whistle'),
      act(consist, car) {
        farm.act(consist, car);
        herd.forEach(({ hop }, i) => hop.bounce(1 + (i % 2) * 0.3));
      },
    },
  );
  const herd = stable
    ? ([0, 1, 2] as const).map((kind, i) => ({
        part: stage
          .part(passenger(kind), { parent: stable.cars[1]!.body })
          .at(0.12, 1, (i - 1) * 0.5),
        hop: new Hop(2),
      }))
    : [];

  // The snow plough throws up snow, in summer too.
  let snow = 0;
  add([{ length: PLOUGH, body: snowPlough() }, load('duck')], 4, {
    sound: 'plough',
    act: () => {
      snow = 1.6;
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

  // The shunter with a load of logs.
  add([{ length: SHUNTER, body: shunter() }, load('logs')], 5, {
    sound: (car) => (car === 0 ? 'diesel' : 'clank'),
    act(consist) {
      locate(consist, 0, 1.4, 0.5);
      for (let i = 0; i < 3; i++) bits.puff(spot.x, spot.y, spot.z, 0.26, 0xd9d4e3);
    },
  });

  /** Half a metro, next to the train wash: brushes that spin and bubbles for whoever drives in. */
  function metro(): void {
    const siding = sidings[WASHING];
    const train = add(
      (['front', 'back'] as const).map((kind, i) => ({
        length: METRO.length,
        ...metroCar(kind, i * 2 + 2),
      })),
      WASHING,
      {
        sound: 'wash',
        act(consist) {
          consist.waving = 2.6;
          consist.party = 1.6;
          busy = 2.6;
        },
        update(dt, _time, consist, mover) {
          consist.open = ease(consist.open, mover.wait > 0.7 ? 1 : 0, 6, dt);
        },
      },
    );
    if (!siding || !train) return;
    const place = Math.min(siding.from + train.length + 1.4, siding.to - 1);
    const at = siding.track.sample(place, newSpot());
    const arch = stage
      .part(washArch(), { shadow: true })
      .at(at.x, at.y + RAIL_TOP, at.z)
      .turn(0, Math.atan2(at.tx, at.tz), 0)
      .fix();
    const brushes = [-1, 1].map((side) =>
      stage.part(brush(), { parent: arch }).at(side * 0.66, 0.76, WASH / 2 + 0.12),
    );
    let bubble = 0;
    let spin = 0;
    world.tappable(arch, 1.2, 0.9, () => {
      busy = 2.6;
      world.play('wash', 'yard');
    });
    actors.push({
      update(dt) {
        const inside = depot.movers.some(
          (m) =>
            m.siding === siding &&
            Math.abs(m.moved) > 0 &&
            m.nose > place &&
            m.nose - m.length < place,
        );
        if (inside) busy = Math.max(busy, 0.3);
        if (busy > 0) busy -= dt;
        spin = ease(spin, busy > 0 ? 14 : 0, 3, dt);
        brushes.forEach((b, i) => {
          b.ry = (b.ry + spin * dt * (i ? 1 : -1)) % (Math.PI * 2);
        });
        bubble -= dt * (busy > 0 ? 14 : 0.6);
        if (bubble > 0) return;
        bubble = 1;
        arch.locate(spot, (world.random() - 0.5) * 1.5, 0.5 + world.random(), WASH / 2);
        bits.puff(spot.x, spot.y, spot.z, 0.2, world.random() < 0.5 ? 0xffffff : 0xbfeaff, 0.5);
      },
    });
  }

  /** Each siding, except for where it shares its way with a longer one or with the railway. */
  function layTracks(): void {
    const spot = newSpot();
    sidings.forEach(({ track, end }, i) => {
      const next = sidings[i + 1]?.track;
      const main = line.track.sample(end, newSpot());
      stage
        .part(
          trackShape(track, {
            hidden(s) {
              track.sample(s, spot);
              if (s > track.length / 2) return Math.abs(spot.x - main.x) < 0.03;
              return next ? next.distanceTo(spot.x, spot.z) < 0.03 : false;
            },
          }),
        )
        .fix();
    });
  }

  return {
    line,
    depot,
    siding: guests ? { track: guests.track, from: guests.from, to: guests.to } : null,
    update(dt, time) {
      line.update(dt);
      depot.update(dt);
      for (let i = 0; i < actors.length; i++) actors[i]!.update(dt, time);
    },
  };
}
