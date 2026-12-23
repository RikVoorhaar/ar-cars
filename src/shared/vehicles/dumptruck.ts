import type { VehicleDef } from './types.ts';

const RIBS = [32, 56, 80, 104, 128];

/** A dump truck with a deep bed full of earth. */
export const dumptruck: VehicleDef = {
  id: 'dumptruck',
  name: 'Dump truck',
  color: '#ff9a2e',
  pageIndex: 24,
  body:
    'M10 38 L140 38 L140 29 Q140 21 148 21 L190 21 Q199 21 203 29 L212 54 L219 58 Q224 61 224 68 ' +
    'L224 88 Q224 96 216 96 L28 96 Q19 96 17 88 L6 46 Q4 38 10 38 Z',
  windows: [
    'M160 31 L187 31 Q192 31 194 36 L200 50 Q201 54 196 54 L160 54 Q156 54 156 50 L156 35 Q156 31 160 31 Z',
  ],
  details: [
    // Where the bed ends and the frame begins
    'M16 76 L144 76',
    'M144 38 L144 80',
    ...RIBS.map((x) => `M${x - 4} 44 L${x + 4} 44 L${x + 4} 70 L${x - 4} 70 Z`),
    // Cab
    'M150 60 L150 80 M150 60 L201 60',
    'M160 66 L170 66',
    'M209 70 A5.5 5.5 0 1 0 220 70 A5.5 5.5 0 1 0 209 70 Z',
    // Steps
    'M110 82 L140 82 L140 90 L110 90 Z',
  ],
  props: [
    // A load of earth
    {
      path: 'M20 50 Q22 30 40 27 Q50 14 68 18 Q84 8 100 20 Q120 20 126 34 L128 50 Z',
      width: 48,
      color: '#b98352',
      bevel: 6,
    },
    // A roof over the front of the cab, which keeps the stones off
    {
      path: 'M136 26 L138 14 L184 14 Q189 14 189 18 Q189 22 184 22 L148 24 L146 34 Z',
      width: 58,
      color: '#ffd75e',
      bevel: 1.5,
    },
    {
      path: 'M160 16 L160 10 Q160 5 165 5 L171 5 Q176 5 176 10 L176 16 Z',
      shape: 'round',
      color: '#ff7a1a',
      lamp: true,
    },
  ],
  wheels: [
    { x: 46, y: 94, radius: 19 },
    { x: 87, y: 94, radius: 19 },
    { x: 186, y: 94, radius: 19 },
  ],
  bed: { from: 14, to: 134, depth: 18 },
  width: 66,
  taper: 0.05,
  worldLength: 3.1,
  sound: 'backup',
};
