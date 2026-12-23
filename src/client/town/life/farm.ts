import * as THREE from 'three';
import { grazing } from './animals.ts';
import { fence, openPlot, PALETTE, TO_CAMERA, type Actor, type World } from './common.ts';
import { Person, randomLook } from './person.ts';
import { sculpt } from './sculpt.ts';

/** A red barn with cows, pigs, sheep and chickens, each kind in its own corner. */
export function createFarm(world: World): Actor {
  const { stage, bits, random } = world;
  const { root, width: w, depth: d, near: n } = openPlot(world, world.layout.sites.farm);
  const X = w / 2 - 0.3;
  const Z = d / 2 - 0.3;

  const barnX = -n * w * 0.24;
  const barnZ = -d * 0.27;
  // A barn roof with a kink on either side, as an outline from eave to eave.
  const outline = [
    [1.05, 1.22],
    [0.78, 1.86],
    [0, 2.28],
    [-0.78, 1.86],
    [-1.05, 1.22],
  ] as const;
  const extrude = (points: readonly (readonly [number, number])[], length: number) =>
    new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(-z, y))), {
      depth: length,
      bevelEnabled: false,
    })
      .translate(0, 0, -length / 2)
      .rotateY(Math.PI / 2);
  const barn = sculpt()
    .add(
      extrude([[0.95, 0], ...outline.map(([z, y]) => [z * 0.905, y] as const), [-0.95, 0]], 2.4),
      0xe2473f,
    )
    .add(
      extrude(
        [...outline, ...outline.map(([z, y]) => [z * 1.09, y + 0.1] as const).reverse()],
        2.7,
      ),
      0x6d5f73,
    );
  for (const x of [-1.21, 1.21])
    barn
      .box(0.05, 0.07, 1.86, 0xffffff, x, 1.3, 0)
      .box(0.06, 0.36, 0.36, 0xffffff, x, 1.68, 0)
      .box(0.08, 0.25, 0.25, 0x5a3a35, x, 1.68, 0);
  barn
    .box(1.02, 1.0, 0.05, 0xffffff, 0, 0.5, 0.95)
    .box(0.88, 0.9, 0.06, 0xb8322e, 0, 0.47, 0.96)
    .box(1.15, 0.07, 0.07, 0xffffff, 0, 0.47, 0.98, [0, 0, 0.8])
    .box(1.15, 0.07, 0.07, 0xffffff, 0, 0.47, 0.98, [0, 0, -0.8]);
  for (const x of [-1.19, 1.19]) barn.box(0.08, 1.35, 0.08, 0xffffff, x, 0.675, 0.95);
  // The silo behind it.
  barn
    .tube(0.5, 0.5, 2.3, 0xdfe6ee, -n * 1.75, 1.15, -0.1, undefined, 12, true)
    .dome(0.52, PALETTE.blue, -n * 1.75, 2.28, -0.1, 0.5, undefined, 12)
    .ring(0.51, 0.03, 0xb7c4d2, -n * 1.75, 0.8, -0.1, [Math.PI / 2, 0, 0], 12)
    .ring(0.51, 0.03, 0xb7c4d2, -n * 1.75, 1.6, -0.1, [Math.PI / 2, 0, 0], 12);
  const house = stage.part(barn, { parent: root, shadow: true }).at(barnX, 0, barnZ).fix();
  // Whoever is in the barn looks out when you knock.
  const loft = stage
    .part(null, { parent: root })
    .at(barnX + n * 0.6, 2.25, barnZ)
    .turn(0, TO_CAMERA - root.ry, 0);

  const yard = sculpt()
    .disc(1, 0xb98257, n * w * 0.27, 0.014, d * 0.26, [1.15, 1, 0.8])
    .disc(0.7, 0x9c6a45, n * w * 0.25, 0.02, d * 0.25, [1.1, 1, 0.8])
    .disc(1.25, 0xe8cf94, -n * w * 0.24, 0.014, d * 0.02, [1.2, 1, 0.65])
    .box(0.9, 0.2, 0.3, PALETTE.wood, n * w * 0.06, 0.12, -d * 0.36)
    .box(0.8, 0.04, 0.2, PALETTE.water, n * w * 0.06, 0.21, -d * 0.36);
  for (const [x, y, z] of [
    [0, 0.24, 0],
    [0.62, 0.24, 0.1],
    [0.3, 0.68, 0.03],
  ] as const)
    yard
      .tube(
        0.25,
        0.25,
        0.55,
        0xf2cd5c,
        barnX + n * (1.75 + x),
        y,
        barnZ + 0.35 + z,
        [Math.PI / 2, 0, 0.1],
        10,
      )
      .tube(
        0.13,
        0.13,
        0.56,
        0xd9ab3c,
        barnX + n * (1.75 + x),
        y,
        barnZ + 0.35 + z,
        [Math.PI / 2, 0, 0.1],
        8,
      );
  stage.part(yard, { parent: root, shadow: true }).fix();
  const gate = 0.75;
  for (const line of [
    [
      [gate, Z],
      [X, Z],
      [X, -Z],
      [-X, -Z],
      [-X, Z],
      [-gate, Z],
    ],
  ] as const)
    stage.part(fence(line, 0xffffff), { parent: root, shadow: true }).fix();

  const at = (x: number, z: number, rx: number, rz: number) => ({ x: n * w * x, z: d * z, rx, rz });
  const animals = [
    grazing(world, 'cow', root, 1.15, at(0.3, -0.24, 0.45, 0.35), 'cow1'),
    grazing(world, 'cow', root, 1.05, at(0.12, -0.1, 0.35, 0.3), 'cow2'),
    grazing(world, 'pig', root, 1.15, at(0.34, 0.27, 0.35, 0.3), 'pig1'),
    grazing(world, 'pig', root, 0.95, at(0.19, 0.24, 0.3, 0.3), 'pig2'),
    grazing(world, 'sheep', root, 1.1, at(-0.32, 0.33, 0.35, 0.25), 'sheep1'),
    grazing(world, 'sheep', root, 1.1, at(-0.16, 0.24, 0.3, 0.3), 'sheep2'),
    grazing(world, 'sheep', root, 0.75, at(-0.04, 0.34, 0.25, 0.2), 'sheep3'),
    grazing(world, 'chicken', root, 1.15, at(-0.36, 0.04, 0.25, 0.25), 'hen1'),
    grazing(world, 'chicken', root, 1.05, at(-0.24, 0.06, 0.25, 0.25), 'hen2'),
    grazing(world, 'chicken', root, 1.15, at(-0.12, 0.0, 0.25, 0.25), 'hen3'),
  ];

  const farmer = new Person(
    world,
    { ...randomLook(random, false), hat: 'sun', top: PALETTE.red, bottom: 0x3d5a98, dress: false },
    root,
  );
  farmer.root.at(-n * w * 0.02, 0, -d * 0.18);
  world.tappable(farmer.root, 0.6, 0.35, () => {
    farmer.cheer();
    world.play('hello', 'farmer');
  });

  const horse = stage.part(
    sculpt()
      .ball(0.26, 0xb5714a, 0, 0.1, 0, [0.8, 1.15, 0.9])
      .ball(0.19, 0xe2b48c, 0, -0.05, 0.22, [0.85, 0.8, 1.1])
      .cone(0.07, 0.18, 0xb5714a, -0.12, 0.42, 0, undefined, 5)
      .cone(0.07, 0.18, 0xb5714a, 0.12, 0.42, 0, undefined, 5)
      .ball(0.12, 0x4a3b45, 0, 0.36, 0.08, [0.6, 1, 1], 6)
      .dot(0.045, 0x2b2430, -0.13, 0.16, 0.2, [0.8, 1.2, 0.8])
      .dot(0.045, 0x2b2430, 0.13, 0.16, 0.2, [0.8, 1.2, 0.8]),
    { parent: loft },
  );
  let peek = 0;
  horse.visible = false;
  world.tappable(house, 1.1, 1.0, () => {
    peek = peek > 0.3 ? Math.max(peek, 1.9) : 2.4;
    world.play(random() < 0.5 ? 'moo' : 'baa', 'barn');
    bits.heart(loft.world[3]!, loft.world[7]! + 0.5, loft.world[11]!, 3);
  });

  return {
    update(dt, time) {
      for (const move of animals) move(dt);
      farmer.walk(dt, 0, TO_CAMERA - root.ry + Math.sin(time * 0.3) * 0.8);
      if (peek > 0) {
        peek -= dt;
        horse.y = -0.55 + 0.75 * Math.min(1, (2.4 - peek) * 6, peek * 5);
        horse.rz = Math.sin(time * 9) * 0.12;
        horse.visible = peek > 0;
      }
    },
  };
}
