import type { Crossing } from '../layoutTypes.ts';
import type { World } from './common.ts';
import { ease, PALETTE } from './common.ts';
import { LOWERING } from './railRun.ts';
import { sculpt } from './sculpt.ts';
import type { Part } from './stage.ts';

const UP = 1.3;

interface Street {
  crossing: Omit<Crossing, 'index'>;
  closed(): boolean;
  /** With traffic lights besides the barriers. */
  lights?: boolean;
}

/** Barriers and blinking lights at every street that trains cross. */
export function createCrossings(world: World, streets: readonly Street[]) {
  const { stage } = world;
  const barriers = streets.map(({ crossing, closed, lights = false }) => {
    const root = stage.part(null).at(crossing.x, 0, crossing.z).turn(0, crossing.turn, 0).fix();
    const half = crossing.roadWidth / 2;
    const post = () =>
      sculpt()
        .tube(0.055, 0.075, 1.25, 0xffffff, 0, 0.62, 0, undefined, 6)
        .box(0.52, 0.24, 0.07, PALETTE.dark, 0, 1.24, 0)
        .box(0.22, 0.26, 0.2, PALETTE.red, 0, 0.72, 0);
    const lamp = (side: number) =>
      sculpt()
        .ball(0.085, 0xffffff, side * 0.14, 1.24, 0.045, [1, 1, 0.7], 6)
        .ball(0.085, 0xffffff, side * 0.14, 1.24, -0.045, [1, 1, 0.7], 6);
    // Unturned, the bar starts at the post and reaches over one lane, towards +x.
    const bar = () => {
      const s = sculpt();
      const length = half + 0.1;
      const n = 5;
      for (let i = 0; i < n; i++)
        s.box(
          length / n,
          0.09,
          0.07,
          i % 2 ? 0xffffff : PALETTE.red,
          ((i + 0.5) * length) / n,
          0,
          0,
        );
      return s;
    };
    const sides = [0, Math.PI].map((turn) => {
      const side = stage.part(null, { parent: root }).turn(0, turn, 0).fix();
      const foot = stage
        .part(null, { parent: side })
        .at(-half - 0.22, 0, -crossing.half - 0.07)
        .fix();
      stage.part(post(), { parent: foot }).fix();
      return {
        foot,
        arm: stage.part(bar(), { parent: foot }).at(0, 0.74, 0.14),
        lamps: [-1, 1].map((s) => stage.part(lamp(s), { parent: foot })),
        signal: lights ? trafficLight(world, foot) : null,
      };
    });
    const barrier = { isClosed: closed, sides, down: 0, fun: 0, jolt: 0 };
    for (const { foot } of sides)
      world.tappable(foot, 0.9, 0.5, () => {
        barrier.fun = 1.6;
        barrier.jolt = 1;
        world.play('barrier', String(crossing.id));
      });
    return barrier;
  });

  return {
    update(dt: number, time: number): void {
      for (const barrier of barriers) {
        const closed = barrier.isClosed();
        const step = dt / (closed ? LOWERING * 0.8 : 0.7);
        barrier.down = closed ? Math.min(1, barrier.down + step) : Math.max(0, barrier.down - step);
        if (barrier.fun > 0) barrier.fun -= dt;
        barrier.jolt = ease(barrier.jolt, 0, 2.5, dt);
        const eased = barrier.down * barrier.down * (3 - 2 * barrier.down);
        const angle = UP * (1 - eased) + Math.sin(time * 16) * 0.16 * barrier.jolt;
        const lit = closed || barrier.fun > 0;
        const phase = Math.floor(time * 3.4) % 2;
        for (const { arm, lamps, signal } of barrier.sides) {
          arm.rz = angle;
          signal?.(closed || barrier.down > 0.5);
          lamps.forEach((lamp, i) => {
            const on = lit && phase === i;
            lamp.red = on ? 1.6 : 0.42;
            lamp.green = on ? 0.18 : 0.12;
            lamp.blue = on ? 0.15 : 0.14;
          });
        }
      }
    },
  };
}

/** A big traffic light on a pole beside the barrier: red as long as a train is coming. */
function trafficLight({ stage }: World, foot: Part): (red: boolean) => void {
  const frame = sculpt()
    .tube(0.05, 0.065, 1.7, 0x59606e, 0, 0.85, 0, undefined, 6)
    .box(0.36, 0.78, 0.2, PALETTE.dark, 0, 2.02, 0)
    .box(0.44, 0.05, 0.34, PALETTE.dark, 0, 2.43, 0);
  const pole = stage.part(frame, { parent: foot, shadow: true }).at(-0.42, 0, -0.1).fix();
  // Seen from both sides of the tracks.
  const lamp = (y: number) => {
    const s = sculpt();
    for (const z of [-0.1, 0.1]) s.ball(0.135, 0xffffff, 0, y, z, [1, 1, 0.5], 9);
    return stage.part(s, { parent: pole });
  };
  const [stop, go] = [lamp(2.21), lamp(1.85)];
  return (red) => {
    stop.tint(0xff3b30, red ? 1.5 : 0.25);
    go.tint(0x2fe06a, red ? 0.22 : 1.35);
  };
}
