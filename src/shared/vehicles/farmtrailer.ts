import type { VehicleDef } from './types.ts';

/** A small tractor in front of a trailer with two bales of straw. */
export const farmtrailer: VehicleDef = {
  id: 'farmtrailer',
  name: 'Tractor with trailer',
  color: '#f2545b',
  pageIndex: 28,
  body:
    'M8 58 Q8 53 13 53 L94 53 Q99 53 99 58 L99 77 L118 77 L118 56 L122 26 Q123 20 129 20 L158 20 ' +
    'Q164 20 166 26 L172 51 L206 53 Q221 54 222 67 L222 80 Q222 88 214 88 L122 88 Q117 88 117 84 ' +
    'L99 84 Q99 88 94 88 L13 88 Q8 88 8 83 Z',
  windows: [
    'M131 29 L142 29 L142 50 L129 50 Z',
    'M147 29 L156 29 Q159 29 160 32 L164 50 L147 50 Z',
  ],
  details: [
    // Planks
    'M14 64 L93 64 M14 75 L93 75 M34 55 L34 86 M73 55 L73 86',
    'M182 62 L204 62 M182 68 L204 68 M182 74 L204 74',
    'M176 54 L176 86',
    // Rolled up straw
    'M30 38 m0 0 a4 4 0 0 1 8 0 a8 8 0 0 1 -16 0 a11 11 0 0 1 16 -9',
    'M71 38 m0 0 a4 4 0 0 1 8 0 a8 8 0 0 1 -16 0 a11 11 0 0 1 16 -9',
  ],
  props: [
    // Bales
    {
      path: 'M14 38 a19 19 0 0 1 38 0 a19 19 0 0 1 -38 0 Z M55 38 a19 19 0 0 1 38 0 a19 19 0 0 1 -38 0 Z',
      width: 36,
      color: '#f5cf57',
      bevel: 0,
    },
    // Mudguard
    {
      path:
        'M117 86 A26 26 0 0 1 169 86 Q169 89 165 89 Q162 89 162 86 A19 19 0 0 0 124 86 Q124 89 121 89 ' +
        'Q117 89 117 86 Z',
      width: 11,
      z: [-26, 26],
      color: '#ffffff',
      bevel: 0,
      page: 'front',
    },
    // Roof
    {
      path: 'M121 18 L167 18 Q171 18 171 21 Q171 25 167 25 L121 25 Q117 25 117 21 Q117 18 121 18 Z',
      width: 48,
      color: '#ffffff',
      bevel: 1.5,
      page: 'front',
    },
    // Exhaust
    {
      path: 'M187 57 L187 29 Q187 26 190 26 L194 26 Q197 26 197 29 L197 57 Z',
      shape: 'round',
      color: '#8d93a3',
    },
  ],
  face: { y: 67, radius: 8, z: 12 },
  wheels: [
    { x: 54, y: 95, radius: 15, width: 11, outset: 8 },
    { x: 143, y: 87, radius: 23, width: 12, outset: 11 },
    { x: 203, y: 96, radius: 14, width: 10, outset: 9 },
  ],
  arches: false,
  bed: { from: 12, to: 95, depth: 14 },
  width: 44,
  taper: 0.05,
  worldLength: 3.4,
  sound: 'tractor',
};
