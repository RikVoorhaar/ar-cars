import * as THREE from 'three';
import { playLifeSound } from '../../audio.ts';
import type { Effects } from '../effects.ts';
import type { CityLayout, CrossingControl, Life, TapTarget } from '../layoutTypes.ts';
import { createRandom } from '../random.ts';
import { Bits } from './bits.ts';
import { createBuildings } from './buildings.ts';
import type { Actor, World } from './common.ts';
import { createConstruction } from './construction.ts';
import { createDino } from './dino.ts';
import { createFair } from './fair.ts';
import { createFarm } from './farm.ts';
import { createFootball } from './football.ts';
import { createHelipad } from './helipad.ts';
import { createPlayground } from './playground.ts';
import { createPond } from './pond.ts';
import { createDolphin, Port } from './port.ts';
import { createRiver } from './river.ts';
import { RailGuests, sharedTunnels } from './railGuests.ts';
import { createRailYard } from './railYard.ts';
import { createRails } from './rails.ts';
import { createSky } from './sky.ts';
import { createSquare } from './square.ts';
import { Stage, type Part } from './stage.ts';
import { createWalkers } from './walkers.ts';
import { createZoo } from './zoo.ts';

/** Longer frames are played in slow motion instead of making everything jump. */
const LONGEST_STEP = 0.1;

/** Everything that moves by itself, except for the cars. */
export function createLife(layout: CityLayout, effects: Effects, crossings: CrossingControl): Life {
  const stage = new Stage();
  const random = createRandom(7);
  const bits = new Bits(stage, random);
  const targets: TapTarget[] = [];
  const followed: { target: TapTarget; part: Part; height: number }[] = [];
  const world: World = {
    stage,
    bits,
    effects,
    layout,
    crossings,
    random,
    tappable(part, height, radius, tap) {
      const target: TapTarget = { position: new THREE.Vector3(), radius, tap };
      targets.push(target);
      followed.push({ target, part, height });
      return target;
    },
    play: playLifeSound,
  };

  const rails = createRails(world);
  const yard = createRailYard(world);
  const actors: Actor[] = [
    createWalkers,
    createPlayground,
    createFarm,
    createFair,
    createConstruction,
    createSquare,
    createFootball,
    createHelipad,
    createPond,
    createRiver,
    createSky,
    createDino,
    createBuildings,
    createZoo,
    createDolphin,
  ].map((create) => create(world));
  const guests = new RailGuests(
    world,
    {
      railway: { run: yard.line, tunnels: sharedTunnels(yard.line.track, rails.lines) },
      ...rails.lines,
    },
    yard.siding,
    targets,
  );
  // Guests come last: they follow the lines once these have moved.
  const boats = new Port(world, targets);
  actors.push(rails, yard, guests, boats);
  stage.build();
  stage.object.add(guests.object, boats.object);

  let time = 0;
  function update(dt: number): void {
    const step = Number.isFinite(dt) ? Math.min(LONGEST_STEP, Math.max(0, dt)) : 0;
    time += step;
    for (let i = 0; i < actors.length; i++) actors[i]!.update(step, time);
    bits.update(step);
    stage.update();
    for (let i = 0; i < followed.length; i++) {
      const { target, part, height } = followed[i]!;
      part.locate(target.position, 0, height, 0);
    }
  }
  update(0);

  return {
    object: stage.object,
    update,
    targets,
    trains: guests,
    boats,
    dispose() {
      guests.dispose();
      boats.dispose();
      stage.dispose();
    },
  };
}
