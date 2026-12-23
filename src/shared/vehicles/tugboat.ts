import { roundedBox } from './railParts.ts';
import type { VehicleDef } from './types.ts';

/** Small, round and strong: a wheelhouse, a funnel, and tires all along its side. */
export const tugboat: VehicleDef = {
  id: 'tugboat',
  name: 'Tugboat',
  color: '#e8443a',
  pageIndex: 19,
  boat: { waterline: 100, prow: { from: 140, width: 0.5 } },
  body:
    'M10 66 Q8 60 14 60 L140 60 C168 60 190 56 212 48 Q221 46 221 55 C220 76 210 94 196 104 ' +
    'Q190 109 180 109 L36 109 Q22 109 18 97 Z',
  windows: [],
  details: [
    'M14 72 L140 72 Q180 71 218 62',
    ...[40, 74, 108].map(
      (x) =>
        `M${x - 11} 82 a11 11 0 1 0 22 0 a11 11 0 1 0 -22 0 Z M${x - 5} 82 a5 5 0 1 0 10 0 a5 5 0 1 0 -10 0 Z`,
    ),
  ],
  accents: [
    { path: roundedBox(92, 24, 110, 42, 4), color: '#a9e4ff' },
    { path: roundedBox(118, 24, 136, 42, 4), color: '#a9e4ff' },
  ],
  props: [
    { path: roundedBox(82, 16, 142, 64, 4), width: 48, color: '#fff2d6' },
    { path: roundedBox(74, 9, 151, 18, 4), width: 58, color: '#2f7fe0' },
    // Funnel with a band
    { path: roundedBox(42, 20, 66, 64, 2), shape: 'round', color: '#ffc93c' },
    { path: roundedBox(40, 12, 68, 24, 3), shape: 'round', color: '#3d4150' },
    // Mast with a lamp
    { path: roundedBox(110, 2, 114, 12, 1), shape: 'round', color: '#3d4150' },
  ],
  face: { y: 67, radius: 11, z: 14 },
  wheels: [],
  width: 86,
  taper: -0.12,
  worldLength: 3.3,
  sound: 'toot',
  livery: true,
};
