import type { Season } from '../../../shared/climate.ts';
import { FARM, type FarmTown, type FieldPlan } from '../farmland.ts';
import { createNetwork } from '../network.ts';
import { HEIGHT } from '../plan.ts';
import { Traffic } from '../traffic.ts';
import type { TapTarget } from '../layoutTypes.ts';
import { Animal, grazing } from './animals.ts';
import {
  clamp,
  ease,
  easeAngle,
  Hop,
  newVector,
  PALETTE,
  smoothstep,
  TO_CAMERA,
  type Actor,
  type World,
} from './common.ts';
import {
  bale,
  bee,
  cargo,
  carrotLeaves,
  carrotTops,
  combine,
  COMBINE_WHEELS,
  corn,
  crow,
  driver,
  EARTH,
  HITCH,
  pipe,
  PIPE,
  potatoes,
  pumpkins,
  reel,
  REEL,
  sails,
  scarecrow,
  snowBlade,
  soil,
  stubble,
  sunflowers,
  tool,
  tractor,
  TRACTOR_WHEELS,
  tulips,
  vines,
  wheat,
  wheel,
  type Tool,
} from './farmShapes.ts';
import {
  playBale,
  playBees,
  playCombine,
  playCrow,
  playPlop,
  playPump,
  playTractor,
} from './farmSounds.ts';
import {
  FieldWay,
  growCell,
  jobAt,
  JOBS,
  newCell,
  progress,
  ROWS,
  SEGMENTS,
  type FieldPose,
  type Job,
  type SoilLook,
} from './fields.ts';
import { Person, randomLook } from './person.ts';
import type { Sculpt } from './sculpt.ts';
import { headlights, tailLights } from './shine.ts';
import type { Part } from './stage.ts';

type Update = (dt: number, time: number) => void;
const GROUND = HEIGHT.country + 0.01;
const TURN = Math.PI * 2;

const SOIL: Record<SoilLook, readonly [color: number, height: number]> = {
  bare: [0xc08a58, 0.45],
  ploughed: [0x85532f, 1.25],
  sown: [0xa56f42, 0.75],
  stubble: [0xdcb765, 0.4],
};
const TULIPS = [
  PALETTE.red,
  PALETTE.yellow,
  PALETTE.pink,
  PALETTE.white,
  PALETTE.purple,
  PALETTE.orange,
  PALETTE.red,
  PALETTE.yellow,
] as const;
/** From young to ripe, multiplied with white. */
const YOUNG = [0.42, 0.78, 0.3] as const;
const RIPE = [1, 0.7, 0.15] as const;

/** Something with wheels that is pulled: its back end follows wherever the hitch goes. */
class Pulled {
  private x = 0;
  private z = 0;
  private fresh = true;
  constructor(private readonly length: number) {}
  /** Returns its heading. */
  follow(x: number, z: number, heading: number): number {
    let dx = x - this.x;
    let dz = z - this.z;
    let d = Math.hypot(dx, dz);
    if (this.fresh || d > this.length * 2 || d < 0.05) {
      this.fresh = false;
      [dx, dz, d] = [Math.sin(heading), Math.cos(heading), 1];
    }
    this.x = x - (dx / d) * this.length;
    this.z = z - (dz / d) * this.length;
    return Math.atan2(dx, dz);
  }
}

interface Machine {
  root: Part;
  body: Part;
  hop: Hop;
  /** Turns the wheels. */
  roll(moved: number): void;
}
function addTractor(
  world: World,
  color: number,
  accent: number,
  parent: Part | null = null,
): Machine {
  const { stage } = world;
  const root = stage.part(null, { parent });
  const body = stage.part(tractor(color, accent), { parent: root, shadow: true });
  stage.part(driver(accent), { parent: body }).at(0, 0.82, -0.34);
  headlights(world, body, { front: 0.95, y: 0.62 });
  tailLights(world, body, -0.75, 0.9, 0.7);
  const wheels = TRACTOR_WHEELS.flatMap(([x, z, r]) =>
    [-x, x].map((side) => ({
      r,
      part: stage.part(wheel(r, 0.2, accent), { parent: body }).at(side, r, z),
    })),
  );
  return {
    root,
    body,
    hop: new Hop(1.9),
    roll(moved) {
      for (const { part, r } of wheels) part.rx = (part.rx + moved / r) % TURN;
    },
  };
}
function addCombine(world: World, color: number, accent: number) {
  const { stage } = world;
  const root = stage.part(null);
  const body = stage.part(combine(color, accent), { parent: root, shadow: true });
  headlights(world, body, { front: 1.3, width: 1, y: 1 });
  tailLights(world, body, -1.35, 0.9, 0.8);
  const wheels = COMBINE_WHEELS.flatMap(([x, z, r]) =>
    [-x, x].map((side) => ({
      r,
      part: stage.part(wheel(r, 0.24, accent), { parent: body }).at(side, r, z),
    })),
  );
  const spin = stage.part(reel(accent), { parent: body }).at(0, REEL.y, REEL.z);
  const spout = stage.part(pipe(accent), { parent: body, shadow: true }).at(PIPE.x, PIPE.y, PIPE.z);
  return {
    root,
    body,
    hop: new Hop(1.6),
    spin,
    spout,
    roll(moved: number) {
      for (const { part, r } of wheels) part.rx = (part.rx + moved / r) % TURN;
    },
  };
}

/** Eight rows of something that grows, with the machines that belong to it. */
function createField(world: World, plan: FieldPlan, index: number): Update {
  const { stage, bits, effects, mood, tappable } = world;
  const { crop, x: X, z: Z, width, depth } = plan;
  const spot = newVector();
  const pose: FieldPose = { x: 0, z: 0, hx: 0, hz: 0, stop: -1, waited: 0 };
  // The combine is emptied into a trailer that comes from the middle, between two fields.
  const first = crop === 'corn' || crop === 'tulips' ? -1 : 1;
  const plain = new FieldWay(width, depth, first, false);
  const waiting = new FieldWay(width, depth, first, true);
  const w = width / SEGMENTS;
  const d = depth / ROWS;

  // --- The rows.
  const shapes = (row: number, i: number): [Sculpt, Sculpt | null] => {
    const seed = row * 7 + i * 3;
    switch (crop) {
      case 'wheat':
        return [wheat(w, d, seed), null];
      case 'corn':
        // The sunflowers are lower, so they stand in front.
        return [(first * (row - 3.5) < 0 ? sunflowers : corn)(w, d, seed), null];
      case 'tulips':
        return [tulips(w, d, TULIPS[row]!, seed), null];
      case 'pumpkins':
        if (row < 3) return [vines(w, d, seed), pumpkins(w, d, seed)];
        if (row < 6) return [potatoes(w, d, seed), null];
        return [carrotLeaves(w, d), carrotTops(w, d)];
    }
  };
  const cells = Array.from({ length: ROWS * SEGMENTS }, (_, n) => {
    const row = Math.floor(n / SEGMENTS);
    const i = n % SEGMENTS;
    const x = X - width / 2 + (i + 0.5) * w;
    const z = Z + first * (depth / 2 - (row + 0.5) * d);
    const [plant, fruit] = shapes(row, i);
    const earth = stage.part(soil(w, d)).at(x, GROUND, z).fix();
    const put = (shape: Sculpt | null, shadow = false) => {
      if (!shape) return null;
      const part = stage
        .part(shape, { shadow })
        .at(x, GROUND + 0.03, z)
        .clear();
      part.visible = false;
      return part;
    };
    return {
      row,
      i,
      x,
      z,
      earth,
      plant: put(plant)!,
      fruit: put(fruit),
      stubble: crop === 'wheat' || crop === 'corn' ? put(stubble(w, d)) : null,
      // Two in every other row.
      bale: crop === 'wheat' && row % 2 && i % 3 === 1 ? put(bale(), true) : null,
      hop: new Hop(2),
      wave: -1,
      look: '' as SoilLook | '',
      /** What is drawn at this moment, on its way to what it should be. */
      now: newCell(),
      goal: newCell(),
      lying: 0,
    };
  });

  // --- The machines.
  const jobs = JOBS[crop];
  const colors = [
    [PALETTE.green, PALETTE.yellow],
    [PALETTE.red, PALETTE.white],
    [PALETTE.blue, PALETTE.orange],
    [PALETTE.purple, PALETTE.yellow],
  ][index] as [number, number];
  const pulls = addTractor(world, colors[0], colors[1]);
  const towed = stage.part(null);
  const back = new Pulled(1.3);
  const tools = new Map<Tool, { part: Part; load: Part | null }>();
  for (const { tool: kind } of jobs) {
    if (kind === 'combine' || tools.has(kind)) continue;
    const part = stage.part(tool(kind, colors[1] === PALETTE.white ? colors[0] : colors[1]), {
      parent: towed,
      shadow: true,
    });
    const load =
      kind === 'trailer' ? stage.part(cargo(), { parent: part }).at(0, 0.5, -0.98) : null;
    tools.set(kind, { part, load });
  }
  const cutting = jobs.find((j) => j.tool === 'combine');
  const cutter = cutting
    ? addCombine(world, colors[1] === PALETTE.white ? 0xf2545b : 0x3aa655, colors[1])
    : null;
  // It stands beside the field with a trailer, and backs up to the combine to be filled.
  const helper = cutting ? addTractor(world, PALETTE.blue, PALETTE.yellow) : null;
  const cart = helper
    ? stage
        .part(tool('trailer', PALETTE.red), { parent: helper.root, shadow: true })
        .at(0, 0, HITCH)
    : null;
  const grain = cart
    ? stage.part(cargo(), { parent: cart }).at(0, 0.5, -0.98).tint(cutting!.load!)
    : null;

  let current: Job | null = null;
  let ahead = 0;
  let rush = 0;
  let reached = 0;
  let size = 0;
  let dust = 0;
  let filled = 0;
  let began = false;
  let snow = -1;
  const speedUp = (machine: { root: Part; hop: Hop }, height: number) => {
    rush = 4;
    machine.hop.bounce();
    effects.sparkle(machine.root.locate(spot, 0, height, 0));
  };
  const targets: TapTarget[] = [
    tappable(pulls.root, 0.7, 0.95, () => {
      speedUp(pulls, 1.6);
      playTractor(`field${index}`, 1 + index * 0.06);
    }),
  ];
  if (cutter)
    targets.push(
      tappable(cutter.root, 0.9, 1.15, () => {
        speedUp(cutter, 1.9);
        playCombine(`field${index}`);
      }),
      tappable(helper!.root, 0.7, 1, () => {
        speedUp(helper!, 1.6);
        playTractor(`helper${index}`, 1.15);
      }),
    );

  // Four places on every field; what stands there jumps, and the rest follows like a wave.
  for (const [u, v] of [
    [-0.25, -0.25],
    [0.25, -0.25],
    [-0.25, 0.25],
    [0.25, 0.25],
  ] as const) {
    const x = X + u * width;
    const z = Z + v * depth;
    tappable(stage.part(null).at(x, GROUND, z).fix(), 0.3, 1.35, () => {
      for (const cell of cells) cell.wave = Math.hypot(cell.x - x, cell.z - z) * 0.09;
      playPlop(`field${index}`, 1 + index * 0.08);
      const snowy = mood.season === 'winter';
      const near = cells.find((c) => Math.abs(c.x - x) < w && Math.abs(c.z - z) < d)!;
      if (near.goal.bale) playBale(`field${index}`);
      if (snowy) bits.splash(x, 0.2, z, 8, 2, 1, 0xffffff);
      else if (near.goal.plant < 0.3) bits.splash(x, 0.2, z, 6, 1.6, 0.8, EARTH);
      else bits.note(x, 1.3, z);
    });
  }

  /** Where the machine is when its tool, ahead of it or behind it, is at a cell. */
  const passes = (j: Job, row: number, i: number) => {
    const way = j.tool === 'combine' ? waiting : plain;
    const reach = j.tool === 'combine' ? -1.5 : 1.7;
    return (way.cells[row]![i]! + reach) / way.length;
  };
  let row = 0;
  let segment = 0;
  let season: Season = mood.season;
  const done = (j: Job) =>
    progress(j, mood.age, j === current ? ahead : j.to <= mood.age ? 1 : 0) >=
    Math.min(1, passes(j, row, segment));

  return (dt) => {
    // --- What the machines do.
    const changed = season !== mood.season;
    season = mood.season;
    const next = jobAt(crop, season, mood.age);
    if (next !== current || changed) {
      const same = next && current && next.tool === current.tool;
      if (began && !same) {
        const old = current?.tool === 'combine' ? cutter!.root : pulls.root;
        if (old.visible) bits.puff(old.x, 0.7, old.z, 0.9, 0xffffff);
      }
      current = next;
      ahead = rush = filled = 0;
    }
    if (rush > 0) {
      rush -= dt;
      if (current && mood.age >= current.from) ahead += dt * 0.028;
    }
    const at = current ? progress(current, mood.age, ahead) : 0;
    const cuts = current?.tool === 'combine';
    const active = cuts ? cutter! : pulls;
    const way = cuts ? waiting : plain;
    way.pose(at * way.length, pose);
    const { root, hop, body } = active;
    size = began ? ease(size, season === 'winter' ? 0 : 1, 4, dt) : season === 'winter' ? 0 : 1;
    if (cutter) cutter.root.visible = cuts && size > 0.02;
    pulls.root.visible = !cuts && size > 0.02;
    const x = X + pose.x;
    const z = Z + pose.z;
    const moved = clamp(at * way.length - reached, 0, 1);
    reached = at * way.length;
    const working = at > 0 && at < 1;
    const heading = Math.atan2(pose.hx, pose.hz);
    root.at(x, GROUND, z);
    root.ry =
      began && moved > 0 ? easeAngle(root.ry, heading, moved * 5, 1) : began ? root.ry : heading;
    root.scale(size);
    active.roll(moved);
    hop.update(dt);
    hop.apply(body);
    if (working) body.y += Math.abs(Math.sin(reached * 9)) * 0.012;

    towed.visible = pulls.root.visible;
    if (towed.visible) {
      const hx = x + Math.sin(root.ry) * HITCH * size;
      const hz = z + Math.cos(root.ry) * HITCH * size;
      towed.at(hx, GROUND, hz).scale(size);
      towed.ry = back.follow(hx, hz, root.ry);
      for (const [kind, { part, load }] of tools) {
        part.visible = current ? current.tool === kind : kind === tools.keys().next().value;
        if (!load || !part.visible) continue;
        load.visible = at > 0.05;
        load.sy = 0.15 + at * 0.95;
        load.sx = load.sz = 0.75 + at * 0.25;
        if (current?.load) load.tint(current.load);
      }
    }
    if (cutter && helper && cart && grain) {
      const here = cuts && size > 0.02;
      helper.root.visible = here;
      if (here) {
        const stopping = pose.stop >= 0;
        const near = stopping ? smoothstep(Math.min(pose.waited, 1 - pose.waited) * 5) : 0;
        // Goes on to the next stop as soon as the combine is on its way there.
        const stops = ROWS / 2;
        const upTo = stopping
          ? pose.stop
          : clamp(
              Math.floor(
                (waiting.cells.findLastIndex((c) => Math.min(...c) - width / SEGMENTS <= reached) +
                  1) /
                  2,
              ),
              0,
              stops - 1,
            );
        const goal = Z + waiting.stopAt(upTo) + first * (1.95 + 2.3 * (1 - near));
        const before = helper.root.z;
        const to = began ? ease(before, goal, 2.5, dt) : goal;
        // It looks away from the combine, so its trailer comes first.
        helper.root.at(X + 5.15, GROUND, to);
        helper.root.ry = first > 0 ? 0 : Math.PI;
        helper.roll((to - before) * first);
        helper.hop.update(dt);
        helper.hop.apply(helper.body);
        if (stopping)
          filled = Math.max(filled, (pose.stop + clamp(pose.waited * 1.4 - 0.2, 0, 1)) / stops);
        else filled = Math.max(filled, upTo / stops);
        grain.visible = filled > 0.02;
        grain.sy = 0.15 + filled * 0.95;
        grain.sx = grain.sz = 0.75 + filled * 0.25;
        cutter.spout.ry = ease(cutter.spout.ry, near > 0.5 ? (first * Math.PI) / 2 : 0, 4, dt);
        if (near > 0.8 && (dust -= dt * 9) < 0) {
          dust = 1;
          cutter.spout.locate(spot, 0, -0.1, -PIPE.length - 0.1);
          bits.splash(spot.x, spot.y, spot.z, 2, 0.2, 0.2, cutting!.load!);
        }
      }
      if (working && pose.stop < 0) cutter.spin.rx += dt * 3 + moved * 2;
    }
    if (working && pose.stop < 0) {
      dust -= dt * (rush > 0 ? 9 : 2.2);
      if (dust < 0) {
        dust = 1;
        if (cuts) {
          body.locate(spot, 0, 0.6, -1.5);
          bits.splash(spot.x, spot.y, spot.z, 2, 0.8, 0.6, 0xf2cd5c);
        } else if (current!.tool === 'sprayer') {
          towed.locate(spot, 0, 0.35, -1.2);
          bits.splash(spot.x, spot.y, spot.z, 3, 0.5, 1, 0xa9e4ff);
        } else {
          towed.locate(spot, 0, 0.15, -1);
          bits.puff(spot.x, spot.y, spot.z, 0.28, 0xe3c39b);
        }
      }
    }
    targets.forEach((target, i) => {
      target.off = size < 0.5 || (i === 0 ? cuts : !cuts);
    });

    // --- What grows. Nothing is touched that stays as it is.
    const white = smoothstep(mood.share.winter);
    const snows = white !== snow;
    snow = white;
    for (const cell of cells) {
      ({ row, i: segment } = cell);
      const { goal, now, earth, plant, fruit, stubble: straw, bale: roll, hop: jump } = cell;
      growCell(goal, crop, season, mood.age, done);
      const rate = began ? dt : 1e3;
      let stirs = false;
      const follow = (key: 'plant' | 'ripe' | 'fruit' | 'stubble') => {
        if (Math.abs(goal[key] - now[key]) < 0.004) return;
        now[key] = ease(now[key], goal[key], goal[key] < now[key] ? 5 : 2.5, rate);
        stirs = true;
      };
      follow('plant');
      follow('ripe');
      follow('fruit');
      follow('stubble');
      if (cell.look !== goal.soil || snows) {
        cell.look = goal.soil;
        const [color, height] = SOIL[goal.soil];
        earth.tint(color);
        earth.red += (0.93 - earth.red) * white;
        earth.green += (0.95 - earth.green) * white;
        earth.blue += (0.98 - earth.blue) * white;
        earth.sy = height;
        earth.settled = false;
      }
      if (cell.wave >= 0) {
        cell.wave -= dt;
        if (cell.wave < 0) jump.bounce();
      }
      if (!jump.resting || cell.wave >= 0 || Math.abs(jump.stretch - 1) > 0.002) {
        jump.update(dt);
        stirs = true;
      }
      if (roll) {
        const lying = goal.bale ? 1 : 0;
        if (Math.abs(cell.lying - lying) > 0.004) {
          cell.lying = ease(cell.lying, lying, 5, rate);
          stirs = true;
        }
      }
      if (!stirs) continue;
      const s = jump.stretch;
      const show = (part: Part | null, share: number, flat = 0.55) => {
        if (!part) return;
        part.visible = share > 0.02;
        part.settled = false;
        part.y = GROUND + 0.03 + jump.y * 0.5;
        part.sy = share * s;
        part.sx = part.sz = flat + (1 - flat) * share;
      };
      show(plant, now.plant, crop === 'pumpkins' ? 0.55 : 0.9);
      show(fruit, now.fruit, 0);
      show(straw, now.stubble);
      show(roll, cell.lying, 0);
      if (crop === 'wheat' || crop === 'corn') {
        const t = now.ripe;
        if (crop === 'wheat') {
          plant.red = YOUNG[0] + (RIPE[0] - YOUNG[0]) * t;
          plant.green = YOUNG[1] + (RIPE[1] - YOUNG[1]) * t;
          plant.blue = YOUNG[2] + (RIPE[2] - YOUNG[2]) * t;
        } else {
          plant.red = 1 + t * 0.5;
          plant.green = 1 - t * 0.08;
          plant.blue = 1 - t * 0.3;
        }
      }
    }
    began = true;
  };
}

/** Everybody with four legs or two wings. The cows are inside in winter. */
function createHerd(world: World, { meadow, barn, coop, house }: FarmTown): Update {
  const { stage, mood } = world;
  const out: TapTarget[] = [];
  const outside: World = {
    ...world,
    tappable(...args) {
      const target = world.tappable(...args);
      out.push(target);
      return target;
    },
  };
  const herd = stage.part(null).at(meadow.x, GROUND, meadow.z);
  const place = (u: number, v: number, rx = 0.8, rz = 1) => ({
    x: u * (meadow.width / 2 - 0.9),
    z: v * (meadow.depth / 2 - 1.2),
    rx,
    rz,
  });
  const grazers = (
    [
      [-0.6, -0.75],
      [0.5, -0.45],
      [-0.4, -0.1],
      [0.6, 0.2],
      [-0.5, 0.5],
      [0.4, 0.8],
    ] as const
  ).map(([u, v], i) =>
    grazing(outside, 'cow', herd, 1.15 + (i % 3) * 0.08, place(u, v), `farm cow ${i}`),
  );
  const always: ((dt: number) => void)[] = [];
  const spring = world.during?.('spring');
  if (spring) {
    const field = spring.stage.part(null).at(meadow.x, GROUND, meadow.z).fix();
    for (const [i, [u, v]] of (
      [
        [0.1, -0.8],
        [0.05, 0.05],
        [-0.1, 0.8],
      ] as const
    ).entries())
      always.push(grazing(spring, 'cow', field, 0.68, place(u, v), `calf ${i}`));
  }
  const winter = world.during?.('winter');
  if (winter) {
    // In the open front, so that they can be seen below the roof.
    for (const [i, x] of [-2.1, -0.95, 0.95, 2.1].entries()) {
      const cow = new Animal(winter, 'cow', null, 1.12, `farm cow ${i}`);
      cow.root.at(barn.x + x, 0, barn.z + 1.35 + (i % 2) * 0.12);
      winter.tappable(cow.root, cow.design.height, 0.6, () => cow.tap());
      let clock = i * 3;
      always.push((dt) => {
        clock += dt;
        cow.root.ry = 0.25 + Math.sin(clock * 0.4) * 0.2;
        cow.update(dt, 0, GROUND + 0.09);
      });
    }
  }
  const yard = stage
    .part(null)
    .at(0, GROUND + 0.02, 0)
    .fix();
  for (let i = 0; i < 5; i++)
    always.push(
      grazing(
        world,
        'chicken',
        yard,
        1.15,
        { x: coop.x + (i - 2) * 0.28, z: coop.z + 0.95 + (i % 2) * 0.3, rx: 0.5, rz: 0.3 },
        `farm hen ${i}`,
      ),
    );
  always.push(
    grazing(
      world,
      'dog',
      yard,
      1.1,
      { x: house.x + 2, z: house.z + 2.3, rx: 0.7, rz: 0.4 },
      'farm dog',
    ),
    grazing(
      world,
      'pig',
      yard,
      1.2,
      { x: barn.x + 0.4, z: barn.z + 3.6, rx: 1.6, rz: 0.6 },
      'farm pig',
    ),
  );
  return (dt) => {
    const home = mood.share.winter > 0.5;
    herd.visible = !home;
    for (const target of out) target.off = home;
    if (!home) for (const move of grazers) move(dt);
    for (const move of always) move(dt);
  };
}

/** The farmer's family at work. */
function createFarmers(world: World, { coop, stall, fields, house }: FarmTown): Update {
  const { random, bits, tappable } = world;
  const hire = (x: number, z: number, top: number, hat: 'sun' | 'none', kid = false) => {
    const person = new Person(world, {
      ...randomLook(random, kid),
      ...(hat === 'sun' ? { hat } : {}),
      top,
      bottom: 0x3d5a98,
      dress: false,
    });
    person.root.at(x, GROUND, z);
    person.ground = GROUND;
    tappable(person.root, 0.55, 0.42, () => {
      person.cheer();
      world.play('hello', `farmer ${x}`);
    });
    return person;
  };
  const feeds = hire(coop.x - 1.1, coop.z + 1.1, PALETTE.yellow, 'sun');
  const sells = hire(stall.x, stall.z - 0.05, PALETTE.green, 'sun');
  const looks = hire(fields[0].x - 0.6, fields[0].z + 4.4, PALETTE.red, 'sun');
  const child = hire(house.x + 1.6, house.z + 2.1, PALETTE.orange, 'none', true);
  const buyer = hire(stall.x + 0.3, stall.z + 1.4, PALETTE.pink, 'none');
  let next = 2;
  return (dt, time) => {
    feeds.walk(dt, 0, 1.4 + Math.sin(time * 0.5) * 0.3);
    if (feeds.cheering <= 0) feeds.arms[1].turn(-0.7 + Math.sin(time * 4) * 0.35, 0, 0);
    if ((next -= dt) < 0) {
      next = 1.6;
      const { x, z } = feeds.root;
      if (feeds.cheering <= 0) bits.splash(x + 0.5, 0.5, z + 0.15, 3, 0.9, 0.5, 0xffd97a);
    }
    sells.walk(dt, 0, TO_CAMERA * 0.5);
    looks.walk(dt, 0, Math.PI + Math.sin(time * 0.25) * 1.4);
    child.walk(dt, 0, TO_CAMERA + Math.sin(time * 0.9) * 0.7);
    if (child.cheering <= 0 && time % 6 < 2)
      child.arms[0].turn(-2.6, 0, 0.3 + Math.sin(time * 9) * 0.3);
    buyer.walk(dt, 0, Math.PI + Math.sin(time * 0.4) * 0.3);
  };
}

/** The scarecrow with its crow, the wheel of the wind pump, and the bees. */
function createSmallThings(world: World, { pump, hives, stall, silos, gate }: FarmTown): Update {
  const { stage, bits, mood, tappable } = world;
  const spot = newVector();

  const doll = stage
    .part(scarecrow(), { shadow: true })
    .at(35.2, GROUND, 45.3)
    .turn(0, TO_CAMERA, 0)
    .scale(1.25);
  const sway = new Hop(2.6);
  const bird = stage.part(crow()).at(0, 0, 0);
  let flight = 0;
  tappable(doll, 0.9, 0.6, () => {
    sway.bounce();
    flight = Math.max(flight, 3);
    playCrow('crow');
  });

  const rotor = stage
    .part(sails(), { shadow: true })
    .at(pump.x + 0.2, 3.5, pump.z + 0.2)
    .turn(0, TO_CAMERA, 0);
  let speed = 1;
  tappable(rotor, 0, 0.8, () => {
    speed = 9;
    playPump('pump');
    bits.splash(pump.x, 0.45, pump.z + 0.95, 8, 1.8, 1.1, 0x8fdcff);
  });

  const summer = world.during?.('summer');
  if (summer)
    for (const [i, z] of [30.4, 31.6].entries())
      summer.stage
        .part(sunflowers(1.1, 0.8, i + 1), { shadow: true })
        .at(gate.x - 2.75, GROUND, z)
        .turn(0, Math.PI / 2, 0)
        .clear();

  const bees = Array.from({ length: 6 }, () => stage.part(bee()));
  let angry = 0;
  const swarm = stage.part(null).at(hives.x, GROUND, hives.z).fix();
  tappable(swarm, 0.5, 1.3, () => {
    angry = 3;
    playBees('bees');
  });
  const counter = stage
    .part(null)
    .at(stall.x, GROUND, stall.z + 0.4)
    .fix();
  tappable(counter, 0.9, 0.9, () => {
    world.play('hello', 'stall');
    bits.heart(stall.x, 1.9, stall.z + 0.5, 3);
  });
  const tower = stage
    .part(null)
    .at(silos.x + 0.7, GROUND, silos.z)
    .fix();
  tappable(tower, 1.8, 1, () => {
    playPlop('silo', 0.7);
    bits.splash(silos.x + 0.7, 3.4, silos.z + 0.5, 12, 2.4, 1.2, 0xf6c64a);
  });

  return (dt, time) => {
    sway.update(dt);
    sway.apply(doll, GROUND, 1.25);
    doll.rz = Math.sin(time * (1 + mood.weather.wind * 3)) * 0.04;
    // The crow sits on an arm; it makes a round when the scarecrow moves.
    flight = Math.max(0, flight - dt);
    const t = 1 - flight / 3;
    const high = flight > 0 ? Math.sin(Math.PI * t) : 0;
    const a = t * TURN * 2;
    doll.locate(spot, 0.5, 0.96, 0);
    bird.at(
      spot.x + Math.cos(a) * high * 1.6,
      spot.y + high * 1.7 + (flight ? Math.sin(time * 22) * 0.06 : 0),
      spot.z + Math.sin(a) * high * 1.6,
    );
    bird.ry = flight > 0 ? -a : TO_CAMERA + Math.sin(time * 0.7) * 0.8;
    bird.sx = 1 + (flight > 0 ? Math.abs(Math.sin(time * 22)) * 0.9 : 0);

    speed = ease(speed, 0.8 + mood.weather.wind * 2.5, 0.8, dt);
    rotor.rz = (rotor.rz - dt * speed) % TURN;

    angry = Math.max(0, angry - dt);
    const out = mood.share.winter < 0.5 && !mood.night;
    bees.forEach((part, i) => {
      part.visible = out || angry > 0;
      const wide = 0.7 + (angry > 0 ? 0.8 : 0);
      const b = time * (1.3 + (angry > 0 ? 3 : 0)) + i * 1.05;
      part.at(
        hives.x + Math.cos(b + i) * wide * (1 + (i % 3) * 0.3),
        0.95 + Math.sin(b * 1.7 + i * 2) * 0.35,
        hives.z + 0.3 + Math.sin(b) * wide * 0.7,
      );
      part.ry = -b - i;
    });
  };
}

/** In the shed: two tractors and a tool, all of which can be tapped. */
function createShed(world: World, { shed }: FarmTown): Update {
  const { stage, bits, tappable } = world;
  const spot = newVector();
  const bay = (i: number) => shed.x + ((i + 0.5) / 3 - 0.5) * shed.width;
  const parked = [
    addTractor(world, PALETTE.orange, PALETTE.blue),
    addTractor(world, PALETTE.pink, PALETTE.white),
  ].map((machine, i) => {
    machine.root.at(bay(i * 2), GROUND + 0.05, shed.z + 0.75);
    let left = 0;
    tappable(machine.root, 0.8, 1, () => {
      left = 1.6;
      machine.hop.bounce();
      playTractor(`shed${i}`, 1.1 + i * 0.12);
      machine.body.locate(spot, 0.17, 1.6, 0.62);
      for (let k = 0; k < 3; k++) bits.puff(spot.x, spot.y + k * 0.16, spot.z, 0.26, 0xf4f6fb);
    });
    return (dt: number) => {
      left = Math.max(0, left - dt);
      // Out a little to have a look, and in again.
      const go = Math.sin((left / 1.6) * Math.PI) * 0.35;
      machine.roll(go - (machine.root.z - shed.z - 0.75));
      machine.root.z = shed.z + 0.75 + go;
      machine.hop.update(dt);
      machine.hop.apply(machine.body);
    };
  });
  const spare = stage
    .part(tool('sprayer', PALETTE.orange), { shadow: true })
    .at(bay(1), GROUND + 0.05, shed.z + 1.5);
  const hop = new Hop(2);
  tappable(spare, 0.7, 0.9, () => {
    hop.bounce();
    spare.locate(spot, 0, 0.8, -0.6);
    bits.splash(spot.x, spot.y, spot.z + 0.5, 8, 1.8, 1.2, 0xa9e4ff);
    playPump('spare');
  });
  return (dt) => {
    for (const move of parked) move(dt);
    hop.update(dt);
    hop.apply(spare, GROUND + 0.05);
  };
}

/** Two tractors that drive around on the farm's streets; one clears the snow in winter. */
function createRounds(world: World): Update {
  const { stage, bits, crossings, mood, random, tappable } = world;
  const shared = crossings instanceof Traffic;
  const traffic = shared ? crossings : new Traffic(createNetwork(), Math.floor(random() * 2 ** 32));
  const spot = newVector();
  const LENGTH = 3.5;
  const updates = [PALETTE.green, PALETTE.red].map((color, i): Update => {
    const id = `farm ${i}`;
    traffic.add(id, LENGTH, { home: 'farm' });
    const machine = addTractor(world, color, i ? PALETTE.white : PALETTE.yellow);
    const { root, body, hop } = machine;
    const trailer = stage.part(tool('trailer', i ? PALETTE.blue : PALETTE.orange), {
      shadow: true,
    });
    const load = stage.part(null, { parent: trailer });
    if (i === 0)
      for (const z of [-0.65, -1.32])
        stage.part(bale(), { parent: load, shadow: true }).at(0, 0.48, z).scale(0.9);
    else stage.part(cargo(), { parent: load }).at(0, 0.5, -0.98).tint(0xff8a2b);
    const plough = i === 1 ? stage.part(snowBlade(), { parent: body, shadow: true }) : null;
    const back = new Pulled(1.2);
    const jump = new Hop(2.4);
    let travelled = 0;
    let snow = 0;
    tappable(root, 0.6, 1, () => {
      traffic.boost(id);
      hop.bounce();
      jump.bounce();
      playTractor(id, 1 + i * 0.1);
      trailer.locate(spot, 0, 1.2, -1);
      bits.splash(spot.x, spot.y, spot.z, 8, 2, 1, i ? 0xff8a2b : 0xf2cd5c);
    });
    return (dt) => {
      const at = traffic.pose(id);
      const car = traffic.get(id);
      root.visible = trailer.visible = !!at;
      if (!at || !car) return;
      const moved = car.travelled - travelled;
      travelled = car.travelled;
      const heading = Math.atan2(at.hx, at.hz);
      const front = LENGTH / 2 - 0.98;
      root.at(at.x + at.hx * front, 0, at.z + at.hz * front).turn(0, heading, 0);
      const hx = root.x + at.hx * HITCH;
      const hz = root.z + at.hz * HITCH;
      trailer.at(hx, 0, hz);
      trailer.ry = back.follow(hx, hz, heading);
      machine.roll(moved);
      hop.update(dt);
      hop.apply(body);
      jump.update(dt);
      jump.apply(load);
      if (!plough) return;
      plough.visible = mood.share.winter > 0.5;
      snow -= moved * 2.5;
      if (!plough.visible || snow > 0) return;
      snow = 1;
      body.locate(spot, 0.6, 0.3, 1.3);
      bits.splash(spot.x, spot.y, spot.z, 4, 1.6, 0.9, 0xffffff);
    };
  });
  return (dt, time) => {
    if (!shared) traffic.step(dt);
    for (const update of updates) update(dt, time);
  };
}

/** The farm in the south: fields that change in the course of the year, and all who work there. */
export function createFarmland(world: World, town: FarmTown = FARM): Actor {
  const updates = [
    ...town.fields.map((field, i) => createField(world, field, i)),
    createHerd(world, town),
    createFarmers(world, town),
    createSmallThings(world, town),
    createShed(world, town),
    createRounds(world),
  ];
  return {
    update(dt, time) {
      for (const update of updates) update(dt, time);
    },
  };
}
