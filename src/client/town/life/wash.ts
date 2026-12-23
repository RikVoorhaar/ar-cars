import type { RailLineId } from '../layoutTypes.ts';
import { BRIGHT, ease, newVector, type World } from './common.ts';
import type { RailRun } from './railRun.ts';
import { RAIL_TOP } from './railTrack.ts';
import { sculpt, type Sculpt } from './sculpt.ts';
import { newSpot, type Track } from './track.ts';

/** Train washes: brushes that spin, water and lots of bubbles for every train that comes through. */

const DEEP = 1.5;
/** From the middle of the track to the middle of its walls. */
const SIDE = 0.85;
const BLUE = 0x3aa7e8;
const TURN = Math.PI * 2;
/** Low enough for most trains to be cosy, or with room for a giraffe or a wire. */
export const LOW = 1.62;
export const HIGH = 2.5;

/** Along the lines, where nothing stands in front of them. */
export const WASHES: readonly {
  line: 'railway' | RailLineId;
  x: number;
  z: number;
  high: number;
}[] = [
  { line: 'railway', x: 27, z: 22.9, high: HIGH },
  { line: 'railway', x: -40.6, z: -60, high: HIGH },
  { line: 'sTrain', x: 14, z: 26, high: LOW + 0.3 },
  { line: 'sTrain', x: 52, z: -46.8, high: LOW + 0.3 },
  { line: 'metro', x: 28.5, z: -24, high: LOW + 0.1 },
  { line: 'lightRail', x: 53, z: -18, high: HIGH },
];

function arch(high: number): Sculpt {
  const s = sculpt();
  for (const x of [-SIDE, SIDE]) {
    s.box(0.2, high + 0.15, DEEP, BLUE, x, high / 2 - 0.07, 0);
    // A window to see the train go through.
    s.box(0.22, high * 0.42, DEEP * 0.55, 0xbfeaff, x, high * 0.55, 0);
  }
  s.box(1.94, 0.22, DEEP + 0.1, 0xffffff, 0, high + 0.11, 0)
    .box(1.96, 0.1, DEEP + 0.12, BLUE, 0, high + 0.02, 0)
    // The sign over the way in, which looks at you.
    .box(1.5, 0.52, 0.16, BLUE, 0, high + 0.38, DEEP / 2)
    .eyes(0.17, high + 0.4, DEEP / 2 + 0.09, 0.28);
  for (const x of [-0.6, 0, 0.6])
    s.ball(0.13, 0x8fe0ff, x, high + 0.3, -0.3, undefined, 6).cone(
      0.11,
      0.2,
      0x8fe0ff,
      x,
      high + 0.44,
      -0.3,
      undefined,
      6,
    );
  return s;
}

/** An upright roller with soft stripes. */
function brush(tall: number, color: number): Sculpt {
  const s = sculpt();
  for (let i = 0; i < 6; i++) {
    const turn = (i / 6) * TURN;
    s.box(
      0.05,
      tall,
      0.2,
      i % 2 ? color : 0xffffff,
      Math.sin(turn) * 0.09,
      0,
      Math.cos(turn) * 0.09,
      [0, turn, 0],
    );
  }
  return s;
}

export interface Wash {
  /** Keeps it going for a while. */
  start(): void;
  /** `through` is the speed of the train that is inside, or null. */
  update(dt: number, through: number | null): void;
}

/** A wash over a track; the brushes and the water are at both ends. */
export function createWash(world: World, track: Track, place: number, high: number): Wash {
  const { stage, bits, effects, random } = world;
  const at = track.sample(place, newSpot());
  // The side with the eyes is the one that the camera sees.
  const seen = at.tx + at.tz >= 0 ? 1 : -1;
  const [tx, tz] = [at.tx * seen, at.tz * seen];
  const root = stage
    .part(arch(high), { shadow: true })
    .at(at.x, at.y + RAIL_TOP, at.z)
    .turn(0, Math.atan2(tx, tz), 0)
    .fix();
  const brushes = [-1, 1].flatMap((side) =>
    [-1, 1].map((end) => ({
      way: side * end,
      part: stage
        .part(brush(high - 0.35, BRIGHT[side * end > 0 ? 6 : 1]!), { parent: root })
        .at(side * 0.66, high / 2 - 0.02, end * (DEEP / 2 + 0.12)),
    })),
  );
  const spot = newVector();
  let busy = 0;
  let spin = 0;
  let bubbles = 0;
  let water = 0;
  let foam = 0;
  let inside = false;
  let speed = 0;
  /** Somewhere at one of its ends, mostly the one that is seen. */
  const mouth = (x: number, y: number) =>
    root.locate(spot, x, y, (random() < 0.75 ? 1 : -1) * (DEEP / 2 + 0.1 + random() * 0.4));
  const start = () => {
    busy = Math.max(busy, 3);
  };
  world.tappable(root, high * 0.7, 1, () => {
    start();
    world.play('wash', `${Math.round(at.x)}`);
  });
  return {
    start,
    update(dt, through) {
      if (through !== null) {
        busy = Math.max(busy, 0.4);
        speed = through * seen;
      } else if (inside) effects.sparkle(root.locate(spot, 0, high, 0)); // As good as new!
      inside = through !== null;
      const on = busy > 0;
      busy = Math.max(0, busy - dt);
      spin = ease(spin, on ? 15 : 0, 3, dt);
      for (const { part, way } of brushes) part.ry = (part.ry + spin * dt * way) % TURN;

      bubbles += dt * (on ? 46 : 0.8);
      for (; bubbles >= 1; bubbles--) {
        mouth((random() - 0.5) * 1.8, 0.3 + random() * (high + 0.5));
        // Some are carried along by the train.
        const drift = inside ? speed * random() * 0.5 : 0;
        bits.bubble(spot.x, spot.y, spot.z, tx * drift, tz * drift);
      }
      if (!on) return;
      water += dt * 12;
      for (; water >= 1; water--) {
        mouth((random() < 0.5 ? -1 : 1) * 0.6, high * (0.4 + random() * 0.55));
        bits.splash(spot.x, spot.y, spot.z, 5, 2.8, 1.8);
      }
      foam += dt * 14;
      for (; foam >= 1; foam--) {
        mouth((random() - 0.5) * 1.5, 0.1);
        bits.puff(spot.x, spot.y, spot.z, 0.34, random() < 0.6 ? 0xffffff : 0xd3f1ff, 0.6);
      }
    },
  };
}

/** The washes along a line, for its own trains and for scanned ones. */
export function washesOn(
  world: World,
  id: 'railway' | RailLineId,
  run: RailRun,
): (dt: number) => void {
  const { track, trains } = run;
  const round = track.length;
  const washes = WASHES.filter((w) => w.line === id && track.distanceTo(w.x, w.z) < 0.5).map(
    ({ x, z, high }) => {
      const place = track.nearest(x, z);
      return { place, wash: createWash(world, track, place, high) };
    },
  );
  return (dt) => {
    for (const { place, wash } of washes) {
      const train = trains.find((t) => (((t.s - place) % round) + round) % round < t.length);
      wash.update(dt, train && train.moved > 0 ? train.speed : null);
    }
  };
}
