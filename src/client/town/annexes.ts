import type { CityLayout, Site } from './layoutTypes.ts';
import type { Bounds } from './view.ts';

/** Around a site that is not turned. */
export const boundsOf = ({ x, z, width, depth }: Site): Bounds => ({
  minX: x - width / 2,
  maxX: x + width / 2,
  minZ: z - depth / 2,
  maxZ: z + depth / 2,
});

/** The parts of the map outside the bounds of the city. */
export const annexes = ({ zooWest, spooky, race, site, farmland }: CityLayout): Bounds[] => [
  ...(zooWest ? [boundsOf(zooWest)] : []),
  ...(spooky ? [spooky.bounds] : []),
  ...(race ? [race.bounds] : []),
  ...(site ? [site.bounds] : []),
  ...(farmland ? [farmland.bounds] : []),
];
