import { createNetwork } from '../network.ts';
import { RACE_PACE, START, type RaceTown } from '../race.ts';
import { Traffic } from '../traffic.ts';
import { BRIGHT, ease, Hop, newVector, PALETTE, smoothstep, TO_CAMERA } from './common.ts';
import type { Actor, World } from './common.ts';
import {
  BULLET_GAP,
  bulletTrain,
  checkeredFlag,
  crew,
  fan,
  flame,
  LIVERIES,
  RACER,
  RACER_WHEELS,
  racerBody,
  racerWheel,
  tyres,
  winner,
} from './raceShapes.ts';
import {
  playBoing,
  playBullet,
  playCheer,
  playJump,
  playRev,
  playScreech,
  playStart,
  playTurbo,
  playVictory,
  playWrench,
} from './raceSounds.ts';
import { Consist } from './railConsist.ts';
import { RailRun } from './railRun.ts';
import { trackShape } from './railTrack.ts';
import { headlights, tailLights } from './shine.ts';
import { sculpt } from './sculpt.ts';
import { Track } from './track.ts';

type Update = (dt: number, time: number) => void;
const GROUND = -0.05;
const TURN = Math.PI * 2;

/** The bullet train goes round and round, side by side with whatever comes along the railway. */
function createBullet(world: World, race: RaceTown): Update {
  const { stage, bits, effects } = world;
  const plans = bulletTrain();
  const length = plans.reduce((sum, p) => sum + p.length + BULLET_GAP, -BULLET_GAP);
  const CRUISE = 3.2;
  const run = new RailRun(race.line, { trains: 1, length, cruise: CRUISE, pace: () => RACE_PACE });
  stage.part(trackShape(run.track, { sleeper: 0x9aa0ae, bed: 0xcfd3dc })).clear();
  for (const points of race.links) stage.part(trackShape(new Track(points, false))).clear();
  const consist = new Consist(world, plans, BULLET_GAP);
  const train = run.trains[0]!;
  const spot = newVector();
  let taps = 0;
  /** Seconds that it leaves a trail of stars or smoke. */
  let trail = 0;
  let lean = 0;
  consist.tappable(world, true, (car) => {
    run.rush(train);
    playBullet(taps++);
    trail = 2.4;
    consist.ripple(car);
    if (taps % 2) consist.party = 2.4;
    else lean = 1;
    effects.sparkle(consist.cars[car]!.root.locate(spot, 0, 1.6, 0));
  });
  return (dt, time) => {
    run.update(dt * world.pace());
    consist.update(dt, time, run.track, train.s, train.speed / CRUISE);
    // It leans from side to side, as if it slaloms.
    lean = Math.max(0, lean - dt / 2);
    if (lean > 0)
      consist.cars.forEach(({ body }, i) => {
        body.rz += Math.sin((1 - lean) * TURN * 2 - i * 0.7) * 0.3 * Math.min(1, lean * 3);
      });
    if (trail <= 0) return;
    const before = Math.floor(trail * 12);
    trail -= dt;
    if (Math.floor(trail * 12) === before) return;
    const { root } = consist.cars.at(-1)!;
    root.locate(spot, 0, 0.5, -1.4);
    bits.puff(spot.x, spot.y, spot.z, 0.3, BRIGHT[before % BRIGHT.length]!, 0.3);
  };
}

/** Race cars, which take part in the traffic but never leave the circuit. */
function createRacers(world: World): Update {
  const { stage, bits, effects, crossings, random, tappable } = world;
  const shared = crossings instanceof Traffic;
  const traffic = shared ? crossings : new Traffic(createNetwork(), Math.floor(random() * 2 ** 32));
  const spot = newVector();
  const updates = LIVERIES.map((livery, i): Update => {
    const id = `racer ${i}`;
    traffic.add(id, RACER, { home: i % 2 ? 'outer' : 'inner' });
    const root = stage.part(null);
    const body = stage.part(racerBody(livery), { parent: root, shadow: true });
    const wheels = RACER_WHEELS.flatMap(([x, z, r]) =>
      [-x, x].map((side) => ({
        r,
        part: stage.part(racerWheel(r, livery.accent), { parent: body }).at(side, r, z),
      })),
    );
    headlights(world, body, { front: 1, width: 0.8, y: 0.3 });
    tailLights(world, body, -1, 0.8, 0.35);
    const fire = stage.part(flame(), { parent: body }).at(0, 0.27, -1.05);
    const tune = 1 + ((i * 2) % 5) * 0.09;
    const hop = new Hop(2);
    let trick = i % 4;
    /** Counts down from 1 during a trick; which one it is stays the same until it is over. */
    let left = 0;
    let doing = 0;
    let travelled = 0;
    let smoke = 0;
    let heading = 0;
    let lean = 0;
    const SECONDS = [1.5, 1.3, 2.2, 1.1];
    tappable(root, 0.5, 0.8, () => {
      traffic.boost(id);
      effects.sparkle(root.locate(spot, 0, 1, 0));
      if (left > 0.25) {
        hop.bounce();
        playRev(id, tune);
        return;
      }
      doing = trick;
      trick = (trick + 1) % 4;
      left = 1;
      [playRev, playScreech, playTurbo, playJump][doing]!(id, tune);
    });
    return (dt, time) => {
      const pose = traffic.pose(id);
      const car = traffic.get(id);
      root.visible = !!pose;
      if (!pose || !car) return;
      const moved = car.travelled - travelled;
      travelled = car.travelled;
      root.x = pose.x;
      root.z = pose.z;
      root.ry = Math.atan2(pose.hx, pose.hz);
      for (const { part, r } of wheels) part.rx = (part.rx + moved / r) % TURN;
      hop.update(dt);
      hop.apply(body);
      // It leans out of the bends.
      const turning = Math.sin(root.ry - heading) / Math.max(dt, 1e-3);
      heading = root.ry;
      lean = ease(lean, Math.max(-0.16, Math.min(0.16, turning * 0.09)), 8, dt);
      body.rz = lean;
      body.rx = body.ry = body.z = 0;
      body.y += Math.abs(Math.sin(time * 23 + i)) * 0.012;
      if (left > 0) left = Math.max(0, left - dt / SECONDS[doing]!);
      const t = 1 - left;
      const arc = left > 0 ? Math.sin(Math.PI * t) : 0;
      if (left > 0 && doing === 0) {
        // On its back wheels.
        const up = smoothstep(Math.min(1, t * 5, left * 5)) * (0.62 + Math.sin(time * 14) * 0.04);
        body.rx = -up;
        body.y += Math.sin(up) * 0.6;
      } else if (left > 0 && doing === 1) body.ry = smoothstep(t) * TURN * 2;
      else if (left > 0 && doing === 3) {
        body.y += arc * 1.5;
        body.rz = smoothstep(t) * TURN;
      }
      fire.visible = left > 0 && doing === 2;
      if (fire.visible) {
        fire.sz = (0.8 + Math.sin(time * 40) * 0.25) * Math.min(1, left * 4) + 0.2;
        body.sz *= 1.12;
        body.y += 0.03;
      }
      if (left > 0 && doing < 3) {
        smoke -= dt * 16;
        if (smoke <= 0) {
          smoke = 1;
          root.locate(spot, 0, 0.2, -0.9);
          bits.puff(spot.x, spot.y, spot.z, 0.26, doing === 2 ? 0xffb35c : 0xeef1f6, 0.25);
        }
      }
    };
  });
  return (dt, time) => {
    if (!shared) traffic.step(dt);
    for (const update of updates) update(dt, time);
  };
}

/** The audience jumps up in a wave. */
function createCrowds(world: World, { stands }: RaceTown): Update {
  const { stage, effects, tappable } = world;
  const updates = stands.map(({ x, z, width, depth }, n): Update => {
    const COLUMNS = Math.floor(width / 1.1);
    const groups = Array.from({ length: COLUMNS }, (_, i) => {
      const s = sculpt();
      for (let row = 0; row < 3; row++)
        for (const k of [0, 1])
          fan(
            s,
            i * 7 + row * 3 + k + n,
            (k - 0.5) * 0.52,
            row * 0.45,
            depth / 2 - (depth / 3) * (row + 0.62),
          );
      const at = ((i + 0.5) / COLUMNS - 0.5) * (width - 0.3);
      return { part: stage.part(s).at(x + at, 0.36, z), hop: new Hop(2.2), wait: -1 };
    });
    let next = 4 + n * 5;
    const wave = (from: number) =>
      groups.forEach((g, i) => {
        if (g.wait < 0) g.wait = Math.abs(i - from) * 0.09;
      });
    groups.forEach(({ part }, i) => {
      if (i % 2 === 0) return;
      tappable(part, 0.8, 0.9, () => {
        wave(i);
        playCheer(String(n));
        effects.confetti(newVector().set(part.x, 1.8, z));
      });
    });
    return (dt, time) => {
      next -= dt;
      if (next < 0) {
        next = 9 + n * 2;
        wave(groups.length);
      }
      groups.forEach(({ part, hop }, i) => {
        const g = groups[i]!;
        if (g.wait >= 0) {
          g.wait -= dt;
          if (g.wait < 0) hop.bounce();
        }
        hop.update(dt);
        hop.apply(part, 0.34);
        part.rz = Math.sin(time * 2.4 + i * 0.8) * 0.03;
      });
    };
  });
  return (dt, time) => updates.forEach((update) => update(dt, time));
}

/** The arch over the finish with its lights, and somebody with a flag. */
function createFinish(world: World): Update {
  const { stage, effects, tappable } = world;
  const { x, z } = START;
  const arch = sculpt();
  for (const s of [-1, 1])
    arch
      .box(0.26, 2.7, 0.26, PALETTE.red, 0, 1.3, s * 2.05)
      .ball(0.2, PALETTE.yellow, 0, 2.95, s * 2.05, undefined, 8);
  arch.box(0.2, 0.72, 4.3, 0xffffff, 0, 2.42, 0);
  for (let i = 0; i < 14; i++)
    for (const row of [0, 1])
      if ((i + row) % 2) arch.box(0.22, 0.16, 0.3, 0x2f2c3f, 0, 2.15 + row * 0.55, -1.95 + i * 0.3);
  const root = stage.part(arch, { shadow: true }).at(x, 0, z).fix();
  const lamps = [-1, 0, 1].map((i) =>
    stage
      .part(sculpt().ball(0.17, 0xffffff, 0.1, 0, 0, [0.6, 1, 1], 9), { parent: root })
      .at(0.06, 2.43, -i * 0.6),
  );
  let since = Infinity;
  const go = () => {
    if (since < 2) return;
    since = 0;
    playStart();
  };
  tappable(root, 2.3, 1.2, go);

  const marshal = stage
    .part(crew(0xff9248, 1), { shadow: true })
    .at(x - 0.5, GROUND, z + 2.35)
    .turn(0, TO_CAMERA, 0);
  const flag = stage.part(checkeredFlag(), { parent: marshal }).at(0.2, 0.34, 0.1);
  const hop = new Hop(2.4);
  let waving = 0;
  const spot = newVector();
  tappable(marshal, 0.6, 0.55, () => {
    waving = 3;
    hop.bounce();
    playCheer('flag');
    effects.confetti(marshal.locate(spot, 0, 1.4, 0));
  });
  return (dt, time) => {
    const before = since;
    since += dt;
    if (before < 1.8 && since >= 1.8) {
      effects.confetti(newVector().set(x, 2.8, z));
      waving = 3;
    }
    lamps.forEach((lamp, i) => {
      const green = since >= 1.8 && since < 5;
      const red = since < 1.8 && since >= i * 0.6;
      lamp.tint(green ? 0x3cff8a : red ? 0xff3b30 : 0x6b6f80, green || red ? 1.25 : 1);
    });
    waving = Math.max(0, waving - dt);
    hop.update(dt);
    hop.apply(marshal, GROUND);
    flag.rz = Math.sin(time * (waving > 0 ? 13 : 3)) * (waving > 0 ? 0.75 : 0.3) - 0.2;
  };
}

/** Mechanics who change all wheels of a car that is on its jacks. */
function createPits(world: World, { pits }: RaceTown): Update {
  const { stage, bits, tappable } = world;
  const spot = newVector();
  const updates = [0, 1, 2].map((i): Update => {
    const x = pits.x + (i - 1) * 3;
    const z = pits.z + 2.15;
    const color = [0xf2545b, 0xffd23f, 0x1fb6a6][i]!;
    const team = [-1, 1].map((side) => {
      const part = stage
        .part(crew(color, i + (side > 0 ? 2 : 0)), { shadow: true })
        .at(x + side * 1.15, GROUND + 0.05, z)
        .turn(0, side > 0 ? 0.2 : 1.3, 0);
      const wheel = stage
        .part(racerWheel(0.21, color), { parent: part })
        .at(0, 0.34, 0.24)
        .turn(0, Math.PI / 2, 0);
      return { part, wheel, hop: new Hop(2.2) };
    });
    // A car being worked on in the middle one; the others wait for visitors.
    const car =
      i === 1
        ? stage
            .part(racerBody({ main: 0xffffff, accent: color, number: 4, kind: 'coupe' }), {
              shadow: true,
            })
            .at(x, 0.1, z)
            .turn(0, Math.PI / 2, 0)
        : null;
    if (car)
      for (const [side, along, r] of RACER_WHEELS)
        for (const s of [-side, side])
          stage.part(racerWheel(r, color), { parent: car }).at(s, r, along);
    let busy = 0;
    let next = 3 + i * 4;
    const work = () => {
      busy = 1.2;
      for (const { hop } of team) hop.bounce();
    };
    tappable(stage.part(null).at(x, 0.4, z).fix(), 0, 1.1, () => {
      work();
      playWrench(String(i));
    });
    return (dt, time) => {
      next -= dt;
      if (next < 0) {
        next = 11;
        work();
      }
      const before = Math.floor(busy * 10);
      busy = Math.max(0, busy - dt);
      for (const { part, wheel, hop } of team) {
        hop.update(dt);
        hop.apply(part, GROUND + 0.05);
        wheel.rx = busy > 0 ? wheel.rx + dt * 16 : wheel.rx;
      }
      if (car) {
        car.y = 0.02 + (busy > 0 ? 0.16 + Math.abs(Math.sin(time * 30)) * 0.03 : 0);
        if (busy > 0 && Math.floor(busy * 10) !== before) {
          car.locate(spot, 0.5, 0.3, 0.6);
          bits.puff(spot.x, spot.y, spot.z, 0.12, 0xffd257, 0.3);
        }
      }
    };
  });
  return (dt, time) => updates.forEach((update) => update(dt, time));
}

/** The slowest animals of all have won. */
function createPodium(world: World, { podium }: RaceTown): Update {
  const { stage, effects, tappable } = world;
  const places = [
    [0, 0.7],
    [-1.05, 0.47],
    [1.05, 0.29],
  ] as const;
  const winners = places.map(([dx, y], i) => ({
    y,
    part: stage
      .part(winner(i), { shadow: true })
      .at(podium.x + dx, y, podium.z)
      .turn(0, 0.5, 0),
    hop: new Hop(2.6),
  }));
  const cup = stage
    .part(
      sculpt()
        .tube(0.13, 0.05, 0.2, 0xffc533, 0, 0.24, 0, undefined, 8)
        .tube(0.03, 0.03, 0.14, 0xffc533, 0, 0.1, 0, undefined, 6)
        .tube(0.09, 0.1, 0.05, 0xb07a4a, 0, 0.02, 0, undefined, 8)
        .ring(0.08, 0.02, 0xffc533, -0.14, 0.25, 0, undefined, 8)
        .ring(0.08, 0.02, 0xffc533, 0.14, 0.25, 0, undefined, 8),
    )
    .at(podium.x, 1.4, podium.z);
  let party = 0;
  const spot = newVector();
  tappable(winners[0]!.part, 0.4, 1.2, () => {
    party = 2.6;
    winners.forEach(({ hop }, i) => hop.bounce(1 - i * 0.12));
    playVictory();
    effects.confetti(spot.set(podium.x, 2, podium.z + 0.4));
  });
  return (dt, time) => {
    party = Math.max(0, party - dt);
    winners.forEach(({ part, hop, y }, i) => {
      if (party > 0 && hop.resting) hop.bounce(0.7);
      hop.update(dt);
      hop.apply(part, y, 1.15);
      part.rz = Math.sin(time * 2 + i) * 0.05;
    });
    cup.y =
      1.42 + Math.sin(time * 2.2) * 0.05 + (party > 0 ? Math.abs(Math.sin(party * 7)) * 0.4 : 0);
    cup.ry = (cup.ry + dt * (party > 0 ? 9 : 1.2)) % TURN;
  };
}

/** A golden car on a turntable. */
function createShow(world: World, { turntable }: RaceTown): Update {
  const { stage, effects, bits, tappable } = world;
  const { x, z } = turntable;
  const car = stage
    .part(racerBody({ main: 0xffc533, accent: 0xffffff, number: 1, kind: 'formula' }), {
      shadow: true,
    })
    .at(x, 0.1, z)
    .scale(1.25);
  const wheels = RACER_WHEELS.flatMap(([side, along, r]) =>
    [-side, side].map((s) => stage.part(racerWheel(r, 0xffc533), { parent: car }).at(s, r, along)),
  );
  const spot = newVector();
  let speed = 0.5;
  let smoke = 0;
  tappable(car, 0.5, 1.1, () => {
    speed = 9;
    playRev('show', 1.2);
    effects.sparkle(car.locate(spot, 0, 1, 0));
  });
  return (dt) => {
    speed = ease(speed, 0.5, 1.1, dt);
    car.ry = (car.ry + speed * dt) % TURN;
    for (const wheel of wheels) wheel.rx = (wheel.rx + Math.max(0, speed - 0.6) * 4 * dt) % TURN;
    smoke -= dt * speed;
    if (speed < 2 || smoke > 0) return;
    smoke = 0.7;
    car.locate(spot, 0, 0.2, -0.8);
    bits.puff(spot.x, spot.y, spot.z, 0.28, 0xffffff, 0.3);
  };
}

/** Walls of tyres that bounce, and signals where the railway crosses the S-train. */
function createTrackside(world: World, race: RaceTown): Update {
  const { stage, tappable, locks } = world;
  const updates: Update[] = [];
  const stacks = [
    [-4.25, -64.5, 1],
    [-4.25, -71.5, 1],
    [-31, -53.3, 0],
    [-26, -53.3, 0],
    [-36.7, -61, 1],
    [-36.7, -71, 1],
    [-16.9, -59.9, 0],
  ] as const;
  stacks.forEach(([x, z, along], i) => {
    const part = stage
      .part(tyres(i), { shadow: true })
      .at(x, GROUND, z)
      .turn(0, along ? Math.PI / 2 : 0, 0);
    const hop = new Hop(2.6);
    tappable(part, 0.3, 0.6, () => {
      hop.bounce();
      playBoing(String(i));
    });
    updates.push((dt) => {
      hop.update(dt);
      hop.apply(part, GROUND);
    });
  });
  race.diamonds.forEach(({ x, z }, i) => {
    const mast = stage
      .part(
        sculpt()
          .tube(0.045, 0.055, 1.3, 0x8d97a8, 0, 0.65, 0, undefined, 5)
          .box(0.26, 0.56, 0.14, 0x2f2c3f, 0, 1.4, 0),
      )
      .at(x + 1.5, GROUND, z - 1.7)
      .turn(0, TO_CAMERA, 0)
      .fix();
    const [stop, go] = [0.13, -0.13].map((y) =>
      stage
        .part(sculpt().ball(0.09, 0xffffff, 0, 0, 0, undefined, 7), { parent: mast })
        .at(0, 1.4 + y, 0.08),
    ) as [ReturnType<typeof stage.part>, ReturnType<typeof stage.part>];
    updates.push(() => {
      const busy = locks[i]?.owner != null;
      stop.tint(busy ? 0xff3b30 : 0x5a3038, busy ? 1.25 : 1);
      go.tint(busy ? 0x2c4a3a : 0x3cff8a, busy ? 1 : 1.25);
    });
  });
  return (dt, time) => updates.forEach((update) => update(dt, time));
}

/** Everything that moves in the racing area. */
export function createRace(world: World, race: RaceTown): Actor {
  const updates = [
    createBullet,
    createRacers,
    createCrowds,
    createFinish,
    createPits,
    createPodium,
    createShow,
    createTrackside,
  ].map((create) => create(world, race));
  return {
    update(dt, time) {
      for (let i = 0; i < updates.length; i++) updates[i]!(dt, time);
    },
  };
}
