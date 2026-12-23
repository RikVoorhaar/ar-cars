import type { World } from './common.ts';
import { ease, PALETTE } from './common.ts';
import { LOWERING, type RailRun } from './railRun.ts';
import { sculpt } from './sculpt.ts';

const UP = 1.3;

/** Barriers and blinking lights at every street that the light rail crosses. */
export function createCrossings(world: World, run: RailRun) {
  const { stage, layout } = world;
  const barriers = layout.crossings.map((crossing) => {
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
        .at(-half - 0.22, 0, -1.02)
        .fix();
      stage.part(post(), { parent: foot }).fix();
      return {
        foot,
        arm: stage.part(bar(), { parent: foot }).at(0, 0.74, 0.14),
        lamps: [-1, 1].map((s) => stage.part(lamp(s), { parent: foot })),
      };
    });
    const street = run.gates.flatMap((g) => g.members).find((m) => m.id === crossing.id);
    const barrier = { street, sides, down: 0, fun: 0, jolt: 0 };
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
        const closed = barrier.street?.closed ?? false;
        const step = dt / (closed ? LOWERING * 0.8 : 0.7);
        barrier.down = closed ? Math.min(1, barrier.down + step) : Math.max(0, barrier.down - step);
        if (barrier.fun > 0) barrier.fun -= dt;
        barrier.jolt = ease(barrier.jolt, 0, 2.5, dt);
        const eased = barrier.down * barrier.down * (3 - 2 * barrier.down);
        const angle = UP * (1 - eased) + Math.sin(time * 16) * 0.16 * barrier.jolt;
        const lit = closed || barrier.fun > 0;
        const phase = Math.floor(time * 3.4) % 2;
        for (const { arm, lamps } of barrier.sides) {
          arm.rz = angle;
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
