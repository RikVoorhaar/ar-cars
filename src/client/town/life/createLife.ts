import * as THREE from 'three';
import { SEASONS, type Season } from '../../../shared/climate.ts';
import { playLifeSound } from '../../audio.ts';
import type { Effects } from '../effects.ts';
import type { CityLayout, CrossingControl, Life, TapTarget } from '../layoutTypes.ts';
import { Mood } from '../mood.ts';
import { createRandom } from '../random.ts';
import { Bits } from './bits.ts';
import { createBuildings } from './buildings.ts';
import { createChurches } from './church.ts';
import { smoothstep, type Actor, type World } from './common.ts';
import { createConstruction } from './construction.ts';
import { createDino } from './dino.ts';
import { createFair } from './fair.ts';
import { createFarm } from './farm.ts';
import { createFarmland } from './farmland.ts';
import { createFootball } from './football.ts';
import { createHelipad } from './helipad.ts';
import { createNight, Fireworks } from './night.ts';
import { createHolidays } from './holidays.ts';
import { createPlayground } from './playground.ts';
import { createPond } from './pond.ts';
import { createDolphin, Port } from './port.ts';
import { createRiver } from './river.ts';
import { RailGuests, sharedTunnels } from './railGuests.ts';
import { createRace } from './race.ts';
import { createRailYard } from './railYard.ts';
import { createRails } from './rails.ts';
import { createSeasons } from './seasons.ts';
import type { WildSpots } from './meadow.ts';
import { createSite } from './site.ts';
import { createSky } from './sky.ts';
import { SharedCrossing } from './overpass.ts';
import { rushPace } from '../traffic.ts';
import { createSpooky } from './spooky.ts';
import { createSnowmanBuilder } from './snowmen.ts';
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
export function createLife(
  layout: CityLayout,
  effects: Effects,
  crossings: CrossingControl,
  mood = new Mood(),
  /** Where flowers and mushrooms can grow; the scenery knows. */
  wild: WildSpots = {},
): Life {
  const glow = new Stage(mood.uniforms, true);
  const stage = new Stage(mood.uniforms);
  const random = createRandom(7);
  const bits = new Bits(stage, random);
  const targets: TapTarget[] = [];
  const followed: { target: TapTarget; part: Part; height: number }[] = [];
  const outOfSeason: { target: TapTarget; season: Season }[] = [];
  /** Seconds left of a celebration, and how fast trains and boats go in it. */
  let rushing = 0;
  let pace = 1;
  /** One stage for each season, which is hidden during the others. */
  const seasons = SEASONS.map((season) => {
    const grown = { value: 0 };
    return { season, grown, stage: new Stage(mood.uniforms, false, grown) };
  });
  const seasonal = new Map<Season, World>();
  const world: World = {
    during: (season) => seasonal.get(season)!,
    stage,
    glow,
    mood,
    bits,
    fireworks: new Fireworks(glow, random),
    effects,
    layout,
    crossings,
    locks: (layout.race?.diamonds ?? []).map(() => ({ owner: null })),
    overpasses: layout.overpasses.map(({ id }) => new SharedCrossing(crossings, id)),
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

  for (const { season, stage } of seasons)
    seasonal.set(season, {
      ...world,
      stage,
      tappable(part, height, radius, tap) {
        const target = world.tappable(part, height, radius, tap);
        outOfSeason.push({ target, season });
        return target;
      },
    });

  const snowmen = createSnowmanBuilder(world.during!('winter'), wild.clearing);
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
    createChurches,
    createDolphin,
    createNight,
    (w: World) => createSeasons(w, wild),
    (w: World) => createHolidays(w, wild.clearing),
    () => snowmen,
  ].map((create) => create(world));
  // The other half of the zoo, the racing area, the construction site, the farm and the Halloween
  // neighborhood  // each have a stage of their own, as they are out of view most of the time.
  // There are no seasons in the Halloween neighborhood.
  const annex = new Stage();
  const beyond = new Stage(mood.uniforms);
  actors.push(createZoo(world, beyond));
  const circuit = new Stage(mood.uniforms);
  if (layout.race) actors.push(createRace({ ...world, stage: circuit }, layout.race));
  const works = new Stage(mood.uniforms);
  if (layout.site) actors.push(createSite({ ...world, stage: works }, layout.site));
  const acres = new Stage(mood.uniforms);
  if (layout.farmland) actors.push(createFarmland({ ...world, stage: acres }, layout.farmland));
  const spooky =
    layout.spooky && createSpooky({ ...world, stage: annex, during: null }, layout.spooky);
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
  glow.build();
  stage.object.add(glow.object);
  for (const season of seasons) {
    season.stage.build();
    stage.object.add(season.stage.object);
  }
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
  if (layout.farmland) {
    acres.build(sphereOf(layout.farmland.bounds));
    stage.object.add(acres.object);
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
    if (layout.farmland) acres.update();
    annex.update();
    // After all people that wear its hats.
    for (const { season, grown, stage } of seasons) {
      grown.value = smoothstep(mood.share[season]);
      stage.object.visible = grown.value > 0;
      if (stage.object.visible) stage.update();
    }
    for (const { target, season } of outOfSeason) target.off = mood.share[season] < 0.5;
    // After everything that these lights are attached to.
    glow.update();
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
    snow: (x, z, start) => mood.share.winter > 0.5 && snowmen.build(x, z, start),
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
      acres.dispose();
      glow.dispose();
      for (const season of seasons) season.stage.dispose();
      stage.dispose();
    },
  };
}
