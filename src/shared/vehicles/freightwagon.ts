import { buffers, roundedBox } from './railParts.ts';
import type { VehicleDef } from './types.ts';

const ball = (x: number, y: number, r: number) =>
  `M${x - r} ${y} A${r} ${r} 0 1 0 ${x + r} ${y} A${r} ${r} 0 1 0 ${x - r} ${y} Z`;

/** An open wagon full of toys: balls, blocks and a gift. */
export const freightwagon: VehicleDef = {
  id: 'freightwagon',
  name: 'Freight wagon',
  color: '#8f6ad8',
  pageIndex: 14,
  rail: { role: 'wagon', line: 'railway' },
  body: roundedBox(11, 56, 219, 86, 3),
  windows: [],
  details: ['M63 56 L63 86', 'M115 56 L115 86', 'M167 56 L167 86'],
  props: [
    { path: ball(42, 40, 22), shape: 'round', color: '#ff5b4d' },
    // Two blocks with a roof on top
    { path: roundedBox(68, 35, 104, 71, 2), width: 38, color: '#3d9bf0' },
    {
      path: 'M86 5 Q88 5 89 7 L105 33 Q106 36 103 36 L69 36 Q66 36 67 33 L83 7 Q84 5 86 5 Z',
      width: 34,
      color: '#54c06a',
    },
    // Gift with a ribbon and a bow
    {
      path: 'M134 19 Q120 20 118 12 Q118 4 126 6 Q132 8 136 15 Q140 8 146 6 Q154 4 154 12 Q152 20 138 19 Z',
      width: 9,
      color: '#ffd23f',
    },
    { path: roundedBox(112, 18, 160, 71, 2), width: 48, color: '#ff8cc0' },
    { path: 'M131 17 L141 17 L141 71 L131 71 Z', width: 50, color: '#ffd23f', bevel: 0 },
    { path: ball(188, 38, 20), shape: 'round', color: '#ffab2e' },
    {
      path: 'M16 82 L214 82 L214 92 L16 92 Z',
      width: 46,
      color: '#3f4350',
      bevel: 0,
      page: 'none',
    },
    buffers(4, 226, 80.7),
  ],
  bed: { from: 18, to: 212, depth: 1.5 },
  wheels: [52, 178].map((x) => ({ x, y: 97, radius: 14, width: 7, outset: 1 })),
  arches: false,
  wheelColor: '#ffc93c',
  width: 70,
  taper: 0,
  worldLength: 2.2,
  sound: 'whistle',
  livery: true,
};
