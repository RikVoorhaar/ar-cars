import * as THREE from 'three';
import { playLifeSound } from '../../audio.ts';
import type { Effects } from '../effects.ts';
import type { CityLayout, CrossingControl, Life, TapTarget } from '../layoutTypes.ts';
import { createRandom } from '../random.ts';
import { Bits } from './bits.ts';
import { createBuildings } from './buildings.ts';
import { createChurch } from './church.ts';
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
import { createRace } from './race.ts';
import { createRailYard } from './railYard.ts';
import { createRails } from './rails.ts';
import { createSite } from './site.ts';
import { createSky } from './sky.ts';
import { SharedCrossing } from './overpass.ts';
import { rushPace } from '../traffic.ts';
import { createSpooky } from './spooky.ts';
import { createSquare } from './square.ts';
import { Stage, type Part } from './stage.ts';
import { createWalkers } from './walkers.ts';
import { createZoo } from './zoo.ts';
import { annexes, boundsOf } from '../annexes.ts';

/** Longer frames are played in slow motion instead of making everything jump. */
const LONGEST_STEP = 0.1;

/** Around a part of the map and whatever flies over it. */
function sphereOf({ minX, maxX, minZ, maxZ }: CityLayout['bounds']): THREE.Sphere {
  const middle = new THREE.Vector3((minX + maxX) / 2, 2, (minZ + maxZ) / 2);
  return new THREE.Sphere(middle, Math.hypot(maxX - minX, maxZ - minZ) / 2 + 3);
}

/** Everything that moves by itself, except for the cars. */
export function createLife(layout: CityLayout, effects: Effects, crossings: CrossingControl): Life {
  const stage = new Stage();
  const random = createRandom(7);
  const bits = new Bits(stage, random);
  const targets: TapTarget[] = [];
  const followed: { target: TapTarget; part: Part; height: number }[] = [];
  /** Seconds left of a celebration, and how fast trains and boats go in it. */
  let rushing = 0;
  let pace = 1;
  const world: World = {
    stage,
    bits,
    effects,
    layout,
    crossings,
    locks: (layout.race?.diamonds ?? []).map(() => ({ owner: null })),
    overpass: layout.overpass && new SharedCrossing(crossings),
    pace: () => pace,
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
    createChurch,
    createDolphin,
  ].map((create) => create(world));
  // The other half of the zoo, the racing area, the construction site and the Halloween neighborhood
  // each have a stage of their own, as they are out of view most of the time.
  const annex = new Stage();
  const beyond = new Stage();
  actors.push(createZoo(world, beyond));
  const circuit = new Stage();
  if (layout.race) actors.push(createRace({ ...world, stage: circuit }, layout.race));
  const works = new Stage();
  if (layout.site) actors.push(createSite({ ...world, stage: works }, layout.site));
  const spooky = layout.spooky && createSpooky({ ...world, stage: annex }, layout.spooky);
  if (spooky) actors.push(spooky);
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
  const travellers: Actor[] = [rails, yard, guests, boats];
  stage.build();
  if (layout.zooWest) {
    beyond.build(sphereOf(boundsOf(layout.zooWest)));
    stage.object.add(beyond.object);
  }
  if (layout.race) {
    circuit.build(sphereOf(layout.race.bounds));
    stage.object.add(circuit.object);
  }
  if (layout.site) {
    works.build(sphereOf(layout.site.bounds));
    stage.object.add(works.object);
  }
  if (layout.spooky) annex.build(sphereOf(layout.spooky.bounds));
  stage.object.add(guests.object, boats.object);
  if (spooky) stage.object.add(annex.object, spooky.object);

  let time = 0;
  function update(dt: number): void {
    const step = Number.isFinite(dt) ? Math.min(LONGEST_STEP, Math.max(0, dt)) : 0;
    time += step;
    pace = rushPace(rushing);
    rushing = Math.max(0, rushing - step);
    for (let i = 0; i < actors.length; i++) actors[i]!.update(step, time);
    for (const traveller of travellers) traveller.update(step * pace, time);
    bits.update(step);
    stage.update();
    if (layout.zooWest) beyond.update();
    if (layout.race) circuit.update();
    if (layout.site) works.update();
    annex.update();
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
    rush(seconds) {
      rushing = seconds;
    },
    dispose() {
      guests.dispose();
      boats.dispose();
      spooky?.dispose();
      annex.dispose();
      beyond.dispose();
      circuit.dispose();
      works.dispose();
      stage.dispose();
    },
  };
}
