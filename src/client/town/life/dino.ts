import type { CityLayout } from '../layoutTypes.ts';
import { ease, easeAngle, Hop, isHidden, newVector, TO_CAMERA } from './common.ts';
import type { Actor, World } from './common.ts';
import { sculpt } from './sculpt.ts';
import { isOnBridge } from '../race.ts';
import { Track } from './track.ts';

/** A quiet place in the woods: as far as possible from everything the layout mentions. */
export function findHideout(layout: CityLayout): { x: number; z: number; room: number } {
  const { bounds, race } = layout;
  const lines = [
    ...layout.walkways.map((w) => new Track(w.points, true)),
    new Track(layout.railway, true),
    new Track(layout.rails.sTrain.points, true),
    new Track(layout.river.points, layout.river.closed),
  ];
  const best = { x: bounds.minX + 3, z: bounds.minZ + 3, room: -Infinity, score: -Infinity };
  for (let x = bounds.minX + 2; x <= bounds.maxX - 2; x += 1)
    for (let z = bounds.minZ + 2; z <= bounds.maxZ - 2; z += 1) {
      let room = 6;
      for (const s of Object.values(layout.sites))
        room = Math.min(room, Math.hypot(s.x - x, s.z - z) - Math.hypot(s.width, s.depth) / 2);
      for (const b of layout.buildings)
        room = Math.min(room, Math.hypot(b.x - x, b.z - z) - Math.hypot(b.width, b.depth) / 2);
      if (race && isOnBridge(x, z, 2.5)) continue;
      if (room < 1 || isHidden(layout, x, z)) continue;
      for (const line of lines) room = Math.min(room, line.distanceTo(x, z));
      // At equal room rather at the back, where it can be taller than everything.
      const score = room - (x + z) * 0.012;
      if (score > best.score) Object.assign(best, { x, z, room, score });
    }
  return best;
}

/** A long-necked dinosaur that stands in the trees and says a very small roar. */
export function createDino(world: World): Actor {
  const { stage, bits, layout } = world;
  const home = findHideout(layout);
  const SKIN = 0x9d86f0;
  const LIGHT = 0xe6dcff;
  const spot = newVector();

  const root = stage.part(null).at(home.x, -0.05, home.z);
  root.ry = TO_CAMERA + 1;
  const shape = sculpt()
    .ball(0.75, SKIN, 0, 1.0, 0, [0.95, 0.9, 1.35], 12)
    .ball(0.6, LIGHT, 0, 0.86, 0.12, [0.95, 0.9, 1.35], 10)
    .bar([0, 1.0, -0.8], [0, 0.55, -1.6], 0.24, SKIN, 8)
    .bar([0, 0.55, -1.55], [0, 0.35, -2.2], 0.13, SKIN, 7)
    .ball(0.13, SKIN, 0, 0.35, -2.2, undefined, 6);
  for (const x of [-0.4, 0.4])
    for (const z of [-0.5, 0.55])
      shape
        .tube(0.2, 0.22, 0.65, SKIN, x, 0.32, z, undefined, 8)
        .ball(0.08, 0xffffff, x, 0.06, z + 0.2, [1.8, 0.8, 0.8], 5);
  for (let i = 0; i < 5; i++)
    shape.cone(
      0.16,
      0.3,
      0xffd23f,
      0,
      1.68 - Math.abs(i - 2) * 0.13,
      0.55 - i * 0.36,
      undefined,
      4,
    );
  const body = stage.part(shape, { parent: root, shadow: true });
  const neck = stage
    .part(
      sculpt()
        .tube(0.2, 0.34, 1.5, SKIN, 0, 0.65, 0, undefined, 10)
        .cone(0.12, 0.22, 0xffd23f, 0, 0.45, -0.3, [-0.9, 0, 0], 4)
        .cone(0.11, 0.2, 0xffd23f, 0, 0.85, -0.25, [-0.9, 0, 0], 4),
      { parent: body, shadow: true },
    )
    .at(0, 1.35, 0.7);
  const head = stage
    .part(
      sculpt()
        .ball(0.34, SKIN, 0, 0.1, 0.1, [0.95, 0.9, 1.1], 11)
        .ball(0.25, SKIN, 0, 0, 0.42, [1.05, 0.8, 1], 9)
        .ball(0.11, 0xffffff, -0.2, 0.28, 0.26, [0.8, 1.1, 0.8], 7)
        .ball(0.11, 0xffffff, 0.2, 0.28, 0.26, [0.8, 1.1, 0.8], 7)
        .ball(0.06, 0x2b2430, -0.215, 0.29, 0.33, [0.9, 1.3, 0.7], 7)
        .ball(0.06, 0x2b2430, 0.215, 0.29, 0.33, [0.9, 1.3, 0.7], 7)
        .dot(0.03, 0x6a52c4, -0.09, 0.12, 0.62)
        .dot(0.03, 0x6a52c4, 0.09, 0.12, 0.62)
        .dot(0.08, 0xff9d9d, -0.27, 0.02, 0.36, [0.6, 0.7, 1])
        .dot(0.08, 0xff9d9d, 0.27, 0.02, 0.36, [0.6, 0.7, 1])
        .ring(0.15, 0.022, 0x6a52c4, 0, -0.01, 0.61, [0.5, 0, Math.PI], 7, Math.PI),
      { parent: neck, shadow: true },
    )
    .at(0, 1.45, 0.05);
  const hop = new Hop(2.6);
  let excited = 0;
  const roar = () => {
    excited = 1.5;
    hop.bounce();
    world.play('dino', 'dino');
    head.locate(spot, 0, 0.5, 0.3);
    bits.heart(spot.x, spot.y, spot.z, 3);
  };
  world.tappable(head, 0.1, 0.6, roar);
  world.tappable(body, 1.0, 1.0, roar);

  return {
    update(dt, time) {
      if (excited > 0) excited -= dt;
      hop.update(dt);
      hop.apply(body);
      const happy = excited > 0;
      // Mostly it chews leaves and looks around over the trees.
      root.ry = easeAngle(root.ry, happy ? TO_CAMERA + 0.75 : TO_CAMERA + 1, 5, dt);
      neck.rx = ease(neck.rx, happy ? -0.1 : 0.22 + Math.sin(time * 0.45) * 0.2, 5, dt);
      neck.rz = Math.sin(time * (happy ? 9 : 0.6)) * (happy ? 0.13 : 0.1);
      head.rx = ease(head.rx, happy ? -0.45 : -0.1 + Math.sin(time * 2.6) * 0.06, 8, dt);
      head.ry = happy ? -0.6 : -0.4 + Math.sin(time * 0.37) * 0.6;
      body.rz = Math.sin(time * 1.2) * 0.015;
    },
  };
}
