import { openPlot, type Actor, type World } from './common.ts';
import { createBigAnimals } from './zooBig.ts';
import { openZoo, type Zoo } from './zooCreature.ts';
import { createGrounds } from './zooGround.ts';
import { planZoo } from './zooPlan.ts';
import { createSmallAnimals } from './zooSmall.ts';
import { createVisitors } from './zooVisitors.ts';

/** The zoo, with everything in it that the tests want to look at. */
export function buildZoo(world: World): Zoo {
  const { root, width, depth, near } = openPlot(world, world.layout.sites.zoo);
  const zoo = openZoo(world, planZoo(width, depth, near), root);
  createGrounds(zoo);
  createBigAnimals(zoo);
  createSmallAnimals(zoo);
  createVisitors(zoo);
  return zoo;
}

/** Two dozen kinds of animals, families that come to see them, and an ice cream cart. */
export function createZoo(world: World): Actor {
  const { updates } = buildZoo(world);
  return {
    update(dt, time) {
      for (let i = 0; i < updates.length; i++) updates[i]!(dt, time);
    },
  };
}
