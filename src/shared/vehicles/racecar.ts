import type { VehicleDef } from './types.ts';

/** A low wedge with a big wing at the back and a number on its side. */
export const racecar: VehicleDef = {
  id: 'racecar',
  name: 'Race car',
  color: '#3d8bf2',
  pageIndex: 8,
  body:
    'M16 98 Q7 98 7 89 L7 68 Q7 58 17 57 L62 54 C76 40 88 35 104 35 L114 35 C130 35 142 44 154 58 ' +
    'C188 61 226 66 226 84 L226 90 Q226 98 218 98 Z',
  windows: [
    'M104 43 L112 43 C124 43 131 48 139 56 Q141 60 136 60 L88 60 Q82 60 86 55 C92 47 97 43 104 43 Z',
  ],
  details: [
    // Air intake, lights, stripe along the bottom
    'M70 66 L82 66 L78 76 L72 76 Z',
    'M202 74 Q213 74 218 82 L206 82 Q200 80 202 74 Z',
    'M7 66 L12 66 Q15 66 15 69 L15 74 Q15 77 12 77 L7 77',
    'M226 90 L202 90',
    'M7 88 L24 88',
  ],
  accents: [
    { path: 'M97 79 A15 15 0 1 0 127 79 A15 15 0 1 0 97 79 Z', color: '#ffffff' },
    { path: 'M107 74 L113 69 L116 69 L116 89 L111 89 L111 75.5 L109.5 77 Z', color: '#ff6b5e' },
  ],
  props: [
    // Wing on two struts
    {
      path: 'M8 25 L48 30 Q51 31 51 34 Q51 38 47 37.5 L8 34 Q4 33 4 29 Q4 25 8 25 Z',
      width: 88,
      color: '#ffc93c',
      bevel: 2,
    },
    {
      path: 'M20 33 L36 34 L42 59 L24 60 Z',
      width: 7,
      z: [-26, 26],
      color: '#ffc93c',
      bevel: 1,
    },
  ],
  wheels: [
    { x: 48, y: 92, radius: 21, width: 24, outset: 4 },
    { x: 176, y: 92, radius: 21, width: 22, outset: 4 },
  ],
  width: 96,
  worldLength: 2.2,
  sound: 'honk',
};
