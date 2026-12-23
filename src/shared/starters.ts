import type { VehicleType } from './vehicles/types.ts';

/** Cars that drive around before there are any real drawings. Made by scripts/generate-starters.ts. */
export const STARTERS: readonly { id: string; vehicleType: VehicleType; drawingUrl: string }[] = [
  { id: 'starter-comet', vehicleType: 'comet', drawingUrl: '/starters/starter-comet.png' },
  {
    id: 'starter-firetruck',
    vehicleType: 'firetruck',
    drawingUrl: '/starters/starter-firetruck.png',
  },
  { id: 'starter-icecream', vehicleType: 'icecream', drawingUrl: '/starters/starter-icecream.png' },
];

/** The city's own buses. They always drive around, next to the starters and the children's cars. */
export const TOWN_BUSES: readonly { id: string; vehicleType: VehicleType; drawingUrl: string }[] = [
  { id: 'town-bus-1', vehicleType: 'citybus', drawingUrl: '/starters/town-citybus.png' },
  { id: 'town-bus-2', vehicleType: 'citybus', drawingUrl: '/starters/town-citybus.png' },
];

/** The boats that belong to the port. They leave when there are many children's boats. */
export const FLEET: readonly { id: string; vehicleType: VehicleType; drawingUrl: string }[] = (
  ['tugboat', 'pirateship', 'ferry', 'sailboat', 'containership', 'submarine'] as const
).map((type) => ({
  id: `town-${type}`,
  vehicleType: type,
  drawingUrl: `/starters/town-${type}.png`,
}));
