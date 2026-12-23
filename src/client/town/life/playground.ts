import type { Actor, World } from './common.ts';
import { clamp, ease, newVector, openPlot, PALETTE, smoothstep, TO_CAMERA } from './common.ts';
import { Person, randomLook } from './person.ts';
import { sculpt } from './sculpt.ts';

const SEAT = 0.19;

/** A slide, swings, a seesaw and a sandpit, all in use. */
export function createPlayground(world: World): Actor {
  const { stage, bits, random } = world;
  const plot = openPlot(world, world.layout.sites.playground);
  const { root, width: w, depth: d, near: n } = plot;
  const kid = (parent = root) => new Person(world, randomLook(random, true), parent);

  stage
    .part(
      sculpt()
        .disc(1.25, 0xffb86b, -n * w * 0.22, 0.012, -d * 0.18, [1.25, 1, 0.85])
        .disc(1.1, 0x7fd3ff, n * w * 0.23, 0.014, -d * 0.2, [1.15, 1, 0.95])
        .disc(0.95, 0xc9a7ff, -n * w * 0.2, 0.016, d * 0.27, [1.25, 1, 0.75])
        // The sandpit, with a castle in it.
        .tube(0.95, 0.95, 0.14, PALETTE.red, n * w * 0.24, 0.07, d * 0.24, undefined, 6)
        .tube(0.83, 0.83, 0.02, PALETTE.sand, n * w * 0.24, 0.145, d * 0.24, undefined, 6)
        .tube(0.13, 0.19, 0.24, 0xeec97d, n * w * 0.3, 0.26, d * 0.2, undefined, 7)
        .cone(0.1, 0.14, 0xeec97d, n * w * 0.3, 0.44, d * 0.2, undefined, 7)
        .tube(0.09, 0.13, 0.17, 0xeec97d, n * w * 0.3 - 0.26, 0.23, d * 0.2 + 0.1, undefined, 7)
        .tube(0.09, 0.065, 0.13, PALETTE.blue, n * w * 0.2, 0.22, d * 0.33, undefined, 7),
      { parent: root },
    )
    .fix();

  // The slide points towards the camera's side.
  const slide = stage
    .part(null, { parent: root })
    .at(-n * w * 0.22 - n * 0.1, 0, -d * 0.18)
    .turn(0, n > 0 ? 0 : Math.PI, 0)
    .fix();
  const frame = sculpt();
  for (const x of [-1.0, -0.42])
    for (const z of [-0.29, 0.29])
      frame.tube(0.045, 0.045, 1.85, PALETTE.blue, x, 0.92, z, undefined, 6);
  frame
    .box(0.68, 0.07, 0.68, PALETTE.yellow, -0.71, 0.92, 0)
    .cone(0.62, 0.45, PALETTE.red, -0.71, 2.05, 0, [0, Math.PI / 4, 0], 4)
    .ball(0.08, PALETTE.yellow, -0.71, 2.3, 0, undefined, 6);
  const drop = Math.atan2(0.82, 1.5);
  const chute = Math.hypot(0.82, 1.5);
  frame.box(chute, 0.05, 0.46, PALETTE.orange, 0.35, 0.53, 0, [0, 0, -drop]);
  for (const z of [-0.24, 0.24])
    frame.box(chute, 0.17, 0.05, PALETTE.yellow, 0.35, 0.58, z, [0, 0, -drop]);
  frame.box(0.35, 0.05, 0.46, PALETTE.orange, 1.24, 0.12, 0);
  for (let i = 0; i < 4; i++)
    frame.box(0.05, 0.05, 0.46, PALETTE.green, -1.24 + i * 0.05, 0.15 + i * 0.21, 0);
  for (const z of [-0.23, 0.23]) frame.bar([-1.28, 0, z], [-1.02, 0.95, z], 0.03, PALETTE.green);
  stage.part(frame, { parent: slide, shadow: true }).fix();

  /** Up the ladder, down the slide and around: [seconds, x, y, z, heading]. */
  const ROUND = [
    [0, -1.35, 0, 0, Math.PI / 2],
    [1.5, -1.0, 0.95, 0, Math.PI / 2],
    [2.1, -0.45, 0.97, 0, Math.PI / 2],
    [3.0, 1.0, 0.16, 0, Math.PI / 2],
    [3.3, 1.45, 0, 0.15, 0.6],
    [4.1, 1.1, 0, 0.72, -Math.PI / 2],
    [6.2, -1.2, 0, 0.72, -Math.PI / 2],
    [6.8, -1.35, 0, 0.1, Math.PI / 2],
  ] as const;
  const LAP = 7;
  const sliders = [0, LAP / 2].map((at) => ({ at, person: kid(slide) }));
  let rush = 0;
  const spot = newVector();
  const ride = () => {
    rush = 2.2;
    for (const { person } of sliders) person.cheering = 1.6;
    world.play('whee', 'slide');
    slide.locate(spot, 1, 0.6, 0);
    bits.note(spot.x, spot.y, spot.z, 2);
  };
  world.tappable(slide, 0.8, 1.1, ride);

  function moveSlider(s: (typeof sliders)[number], dt: number): void {
    s.at = (s.at + dt * (rush > 0 ? 2.4 : 1)) % LAP;
    let k = 0;
    while (k < ROUND.length - 1 && ROUND[k + 1]![0] <= s.at) k++;
    const a = ROUND[k]!;
    const b = ROUND[(k + 1) % ROUND.length]!;
    const until = k === ROUND.length - 1 ? LAP : b[0];
    const t = clamp((s.at - a[0]) / (until - a[0]), 0, 1);
    const { person } = s;
    const sliding = k === 2;
    const u = sliding ? t * t : t;
    person.root.x = a[1] + (b[1] - a[1]) * u;
    person.root.z = a[3] + (b[3] - a[3]) * u;
    const y = a[2] + (b[2] - a[2]) * u;
    if (sliding) {
      person.sit(dt, true);
      person.root.scale(person.size).turn(0, Math.PI / 2, 0);
      person.root.y = y - SEAT + 0.08;
      person.heading = Math.PI / 2;
    } else {
      const cheering = person.cheering;
      person.cheering = 0; // no stopping halfway the ladder
      person.walk(dt, dt * (k < 2 ? 0.7 : 1.3), a[4], y);
      person.cheering = Math.max(0, cheering - dt);
    }
  }

  // Swings.
  const swingX = n * w * 0.23;
  const swingZ = -d * 0.22;
  const TOP = 1.55;
  const bars = sculpt().bar([-0.95, TOP, 0], [0.95, TOP, 0], 0.05, PALETTE.red, 6);
  for (const x of [-0.95, 0.95])
    for (const z of [-0.45, 0.45]) bars.bar([x, 0, z], [x, TOP, 0], 0.045, PALETTE.teal, 6);
  stage.part(bars, { parent: root, shadow: true }).at(swingX, 0, swingZ).fix();
  const swings = [-0.42, 0.42].map((x, i) => {
    const pivot = stage.part(
      sculpt()
        .box(0.018, 1.05, 0.018, 0xffffff, -0.16, -0.53, 0)
        .box(0.018, 1.05, 0.018, 0xffffff, 0.16, -0.53, 0)
        .box(0.38, 0.05, 0.22, PALETTE.yellow, 0, -1.07, 0),
      { parent: root },
    );
    pivot.at(swingX + x, TOP, swingZ);
    const person = kid(pivot);
    person.root.at(0, -1.03 - SEAT + 0.04, 0);
    const swing = { pivot, person, phase: i * 2.1, high: 0.45 };
    world.tappable(pivot, -0.7, 0.45, () => {
      swing.high = 1.15;
      person.cheering = 1.6;
      world.play('whee', `swing${i}`);
    });
    return swing;
  });

  // The seesaw.
  const board = stage.part(
    sculpt()
      .box(2.1, 0.07, 0.24, PALETTE.green)
      .bar([-0.68, 0.03, 0], [-0.68, 0.24, 0], 0.025, PALETTE.red)
      .bar([0.68, 0.03, 0], [0.68, 0.24, 0], 0.025, PALETTE.red),
    { parent: root, shadow: true },
  );
  board.at(-n * w * 0.2, 0.42, d * 0.27);
  stage
    .part(sculpt().cone(0.24, 0.42, PALETTE.purple, 0, 0.21, 0, undefined, 6), { parent: root })
    .at(-n * w * 0.2, 0, d * 0.27)
    .fix();
  const pair = [-1, 1].map((side) => {
    const person = kid(board);
    person.root.at(side * 0.92, 0.04 - SEAT, 0).turn(0, (-side * Math.PI) / 2, 0);
    return person;
  });
  let tilt = 0;
  let bounce = 0;
  world.tappable(board, 0.35, 0.8, () => {
    bounce = 1.8;
    for (const p of pair) p.cheering = 1.5;
    world.play('boing', 'seesaw');
  });

  // Somebody building a castle.
  const digger = kid();
  digger.root.at(n * w * 0.24 - 0.2, 0, d * 0.24 - 0.15);
  world.tappable(digger.root, 0.5, 0.55, () => {
    digger.cheer();
    world.play('giggle', 'sandpit');
    digger.root.locate(spot, 0.2, 0.2, 0.3);
    bits.splash(spot.x, spot.y, spot.z, 9, 2.4, 0.9, 0xf3d38a);
  });

  return {
    update(dt, time) {
      if (rush > 0) rush -= dt;
      for (const s of sliders) moveSlider(s, dt);
      for (const s of swings) {
        s.high = ease(s.high, 0.45, 0.35, dt);
        s.phase = (s.phase + dt * 2.5) % (Math.PI * 2);
        s.pivot.rx = Math.sin(s.phase) * s.high;
        s.person.sit(dt, s.high > 0.85);
      }
      if (bounce > 0) bounce -= dt;
      tilt = (tilt + dt * (bounce > 0 ? 7 : 1.9)) % (Math.PI * 2);
      const raw = Math.sin(tilt);
      board.rz = Math.sign(raw) * smoothstep(Math.abs(raw) * 1.4) * 0.26;
      for (const p of pair) p.sit(dt);
      digger.walk(dt, 0, TO_CAMERA - root.ry + 0.3 * Math.sin(time * 0.6), 0.15);
      if (digger.cheering <= 0) digger.arms[1].rx = -0.9 + Math.sin(time * 5) * 0.45;
    },
  };
}
