import * as THREE from 'three';
import { clamp, ease, newVector, openPlot, PALETTE, TO_CAMERA } from './common.ts';
import type { Actor, World } from './common.ts';
import { Person, randomLook } from './person.ts';
import { headlights, lantern } from './shine.ts';
import { sculpt } from './sculpt.ts';

const DIRT = 0xc79a6b;
const TOWER = 4.3;

/** A tower crane putting blocks on a building, and a digger that never finishes its hole. */
export function createConstruction(world: World): Actor {
  const { stage, bits, random } = world;
  const { root, width: w, depth: d, near: n } = openPlot(world, world.layout.sites.construction);
  const spot = newVector();

  const craneX = -n * (w / 2 - 0.8);
  const craneZ = -d / 2 + 0.9;
  const buildX = n * w * 0.08;
  const buildZ = -d * 0.24;
  const pileX = n * (w / 2 - 1.05);
  const pileZ = d * 0.16;
  const digX = n * w * 0.06;
  const digZ = d * 0.24;

  const ground = sculpt()
    .add(sculptRect(w - 0.3, d - 0.3), 0xdcb587, 0, 0.012, 0)
    .disc(1.2, DIRT, pileX - n * 0.2, 0.02, pileZ, [1.1, 1, 1])
    .cone(0.95, 0.85, DIRT, pileX, 0.4, pileZ, undefined, 9)
    .cone(0.6, 0.5, 0xb88655, pileX - n * 0.55, 0.24, pileZ + 0.55, undefined, 8);
  // Traffic cones along the front.
  for (let i = 0; i < 4; i++) {
    const x = -n * (w / 2 - 0.5 - i * 0.75);
    ground
      .cone(0.14, 0.38, PALETTE.orange, x, 0.2, d / 2 - 0.45, undefined, 7)
      .tube(0.075, 0.095, 0.08, PALETTE.white, x, 0.22, d / 2 - 0.45, undefined, 7)
      .box(0.3, 0.03, 0.3, PALETTE.orange, x, 0.03, d / 2 - 0.45);
  }
  // Building blocks waiting for the crane.
  for (const [x, y, z, c] of [
    [0, 0.2, 0, PALETTE.blue],
    [0.5, 0.2, 0.05, PALETTE.yellow],
    [0.24, 0.6, 0.02, PALETTE.green],
  ] as const)
    ground.box(0.42, 0.4, 0.42, c, craneX + n * (0.1 + x), y, craneZ + 1.75 + z);
  stage.part(ground, { parent: root, shadow: true }).fix();

  // The unfinished building: floors on columns, some walls already in.
  const house = sculpt();
  for (let floor = 0; floor < 3; floor++) {
    const y = floor * 0.85;
    house.box(2.3, 0.1, 1.5, 0xe9e2d6, 0, y + 0.05, 0);
    if (floor === 2) break;
    for (const x of [-1.05, 0, 1.05])
      for (const z of [-0.65, 0.65]) house.box(0.12, 0.8, 0.12, 0xcfc7ba, x, y + 0.45, z);
  }
  for (const [x, y, z, sx, sz, c] of [
    [-0.52, 0.4, 0.66, 0.95, 0.1, PALETTE.red],
    [0.52, 0.3, 0.66, 0.95, 0.1, PALETTE.orange],
    [n * 1.06, 0.4, 0, 0.1, 1.2, PALETTE.yellow],
    [-0.52, 1.18, 0.66, 0.95, 0.1, PALETTE.teal],
  ] as const)
    house.box(sx, c === PALETTE.orange ? 0.45 : 0.78, sz, c, x, y + 0.08, z);
  stage.part(house, { parent: root, shadow: true }).at(buildX, 0, buildZ).fix();

  // The crane.
  const mast = sculpt().box(1, 0.18, 1, 0xa9adb8, 0, 0.09, 0);
  for (const x of [-0.17, 0.17])
    for (const z of [-0.17, 0.17]) mast.box(0.07, TOWER, 0.07, PALETTE.yellow, x, TOWER / 2, z);
  for (let i = 0; i < 9; i++) {
    const y = 0.35 + i * 0.45;
    const lean = i % 2 ? 0.9 : -0.9;
    for (const s of [-0.17, 0.17]) {
      mast.box(0.42, 0.045, 0.045, PALETTE.yellow, 0, y, s, [0, 0, lean]);
      mast.box(0.045, 0.045, 0.42, PALETTE.yellow, s, y, 0, [lean, 0, 0]);
    }
  }
  const tower = stage.part(mast, { parent: root, shadow: true }).at(craneX, 0, craneZ).fix();
  const REACH = Math.min(3.9, Math.hypot(buildX - craneX, buildZ - craneZ) + 0.9);
  const jibShape = sculpt()
    .box(0.5, 0.5, 0.5, PALETTE.white, 0.3, 0.05, 0.12)
    .box(0.3, 0.28, 0.06, 0x8ed8ff, 0.3, 0.1, 0.38)
    .box(0.2, 0.1, REACH + 1.5, PALETTE.yellow, 0, 0.42, REACH / 2 - 0.75)
    .box(0.07, 0.07, REACH, PALETTE.yellow, 0, 0.72, REACH / 2)
    .bar([0, 0.4, 0], [0, 1.15, 0], 0.06, PALETTE.yellow, 5)
    .bar([0, 1.12, 0], [0, 0.72, REACH - 0.2], 0.018, 0x5b6170, 3)
    .bar([0, 1.12, 0], [0, 0.47, -1.35], 0.018, 0x5b6170, 3)
    .box(0.5, 0.5, 0.42, 0x8f95a3, 0, 0.22, -1.25)
    .ball(0.07, PALETTE.red, 0, 1.18, 0, undefined, 6);
  for (let i = 0; i < 7; i++)
    jibShape.bar(
      [0, 0.44, ((i + 0.05) * REACH) / 7],
      [0, 0.72, ((i + 0.55) * REACH) / 7],
      0.022,
      PALETTE.yellow,
      3,
    );
  const jib = stage.part(jibShape, { parent: root, shadow: true }).at(craneX, TOWER, craneZ);
  lantern(world, jib, 0.55, 0xff4a3a).at(0, 1.2, 0);
  lantern(world, jib, 0.4, 0xff4a3a).at(0, 0.8, REACH);
  const trolley = stage.part(sculpt().box(0.26, 0.12, 0.26, PALETTE.red), { parent: jib });
  const cable = stage.part(sculpt().box(0.03, 1, 0.03, 0x4c5160, 0, -0.5, 0), { parent: trolley });
  const load = stage.part(
    sculpt()
      .box(0.5, 0.42, 0.5, PALETTE.purple, 0, -0.5, 0)
      .tube(0.1, 0.1, 0.06, 0xb98af0, -0.12, -0.27, -0.12, undefined, 7)
      .tube(0.1, 0.1, 0.06, 0xb98af0, 0.12, -0.27, -0.12, undefined, 7)
      .tube(0.1, 0.1, 0.06, 0xb98af0, -0.12, -0.27, 0.12, undefined, 7)
      .tube(0.1, 0.1, 0.06, 0xb98af0, 0.12, -0.27, 0.12, undefined, 7)
      .bar([-0.24, -0.28, 0], [0, 0, 0], 0.014, 0x4c5160, 3)
      .bar([0.24, -0.28, 0], [0, 0, 0], 0.014, 0x4c5160, 3)
      .ball(0.06, PALETTE.yellow, 0, 0, 0, undefined, 6),
    { parent: trolley, shadow: true },
  );
  // From above the waiting blocks to above the building and back.
  const toBlocks = Math.atan2(n * 0.35, 1.75);
  const toBuilding = Math.atan2(buildX - craneX, buildZ - craneZ);
  const far = Math.hypot(buildX - craneX, buildZ - craneZ);
  let round = random();
  let craneRush = 0;
  let sway = 0;
  let swaySpeed = 0;
  const tapCrane = () => {
    craneRush = 2.6;
    swaySpeed += 2.6;
    world.play('crane', 'crane');
    load.locate(spot);
    bits.puff(spot.x, spot.y - 0.5, spot.z, 0.3, 0xffe9a8);
  };
  world.tappable(tower, TOWER * 0.55, 0.9, tapCrane);
  world.tappable(load, -0.3, 0.55, tapCrane);

  // The digger looks along +z of its own.
  const TURNED = Math.atan2(pileX - digX, pileZ - digZ);
  const tracks = sculpt();
  for (const x of [-0.36, 0.36]) {
    tracks.box(0.24, 0.24, 1.05, 0x474a57, x, 0.16, 0);
    for (const z of [-0.5, 0.5])
      tracks.tube(0.14, 0.14, 0.24, 0x474a57, x, 0.16, z, [0, 0, Math.PI / 2], 8);
    for (const z of [-0.32, 0, 0.32])
      tracks.tube(0.075, 0.075, 0.27, 0x9aa0ad, x, 0.15, z, [0, 0, Math.PI / 2], 7);
  }
  stage
    .part(tracks, { parent: root, shadow: true })
    .at(digX, 0, digZ)
    .turn(0, TURNED * 0.75, 0)
    .fix();
  const cab = stage.part(
    sculpt()
      .box(0.92, 0.34, 1.05, PALETTE.yellow, 0, 0.47, -0.1)
      .box(0.9, 0.3, 0.32, 0xf5b81f, 0, 0.75, -0.47)
      .box(0.44, 0.56, 0.52, PALETTE.yellow, -0.22, 0.9, 0.06)
      .box(0.36, 0.38, 0.54, 0x8ed8ff, -0.22, 0.95, 0.07)
      .box(0.46, 0.38, 0.4, 0x8ed8ff, -0.22, 0.95, 0.06)
      .box(0.5, 0.07, 0.6, PALETTE.white, -0.22, 1.2, 0.06)
      .tube(0.045, 0.045, 0.3, 0x474a57, 0.3, 1.0, -0.45, undefined, 6)
      .eyes(0.13, 0.95, 0.35, 0.15),
    { parent: root, shadow: true },
  );
  cab.at(digX, 0, digZ);
  headlights(world, cab, { front: 0.45, width: 0.7, y: 0.75, reach: 1.8 });
  const boom = stage
    .part(
      sculpt()
        .box(0.17, 0.2, 1.05, PALETTE.yellow, 0, 0, 0.5)
        .ball(0.12, 0x474a57, 0, 0, 1.0, undefined, 6),
      { parent: cab, shadow: true },
    )
    .at(0.2, 0.62, 0.38);
  const arm = stage
    .part(sculpt().box(0.14, 0.16, 0.8, 0xf5b81f, 0, 0, 0.38), { parent: boom, shadow: true })
    .at(0, 0, 1.0);
  const bucket = stage
    .part(
      sculpt()
        .box(0.4, 0.3, 0.09, 0x5b6170, 0, -0.1, 0.13)
        .box(0.4, 0.08, 0.3, 0x5b6170, 0, -0.24, 0)
        .box(0.05, 0.28, 0.28, 0x5b6170, -0.19, -0.12, 0)
        .box(0.05, 0.28, 0.28, 0x5b6170, 0.19, -0.12, 0)
        .ball(0.16, DIRT, 0, -0.12, 0, [1, 0.8, 0.8], 6),
      { parent: arm },
    )
    .at(0, 0, 0.78);
  let dig = 0;
  let digRush = 0;
  const throwDirt = (count: number) => {
    bucket.locate(spot, 0, -0.1, 0);
    bits.splash(spot.x, spot.y, spot.z, count, 2.2, 1.1, 0xb88655);
  };
  world.tappable(cab, 0.7, 0.95, () => {
    digRush = 2.2;
    throwDirt(8);
    world.play('dig', 'digger');
  });

  const builders = [
    [n * w * 0.36, d * 0.41],
    [-n * w * 0.2, d * 0.2],
  ].map(([x, z], i) => {
    const person = new Person(
      world,
      {
        ...randomLook(random, false),
        hat: 'helmet',
        hatColor: i ? PALETTE.white : PALETTE.yellow,
        top: PALETTE.orange,
        dress: false,
      },
      root,
    );
    person.root.at(x!, 0, z!);
    world.tappable(person.root, 0.55, 0.35, () => {
      person.cheer();
      world.play('hello', `builder${i}`);
    });
    return person;
  });

  return {
    update(dt, time) {
      if (craneRush > 0) craneRush -= dt;
      round = (round + (dt / 16) * (craneRush > 0 ? 3.5 : 1)) % 1;
      // Quarter turns with a rest at both ends, where the load goes down and up.
      const swing = clamp((0.5 - 0.5 * Math.cos(round * Math.PI * 2)) * 1.7 - 0.35, 0, 1);
      const eased = swing * swing * (3 - 2 * swing);
      jib.ry = toBlocks + (toBuilding - toBlocks) * eased;
      trolley.at(0, 0.32, 1.85 + (far - 1.85) * eased);
      const edge = Math.abs(swing - 0.5) * 2;
      const low = edge >= 1 ? 1 : 0;
      const length = eased > 0.5 ? 1.5 : 2.6;
      cable.sy = ease(cable.sy, low ? length : 1.0, 1.3, dt);
      load.y = -cable.sy;
      for (let left = dt; left > 1e-6; left -= 0.03) {
        const h = Math.min(0.03, left);
        swaySpeed += (-9 * sway - 0.8 * swaySpeed) * h;
        swaySpeed = clamp(swaySpeed, -4, 4);
        sway += swaySpeed * h;
      }
      trolley.rz = clamp(sway * 0.35, -0.6, 0.6);
      load.ry = time * 0.5;

      if (digRush > 0) digRush -= dt;
      const before = dig;
      dig = (dig + dt * (digRush > 0 ? 0.95 : 0.2)) % 1;
      // Reach down into the pile, scoop, lift, turn away, drop, and back.
      const down = Math.max(0, Math.sin(dig * Math.PI * 2));
      const away = Math.max(0, -Math.sin(dig * Math.PI * 2 + 0.3));
      cab.ry = TURNED - n * away * 1.2;
      boom.rx = -0.75 + down * 0.42;
      arm.rx = 1.35 + down * 0.25;
      bucket.rx = -0.3 + down * 0.5 + away * 0.9;
      if (before < 0.78 && dig >= 0.78) throwDirt(5);
      cab.rz = digRush > 0 ? Math.sin(time * 40) * 0.015 : 0;

      builders.forEach((b, i) => {
        b.walk(dt, 0, TO_CAMERA - root.ry + Math.sin(time * 0.5 + i * 2) * 0.9);
      });
    },
  };
}

function sculptRect(width: number, depth: number): THREE.BufferGeometry {
  return new THREE.PlaneGeometry(width, depth).rotateX(-Math.PI / 2);
}
