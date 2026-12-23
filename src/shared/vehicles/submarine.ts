import { roundedBox } from './railParts.ts';
import type { VehicleDef } from './types.ts';

const circle = (x: number, y: number, r: number) =>
  `M${x - r} ${y} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0 Z`;

/** Round and cheerful, with portholes, a tower and a periscope. It never dives very deep. */
export const submarine: VehicleDef = {
  id: 'submarine',
  name: 'Submarine',
  color: '#ffc21f',
  pageIndex: 21,
  boat: { waterline: 92 },
  // The tower, and the deck it stands on
  body: 'M78 46 L83 26 Q84 21 89 21 L127 21 Q132 21 133 26 L139 46 L150 46 L150 54 L66 54 L66 46 Z',
  windows: [],
  details: ['M190 51 Q183 73 190 95'],
  accents: [66, 104, 142].map((x) => ({ path: circle(x, 74, 11), color: '#a9e4ff' })),
  props: [
    // Periscope
    {
      path: 'M112 24 L112 6 Q112 3 115 3 L130 3 Q133 3 133 6 L133 11 Q133 13 130 13 L121 13 L121 24 Z',
      width: 9,
      color: '#ff6257',
    },
    // Fins and a propeller at the back
    { path: 'M22 46 L40 46 Q46 46 47 52 L50 64 L24 64 Z', width: 7, color: '#ff6257' },
    { path: roundedBox(26, 68, 52, 78, 3), width: 62, color: '#ff6257' },
    { path: roundedBox(9, 54, 17, 92, 4), width: 9, color: '#8d93a3' },
    { path: roundedBox(12, 69, 38, 77, 2), shape: 'barrel', color: '#8d93a3' },
    // The hull is round
    {
      path:
        'M34 58 C52 46 78 42 112 42 L156 42 C194 42 218 54 218 73 C218 92 194 104 156 104 ' +
        'L112 104 C78 104 52 98 34 88 Z',
      shape: 'barrel',
      color: '#ffc21f',
    },
  ],
  face: { y: 65, x: 209, radius: 11, z: 13.5 },
  wheels: [],
  width: 46,
  taper: 0.1,
  worldLength: 3.7,
  sound: 'sonar',
  livery: true,
};
