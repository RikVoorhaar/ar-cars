import { roundedBox } from './railParts.ts';
import type { VehicleDef } from './types.ts';

/** A white ship with two decks full of windows. */
export const ferry: VehicleDef = {
  id: 'ferry',
  name: 'Ferry',
  color: '#2466c9',
  pageIndex: 20,
  boat: { waterline: 101, prow: { from: 160, width: 0.45 } },
  body:
    'M6 74 Q6 68 12 68 L160 68 C184 68 202 65 218 60 Q226 58 225 66 C221 84 210 98 196 105 ' +
    'Q188 109 178 109 L26 109 Q13 109 10 98 Z',
  windows: [],
  details: ['M9 82 L160 82 Q196 81 221 73'],
  accents: [
    ...[24, 48, 72, 96, 120].map((x) => ({
      path: roundedBox(x, 48, x + 15, 61, 4),
      color: '#a9e4ff',
    })),
    ...[44, 66, 88].map((x) => ({ path: roundedBox(x, 25, x + 14, 37, 4), color: '#a9e4ff' })),
    { path: roundedBox(112, 23, 141, 37, 4), color: '#a9e4ff' },
  ],
  props: [
    // Funnel
    {
      path: 'M54 2 L78 2 Q81 2 81 5 L83 26 L51 26 L51 5 Q51 2 54 2 Z',
      width: 22,
      color: '#ff6257',
    },
    // Lifeboat on each side
    { path: roundedBox(100, 8, 134, 21, 5), width: 12, z: [-19, 19], color: '#ff9f2e' },
    { path: roundedBox(30, 19, 144, 48, 4), width: 54, color: '#fff2d6' },
    { path: roundedBox(14, 42, 158, 74, 4), width: 66, color: '#ffffff' },
    // Flag pole at the back
    { path: roundedBox(8, 34, 11, 72, 1), width: 3, color: '#8d93a3', bevel: 0 },
  ],
  face: { y: 76, radius: 10, z: 12.5 },
  wheels: [],
  width: 84,
  taper: -0.1,
  worldLength: 4.7,
  sound: 'toot',
  livery: true,
};
