import * as THREE from 'three';
import { clamp, ease, easeAngle, Hop, isHidden, newVector, PALETTE } from './common.ts';
import type { Actor, World } from './common.ts';
import { Person, randomLook } from './person.ts';
import { Rainbow } from './rainbow.ts';
import { headlights, lantern } from './shine.ts';
import { sculpt } from './sculpt.ts';
import { newSpot, Track } from './track.ts';

/** The boat keeps to one side of the middle and the whale to the other. */
const LANE = 0.8;

/** The outline of a boat seen from above, pointed at the front, hanging down from its top. */
function hullShape(size: number, thickness: number): THREE.BufferGeometry {
  const plan = new THREE.Shape()
    .moveTo(-0.34, -0.85)
    .lineTo(0.34, -0.85)
    .quadraticCurveTo(0.52, -0.6, 0.46, 0.2)
    .quadraticCurveTo(0.4, 0.75, 0, 1.15)
    .quadraticCurveTo(-0.4, 0.75, -0.46, 0.2)
    .quadraticCurveTo(-0.52, -0.6, -0.34, -0.85);
  return new THREE.ExtrudeGeometry(plan, {
    depth: thickness,
    bevelEnabled: false,
    curveSegments: 4,
  })
    .rotateX(Math.PI / 2)
    .scale(size, 1, size);
}

/** A tugboat going up and down the river, and the whale that lives there. */
export function createRiver(world: World): Actor {
  const { stage, bits, layout, random } = world;
  const { river, bounds } = layout;
  const track = new Track(river.points, river.closed, 1);
  const spot = newVector();
  const place = newSpot();

  const boat = stage.part(null);
  const hull = stage.part(
    sculpt()
      .add(hullShape(1, 0.38), PALETTE.red, 0, 0.3)
      .add(hullShape(1.08, 0.09), 0xffffff, 0, 0.37)
      .add(hullShape(0.86, 0.02), PALETTE.wood, 0, 0.385)
      .box(0.5, 0.3, 0.5, PALETTE.yellow, 0, 0.5, -0.22)
      .box(0.52, 0.13, 0.36, 0xa8e6ff, 0, 0.53, -0.2)
      .box(0.6, 0.06, 0.62, PALETTE.blue, 0, 0.67, -0.22)
      .tube(0.09, 0.09, 0.2, 0xffffff, 0, 0.78, -0.32, undefined, 8)
      .tube(0.095, 0.095, 0.07, PALETTE.red, 0, 0.86, -0.32, undefined, 8)
      .eyes(0.14, 0.42, 0.86, 0.19)
      .ring(0.11, 0.035, 0xffffff, 0.49, 0.16, 0.05, [0, Math.PI / 2, 0], 9)
      .ring(0.11, 0.035, 0xffffff, -0.49, 0.16, 0.05, [0, Math.PI / 2, 0], 9),
    { parent: boat, shadow: true },
  );
  const captain = new Person(
    world,
    {
      ...randomLook(random, true),
      hat: 'cap',
      hatColor: 0xffffff,
      top: PALETTE.blue,
      dress: false,
    },
    hull,
    0.75,
  );
  captain.root.at(0, 0.24, 0.36);
  headlights(world, hull, { front: 1.15, width: 0.7, y: 0.42, low: 0.1, reach: 2.6 });
  lantern(world, hull, 0.45).at(0, 0.62, -0.2);
  const hop = new Hop(1.5);
  let s = track.length * 0.62;
  let direction = 1;
  let speed = 1;
  let hurry = 0;
  let wake = 0;
  let smoke = 0;
  world.tappable(boat, 0.4, 0.75, () => {
    hop.bounce();
    hurry = 5;
    captain.cheering = 1.5;
    world.play('toot', 'boat');
    hull.locate(spot, 0, 0.95, -0.32);
    for (let i = 0; i < 3; i++) bits.puff(spot.x, spot.y, spot.z, 0.28);
  });
  // Seen from the camera the near bank hides a little water, so the low whale gets the far side.
  track.sample(track.length / 2, place);
  const far = place.tx - place.tz < 0 ? LANE : -LANE;
  const alongside = (at: number, side: number) => {
    track.sample(at, place);
    place.x -= place.tz * side;
    place.z += place.tx * side;
  };

  // The whale stays where the river is away from the bridges and in plain sight.
  const walks = layout.walkways.map((w) => new Track(w.points, true));
  let home = track.length / 2;
  let widest = -Infinity;
  const midway = (bounds.minX + bounds.maxX + bounds.minZ + bounds.maxZ) / 2;
  for (let at = 2; at < track.length - 2; at += 0.5) {
    alongside(at, far);
    if (
      place.x < bounds.minX + 2 ||
      place.x > bounds.maxX - 2 ||
      place.z < bounds.minZ + 4 ||
      place.z > bounds.maxZ - 4 ||
      isHidden(layout, place.x, place.z)
    )
      continue;
    // Enough room is enough; after that, the closer to the middle of the city the better.
    const room =
      Math.min(4, ...walks.map((w) => w.distanceTo(place.x, place.z))) -
      Math.abs(place.x + place.z - midway) * 0.02;
    if (room > widest) {
      widest = room;
      home = at;
    }
  }
  const whale = stage.part(null);
  const body = stage.part(
    sculpt()
      .ball(0.62, 0x4d8fe0, 0, 0, 0, [0.95, 0.85, 1.45], 12)
      .ball(0.56, 0xe3f1ff, 0, -0.12, 0.12, [0.96, 0.82, 1.42], 10)
      .ball(0.07, 0x2b2430, -0.47, 0.12, 0.5, [0.6, 1.2, 1], 6)
      .ball(0.07, 0x2b2430, 0.47, 0.12, 0.5, [0.6, 1.2, 1], 6)
      .dot(0.03, 0xffffff, -0.51, 0.16, 0.53)
      .dot(0.03, 0xffffff, 0.51, 0.16, 0.53)
      .dot(0.09, 0xff9fb5, -0.45, -0.02, 0.62, [0.6, 0.7, 1])
      .dot(0.09, 0xff9fb5, 0.45, -0.02, 0.62, [0.6, 0.7, 1])
      .ball(0.07, 0x2f63ad, 0, 0.52, 0.12, [1, 0.4, 1], 6)
      .ball(0.2, 0x3f7fd0, -0.62, -0.12, 0.12, [1.3, 0.35, 0.8], 6)
      .ball(0.2, 0x3f7fd0, 0.62, -0.12, 0.12, [1.3, 0.35, 0.8], 6),
    { parent: whale, shadow: true },
  );
  const fluke = stage
    .part(
      sculpt()
        .bar([0, -0.05, 0.1], [0, 0.28, -0.42], 0.13, 0x4d8fe0, 7)
        .ball(0.2, 0x4d8fe0, -0.19, 0.38, -0.5, [1.35, 0.35, 0.85], 7)
        .ball(0.2, 0x4d8fe0, 0.19, 0.38, -0.5, [1.35, 0.35, 0.85], 7),
      { parent: body },
    )
    .at(0, 0.05, -0.78);
  const rainbow = new Rainbow(stage, 2, 0.45);
  let blow = 0;
  let spray = 0;
  world.tappable(whale, 0.3, 0.8, () => {
    blow = 1.6;
    body.locate(spot, 0, 0.6, 0.12);
    bits.splash(spot.x, spot.y, spot.z, 8, 4.5, 0.7);
    rainbow.show(spot.x, whale.y + 0.2, spot.z);
    world.play('whale', 'whale');
  });

  return {
    update(dt, time) {
      if (hurry > 0) hurry -= dt;
      speed = ease(speed, hurry > 0 ? 2.4 : 0.85, hurry > 0 ? 3 : 0.7, dt);
      const moved = speed * dt;
      s += moved * direction;
      if (track.closed) s %= track.length;
      else if (s > track.length || s < 0) {
        s = clamp(s, 0, track.length);
        direction = -direction;
      }
      // Turned a little before the end, where nobody sees it.
      alongside(s, -far);
      boat.x = place.x;
      boat.z = place.z;
      boat.y = place.y;
      boat.ry = easeAngle(boat.ry, Math.atan2(place.tx * direction, place.tz * direction), 1.5, dt);
      hop.update(dt);
      hop.apply(hull, Math.sin(time * 1.9) * 0.025);
      hull.rz = Math.sin(time * 1.4) * 0.05;
      hull.rx = Math.sin(time * 1.1) * 0.03 - (speed - 0.85) * 0.05;
      captain.walk(dt, 0, 0, 0.24);
      wake -= dt * speed;
      if (wake <= 0) {
        wake = 0.55;
        hull.locate(spot, 0, 0, -0.8);
        bits.splash(spot.x, boat.y + 0.08, spot.z, 2, 0.9, 0.5, 0xffffff);
      }
      smoke -= dt;
      if (smoke <= 0) {
        smoke = 1.1;
        hull.locate(spot, 0, 0.95, -0.32);
        bits.puff(spot.x, spot.y, spot.z, 0.17);
      }

      if (blow > 0) blow -= dt;
      const up = clamp(Math.min((1.6 - blow) * 5, blow * 2), 0, 1) * (blow > 0 ? 1 : 0);
      alongside(home + Math.sin(time * 0.16) * 1.4, far);
      whale.x = place.x;
      whale.z = place.z;
      whale.y = place.y;
      const away = Math.cos(time * 0.16) >= 0 ? 0 : Math.PI;
      whale.ry = easeAngle(whale.ry, Math.atan2(place.tx, place.tz) + away, 0.9, dt);
      body.y = ease(body.y, -0.08 + Math.sin(time * 0.9) * 0.07 + up * 0.32, 9, dt);
      body.rx = ease(body.rx, Math.sin(time * 0.9 + 1) * 0.06 - up * 0.22, 9, dt);
      fluke.rx = Math.sin(time * (up ? 14 : 2)) * 0.25;
      if (up > 0.4) {
        spray -= dt;
        if (spray <= 0) {
          spray = 0.07;
          body.locate(spot, 0, 0.6, 0.12);
          bits.splash(spot.x, spot.y, spot.z, 2, 4.6, 0.8);
        }
      }
      rainbow.update(dt);
    },
  };
}
