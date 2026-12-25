import { BRIGHT, Hop, isHidden, newVector, TO_CAMERA, type Actor, type World } from './common.ts';
import type { Clearing } from './meadow.ts';
import { sculpt, type Sculpt } from './sculpt.ts';
import { playSoft, playStack } from './seasonSounds.ts';
import type { Part } from './stage.ts';

const EYE = 0x2b2430;
const SNOW = 0xffffff;
const TWIG = 0x7a5236;
/** There are never more than this; the oldest one makes room for a new one. */
export const MOST_SNOWMEN = 8;
/** A tap this close to one that is not finished adds to it. */
const REACH = 3.5;
const AWAY = -60;
const FLIGHT = 0.4;
const DANCE = 2.6;
const spot = newVector();

/** In the order in which they come, each with the height of its middle. */
const pieces = (k: number): readonly (readonly [Sculpt, number])[] => {
  const scarf = BRIGHT[(k * 3 + 2) % 8]!;
  const color = BRIGHT[(k * 3) % 8]!;
  const twigs = sculpt();
  for (const side of [-1, 1])
    twigs
      .bar([side * 0.26, 0.92, 0], [side * 0.62, 1.16, 0.06], 0.026, TWIG, 4)
      .bar([side * 0.5, 1.08, 0.04], [side * 0.62, 1.0, 0.1], 0.018, TWIG, 3);
  return [
    [sculpt().ball(0.42, SNOW, 0, 0.34, 0, [1, 0.9, 1], 10), 0.34],
    [sculpt().ball(0.31, SNOW, 0, 0.86, 0, [1, 0.95, 1], 10), 0.86],
    [sculpt().ball(0.24, SNOW, 0, 1.27, 0, undefined, 10), 1.27],
    [
      sculpt()
        .dot(0.038, EYE, -0.09, 1.35, 0.21)
        .dot(0.038, EYE, 0.09, 1.35, 0.21)
        .ring(0.1, 0.017, EYE, 0, 1.22, 0.215, [-0.2, 0, Math.PI], 8, Math.PI)
        .dot(0.038, EYE, 0, 0.78, 0.3)
        .dot(0.038, EYE, 0, 0.92, 0.3),
      1.2,
    ],
    [sculpt().cone(0.055, 0.32, 0xff8a2b, 0, 1.26, 0.36, [Math.PI / 2, 0, 0], 6), 1.26],
    [twigs, 1.05],
    [
      sculpt()
        .tube(0.2, 0.23, 0.1, scarf, 0, 1.11, 0, undefined, 9)
        .box(0.1, 0.3, 0.05, scarf, 0.13, 0.98, 0.25, [-0.15, 0, 0.12]),
      1.1,
    ],
    [
      k % 2
        ? sculpt()
            .tube(0.16, 0.21, 0.24, color, 0, 1.55, 0, undefined, 10)
            .ring(0.2, 0.05, BRIGHT[(k * 3 + 1) % 8]!, 0, 1.45, 0, [Math.PI / 2, 0, 0], 10)
            .ball(0.075, SNOW, 0, 1.7, 0, undefined, 6)
        : sculpt()
            .tube(0.27, 0.27, 0.04, 0x3a3550, 0, 1.46, 0, undefined, 10)
            .tube(0.17, 0.17, 0.28, 0x3a3550, 0, 1.61, 0, undefined, 10)
            .tube(0.175, 0.175, 0.06, color, 0, 1.52, 0, undefined, 10),
      1.5,
    ],
  ];
};
/** Taps that make a whole snowman. */
export const SNOWMAN_PIECES = 8;

interface Snowman {
  root: Part;
  body: Part;
  pieces: { part: Part; height: number; age: number; dx: number; dz: number }[];
  /** How many of them are there. */
  done: number;
  /** Higher is newer. */
  order: number;
  dance: number;
  hop: Hop;
}

export interface SnowmanBuilder extends Actor {
  /**
   * Somebody taps the snow here. The next piece flies to the snowman close by, or a new one is
   * started if `start` allows it. False if nothing happened.
   */
  build(x: number, z: number, start: boolean): boolean;
}

/** Snowmen that are built by tapping the snow, a piece for every tap. */
export function createSnowmanBuilder(world: World, clearing?: Clearing): SnowmanBuilder {
  const { stage, bits, layout } = world;
  let count = 0;
  const men = Array.from({ length: MOST_SNOWMEN }, (_, k): Snowman => {
    const root = stage.part(null).at(0, AWAY, 0).turn(0, TO_CAMERA, 0);
    const body = stage.part(null, { parent: root });
    const man: Snowman = {
      root,
      body,
      pieces: pieces(k).map(([shape, height], i) => {
        const part = stage.part(shape, { parent: body, shadow: i < 3 || i === 7 });
        part.visible = false;
        return { part, height, age: 0, dx: 0, dz: 0 };
      }),
      done: 0,
      order: 0,
      dance: 0,
      hop: new Hop(1.6),
    };
    const tap = () => {
      if (man.done < SNOWMAN_PIECES) {
        add(man, root.x + 0.9, root.z + 0.9);
        return;
      }
      man.dance = DANCE;
      man.hop.bounce();
      playSoft(`built${k}`);
      bits.splash(root.x, root.y + 1.2, root.z, 14, 2.6, 1.4, SNOW);
    };
    world.tappable(root, 0.4, 0.45, tap);
    world.tappable(root, 1.1, 0.35, tap);
    return man;
  });
  const clear = (man: Snowman) => {
    man.done = 0;
    man.dance = 0;
    man.root.y = AWAY;
    for (const { part } of man.pieces) part.visible = false;
  };

  /** The next piece comes flying from this place. */
  function add(man: Snowman, x: number, z: number): void {
    const { root } = man;
    const piece = man.pieces[man.done]!;
    const [dx, dz] = [x - root.x, z - root.z];
    const [c, s] = [Math.cos(root.ry), Math.sin(root.ry)];
    piece.dx = c * dx - s * dz;
    piece.dz = s * dx + c * dz;
    piece.age = 0;
    piece.part.visible = true;
    bits.splash(x, root.y + 0.1, z, 6, 2, 0.9, SNOW);
    playStack(man.done, SNOWMAN_PIECES);
    if (++man.done < SNOWMAN_PIECES) return;
    man.dance = DANCE + FLIGHT;
    world.effects.sparkle(spot.set(root.x, root.y + 1.7, root.z));
    bits.heart(root.x, root.y + 1.8, root.z, 3);
  }

  return {
    build(x, z, start) {
      let best: Snowman | null = null;
      let distance = REACH;
      for (const man of men) {
        if (man.done === 0 || man.done === SNOWMAN_PIECES) continue;
        const d = Math.hypot(man.root.x - x, man.root.z - z);
        if (d < distance) [best, distance] = [man, d];
      }
      if (!best) {
        const at = start ? clearing?.(x, z, 0.45, 1.8) : null;
        if (!at || isHidden(layout, at.x, at.z)) return false;
        // Not inside one that stands there already.
        if (men.some((m) => m.done > 0 && Math.hypot(m.root.x - at.x, m.root.z - at.z) < 0.95))
          return false;
        best = men.reduce((a, b) => (b.order < a.order ? b : a));
        clear(best);
        best.order = ++count;
        best.root.at(at.x, at.y, at.z);
      }
      add(best, x, z);
      return true;
    },
    update(dt, time) {
      // They melt when winter is over.
      const melted = world.mood.share.winter < 0.1;
      for (const man of men) {
        if (man.done === 0) continue;
        if (melted) {
          clear(man);
          continue;
        }
        const { root, body, hop } = man;
        man.dance = Math.max(0, man.dance - dt);
        hop.update(dt);
        hop.apply(body);
        const d = Math.min(1, man.dance);
        body.rz = Math.sin(time * 10) * 0.15 * d;
        body.ry = Math.sin(time * 5) * 0.4 * d;
        man.pieces.forEach((piece, i) => {
          if (i >= man.done) return;
          const { part, height } = piece;
          const before = piece.age;
          piece.age += dt;
          const t = Math.min(1, piece.age / FLIGHT);
          part.at(
            piece.dx * (1 - t),
            (0.2 - height) * (1 - t) + Math.sin(t * Math.PI) * 0.9,
            piece.dz * (1 - t),
          );
          if (i === SNOWMAN_PIECES - 1 && t === 1) part.y = Math.abs(Math.sin(time * 8)) * 0.28 * d;
          if (before < FLIGHT && t === 1) {
            hop.bounce(0.35);
            bits.splash(root.x, root.y + height, root.z, 5, 1.6, 1, SNOW);
          }
        });
      }
    },
  };
}
