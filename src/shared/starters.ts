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
