import type { RailLineId } from '../layoutTypes.ts';
import { newVector, type Actor, type World } from './common.ts';
import { Consist, type CarPlan } from './railConsist.ts';
import { createCrossings } from './railCrossings.ts';
import type { GuestLines } from './railGuests.ts';
import { METRO, metroCar, S_TRAIN, sTrainCar, TRAM, tramCar, WIRE } from './railModels.ts';
import { RailRun, type RailRunOptions } from './railRun.ts';
import { isInside, onStreet, RAIL_TOP, trackShape, tunnelRanges } from './railTrack.ts';
import { sculpt } from './sculpt.ts';
import { newSpot } from './track.ts';
import { washesOn } from './wash.ts';

const kindOf = (i: number, count: number) =>
  i === 0 ? 'front' : i === count - 1 ? 'back' : 'middle';
const row = <T>(count: number, make: (i: number) => T) =>
  Array.from({ length: count }, (_, i) => make(i));

const plans: Record<RailLineId, (seed: number) => CarPlan[]> = {
  sTrain: (seed) =>
    row(S_TRAIN.count, (i) => ({
      length: S_TRAIN.length,
      ...sTrainCar(kindOf(i, S_TRAIN.count), seed + i * 2),
    })),
  metro: (seed) =>
    row(METRO.count, (i) => ({
      length: METRO.length,
      ...metroCar(kindOf(i, METRO.count), seed + i * 2),
    })),
  lightRail: (seed) => TRAM.lengths.map((length, i) => ({ length, ...tramCar(i, seed + i * 2) })),
};
const GAPS: Record<RailLineId, number> = {
  sTrain: S_TRAIN.gap,
  metro: METRO.gap,
  lightRail: TRAM.gap,
};
const RUNS: Record<RailLineId, Omit<RailRunOptions, 'length'>> = {
  sTrain: { trains: 2, cruise: 3.2, accelerate: 0.8, brake: 0.8, dwell: 5 },
  metro: { trains: 3, cruise: 3.8, accelerate: 1.1, brake: 1.1, dwell: 3.5 },
  lightRail: { trains: 2, cruise: 2.5, accelerate: 0.9, brake: 0.9, dwell: 4 },
};

function createLine(world: World, id: RailLineId) {
  const { stage, layout, bits, effects } = world;
  const line = layout.rails[id];
  const { trains: count, ...rest } = RUNS[id];
  const shapes = row(count, (i) => plans[id](i * 3 + 1));
  const length = shapes[0]!.reduce((sum, p) => sum + p.length + GAPS[id], -GAPS[id]);
  const { overpass } = layout;
  const streets =
    id === 'lightRail'
      ? layout.crossings
      : id === 'sTrain' && overpass
        ? [{ ...overpass, ...overpass.on.sTrain, index: 0 }]
        : [];
  const run = new RailRun(line, {
    ...rest,
    trains: count,
    length,
    ...(id === 'lightRail' && { crossings: layout.crossings, control: world.crossings }),
    ...(id === 'sTrain' && {
      ...(world.overpass && { crossings: streets, control: world.overpass.join() }),
      diamonds: (layout.race?.diamonds ?? []).map((d, i) => ({ ...d, lock: world.locks[i]! })),
    }),
  });
  const { track } = run;
  const ranges = tunnelRanges(track, line);
  const inside = (from: number, to = from) => isInside(ranges, track.length, from, to);

  stage
    .part(
      trackShape(track, {
        hidden: (s) => inside(s),
        flush: onStreet(track, streets),
        ...(id === 'metro' && { sleeper: 0x8f97a6, bed: null }),
        ...(id === 'lightRail' && { bed: 0xb7dd8b }),
      }),
    )
    .fix();
  if (id === 'lightRail') stage.part(wires(world, track, onStreet(track, streets, 1))).fix();

  const washes = washesOn(world, id, run);
  const spot = newVector();
  const trains = run.trains.map((state, index) => {
    const consist = new Consist(world, shapes[index]!, GAPS[id]);
    const from = (car: number, y: number) => consist.cars[car]!.root.locate(spot, 0, y, 0);
    consist.tappable(world, true, (car) => {
      run.rush(state);
      consist.ripple(car);
      consist.waving = 2.6;
      const at = from(car, 1.7);
      if (id === 'sTrain') {
        world.play('sTrain', String(index));
        bits.heart(at.x, at.y, at.z, 3);
      } else if (id === 'metro') {
        world.play('metro', String(index));
        consist.party = 1.9;
        for (let i = 0; i < 5; i++) bits.puff(at.x, at.y, at.z, 0.22, 0xbfeaff, 0.8);
      } else {
        world.play('tram', String(index));
        bits.note(at.x, at.y, at.z, 3);
        effects.sparkle(at);
      }
    });
    return { state, consist };
  });

  return {
    run,
    tunnels: ranges,
    update(dt: number, time: number) {
      run.update(dt);
      washes(dt);
      for (let i = 0; i < trains.length; i++) {
        const { state, consist } = trains[i]!;
        consist.station(dt, state.wait);
        consist.update(dt, time, track, state.s, state.speed / rest.cruise, inside);
      }
    },
  };
}

/** Slim poles beside the track, with an arm that holds the wire over it. */
function wires(world: World, track: RailRun['track'], street: (s: number) => boolean) {
  const { layout } = world;
  const s = sculpt();
  const spot = newSpot();
  const next = newSpot();
  const free = (x: number, z: number) =>
    layout.buildings.every(
      (b) => Math.hypot(b.x - x, b.z - z) > Math.hypot(b.width, b.depth) / 2 + 0.15,
    ) && track.distanceTo(x, z) > 0.75;
  const poles = Math.max(4, Math.round(track.length / 5.5));
  for (let i = 0; i < poles; i++) {
    const at = (i / poles) * track.length;
    if (street(at)) continue;
    track.sample(at, spot);
    for (const side of [0.95, -0.95]) {
      const x = spot.x - spot.tz * side;
      const z = spot.z + spot.tx * side;
      if (!free(x, z)) continue;
      const top = spot.y + RAIL_TOP + WIRE + 0.12;
      s.tube(0.03, 0.045, top, 0x6f8f84, x, top / 2, z, undefined, 5, true);
      s.bar([x, top - 0.05, z], [spot.x, top - 0.02, spot.z], 0.02, 0x6f8f84, 3);
      break;
    }
  }
  const pieces = Math.ceil(track.length / 1.6);
  for (let i = 0; i < pieces; i++) {
    track.sample((i / pieces) * track.length, spot);
    track.sample(((i + 1) / pieces) * track.length, next);
    const y = (spot.y + next.y) / 2 + RAIL_TOP + WIRE + 0.02;
    s.bar([spot.x, y, spot.z], [next.x, y, next.z], 0.012, 0x59606e, 3);
  }
  return s;
}

/** The red trains, the metro and the light rail with its level crossings. */
export function createRails(world: World): Actor & { lines: GuestLines } {
  const { rails } = world.layout;
  const lines = (['sTrain', 'metro', 'lightRail'] as const)
    .filter((id) => rails[id].points.length > 2)
    .map((id) => ({ id, ...createLine(world, id) }));
  const tram = lines.find(({ id }) => id === 'lightRail');
  const members = tram?.run.gates.flatMap((g) => g.members) ?? [];
  const { overpass } = world;
  const crossings = createCrossings(world, [
    ...(tram ? world.layout.crossings : []).map((crossing) => {
      const street = members.find((m) => m.id === crossing.id);
      return { crossing, closed: () => street?.closed ?? false };
    }),
    ...(overpass && world.layout.overpass
      ? [{ crossing: world.layout.overpass, closed: () => overpass.closed, lights: true }]
      : []),
  ]);
  return {
    lines: Object.fromEntries(lines.map(({ id, run, tunnels }) => [id, { run, tunnels }])),
    update(dt, time) {
      for (let i = 0; i < lines.length; i++) lines[i]!.update(dt, time);
      crossings.update(dt, time);
    },
  };
}
