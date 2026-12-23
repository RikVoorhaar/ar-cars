import { zooBridges } from '../zooBridges.ts';
import { openPlot, type Actor, type World } from './common.ts';
import { createBigAnimals } from './zooBig.ts';
import { openZoo, type Zoo } from './zooCreature.ts';
import { createGrounds } from './zooGround.ts';
import { planZoo } from './zooPlan.ts';
import { createSmallAnimals } from './zooSmall.ts';
import type { Stage } from './stage.ts';
import { createVisitors } from './zooVisitors.ts';
import { createWestAnimals } from './zooWest.ts';

/** The zoo, with everything in it that the tests want to look at. */
export function buildZoo(world: World): Zoo {
  const { sites, zooWest: west } = world.layout;
  const { root, width, depth, near } = openPlot(world, sites.zoo);
  const zoo = openZoo(world, planZoo(width, depth, near, 'east', !!west), root);
  createGrounds(zoo);
  createBigAnimals(zoo);
  createSmallAnimals(zoo);
  createVisitors(
    zoo,
    west && {
      plan: planZoo(west.width, west.depth, 1, 'west'),
      x: west.x - sites.zoo.x,
      z: west.z - sites.zoo.z,
      bridges: zooBridges(sites.zoo, west),
    },
  );
  return zoo;
}

/** The half on the other side of the railways, if there is one. The keeper feeds both. */
export function buildZooWest(world: World, feasts: Zoo['feasts']): Zoo | null {
  const site = world.layout.zooWest;
  if (!site) return null;
  const { root, width, depth } = openPlot(world, site);
  const zoo = openZoo(world, planZoo(width, depth, 1, 'west'), root, feasts);
  createGrounds(zoo);
  createWestAnimals(zoo);
  return zoo;
}

/**
 * More than forty kinds of animals, families that come to see them, and an ice cream cart. The far
 * half is drawn on the stage `beyond`.
 */
export function createZoo(world: World, beyond: Stage): Actor {
  const { updates, feasts } = buildZoo(world);
  updates.push(...(buildZooWest({ ...world, stage: beyond }, feasts)?.updates ?? []));
  return {
    update(dt, time) {
      for (let i = 0; i < updates.length; i++) updates[i]!(dt, time);
    },
  };
}
