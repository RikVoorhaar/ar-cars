import { roundedBox } from './railParts.ts';
import type { VehicleDef } from './types.ts';

/** A wooden ship with a striped sail and a crow's nest, off to find the treasure. */
export const pirateship: VehicleDef = {
  id: 'pirateship',
  name: 'Pirate ship',
  color: '#a8683a',
  pageIndex: 22,
  boat: { waterline: 101, prow: { from: 146, width: 0.45 } },
  body:
    'M8 46 Q8 42 12 42 L50 42 Q54 42 54 46 L54 66 L146 66 L146 66 C172 66 194 60 214 52 Q222 50 221 59 ' +
    'C218 80 206 97 190 105 Q182 109 172 109 L40 109 Q24 109 20 96 Z',
  windows: [],
  details: ['M14 78 L146 78 Q186 76 218 65', 'M18 90 L146 90 Q182 88 212 78'],
  accents: [
    { path: roundedBox(20, 50, 42, 66, 4), color: '#ffe066' },
    ...[70, 98, 126].map((x) => ({ path: roundedBox(x, 80, x + 13, 92, 2), color: '#3d4150' })),
  ],
  props: [
    { path: roundedBox(98, 3, 104, 70, 2), shape: 'round', color: '#7d4c28' },
    // The sail bulges in the wind
    {
      path: 'M70 20 Q66 17 71 16 L144 16 Q149 16 147 20 Q154 38 147 56 Q149 60 144 60 L71 60 Q66 60 70 56 Q78 38 70 20 Z',
      width: 7,
      color: '#fff6e3',
    },
    // The crow's nest, and a flag that flies forwards
    { path: 'M91 5 L111 5 L108 14 L94 14 Z', shape: 'round', color: '#c98d57' },
    {
      path: 'M150 60 L150 26 Q152 24 154 26 L154 34 L186 58 L186 64 L150 66 Z',
      width: 5,
      color: '#ff6257',
    },
    { path: roundedBox(4, 34, 58, 44, 3), width: 86, color: '#ffc93c' },
  ],
  face: { y: 70, radius: 10.5, z: 13 },
  wheels: [],
  width: 80,
  taper: -0.12,
  worldLength: 4.3,
  sound: 'toot',
  livery: true,
};
