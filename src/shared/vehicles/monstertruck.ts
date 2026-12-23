import type { VehicleDef } from './types.ts';

/** A small truck high up on enormous wheels. */
export const monstertruck: VehicleDef = {
  id: 'monstertruck',
  name: 'Monster truck',
  color: '#a062ea',
  pageIndex: 7,
  body:
    'M20 72 Q10 72 10 62 L10 41 Q10 33 18 33 L74 33 L82 17 Q86 10 95 10 L127 10 Q136 10 141 17 L154 36 ' +
    'C198 37 220 41 220 54 L220 62 Q220 72 210 72 Z',
  windows: [
    'M97 18 L126 18 Q131 18 134 22 L142 33 Q144 37 139 37 L90 37 Q85 37 87 33 L92 21 Q94 18 97 18 Z',
  ],
  details: [
    'M205 53 A5 5 0 1 0 215 53 A5 5 0 1 0 205 53 Z',
    'M10 50 L14 50 Q17 50 17 53 L17 58 Q17 61 14 61 L10 61',
    'M10 42 L72 42',
  ],
  accents: [
    // Big star on the door
    {
      path:
        'M115 40 L118.8 48.8 L128.3 49.7 L121.2 56 L123.2 65.3 L115 60.4 L106.8 65.3 L108.8 56 ' +
        'L101.7 49.7 L111.2 48.8 Z',
      color: '#ffd24a',
    },
  ],
  props: [
    // Row of lamps on the roof
    {
      path: 'M99 12 L99 6 Q99 2 103 2 L112 2 Q116 2 116 6 L116 12 Z',
      width: 11,
      z: [-16, 0, 16],
      color: '#ffd94a',
    },
    // Chassis
    {
      path: 'M44 70 L186 70 L180 84 L50 84 Z',
      width: 26,
      color: '#3a3d49',
      bevel: 0,
      page: 'none',
    },
  ],
  bed: { from: 18, to: 66, depth: 11 },
  wheels: [
    { x: 56, y: 83, radius: 31, width: 25, outset: 13 },
    { x: 174, y: 83, radius: 31, width: 25, outset: 13 },
  ],
  width: 68,
  worldLength: 2.3,
  sound: 'honk',
};
