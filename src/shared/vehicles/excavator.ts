import type { VehicleDef } from './types.ts';

/** A digger on tracks, with its arm stretched out in front. */
export const excavator: VehicleDef = {
  id: 'excavator',
  name: 'Excavator',
  color: '#ffcf33',
  pageIndex: 26,
  body:
    'M14 44 Q14 38 20 38 L64 38 L64 15 Q64 8 71 8 L104 8 Q112 8 115 15 L126 44 L136 50 Q140 53 140 60 ' +
    'L140 73 Q140 81 132 81 L24 81 Q14 81 14 71 Z',
  windows: [
    'M76 17 L101 17 Q105 17 107 21 L115 42 Q116 47 111 47 L76 47 Q72 47 72 43 L72 21 Q72 17 76 17 Z',
  ],
  details: [
    // Engine with slots
    'M24 48 L56 48 L56 70 L24 70 Z M30 54 L50 54 M30 59 L50 59 M30 64 L50 64',
    'M66 38 L66 74',
    'M72 54 L112 54 M76 60 L86 60',
    // The tracks have ridges
    'M20 84 L20 88 M36 82 L36 86 M54 82 L54 86 M72 82 L72 86 M90 82 L90 86 M108 82 L108 86 M126 82 L126 86',
  ],
  props: [
    // Tracks
    {
      path: 'M27 82 L127 82 Q143 82 143 96 Q143 110 127 110 L27 110 Q11 110 11 96 Q11 82 27 82 Z',
      width: 15,
      z: [-24, 24],
      color: '#5b5f6e',
      bevel: 2,
      page: 'front',
    },
    // Boom
    {
      path:
        'M112 60 L150 12 Q155 6 162 8 L196 17 Q202 19 200 25 Q198 30 192 29 L163 23 L128 68 ' +
        'Q124 72 118 69 Q109 66 112 60 Z',
      width: 11,
      color: '#ffb01f',
      bevel: 2,
    },
    // Stick
    {
      path: 'M189 14 Q196 11 200 17 L214 66 Q215 72 209 73 Q204 74 202 69 L186 22 Q185 16 189 14 Z',
      width: 9,
      color: '#ffd75e',
      bevel: 2,
    },
    // Bucket with teeth
    {
      path:
        'M203 64 L216 64 Q223 74 220 88 Q216 101 200 102 L184 100 L175 104 L177 95 L172 92 L179 88 ' +
        'Q192 88 197 80 Z',
      width: 30,
      color: '#8d93a3',
      bevel: 2,
    },
    {
      path: 'M80 10 L80 6 Q80 2 84 2 L90 2 Q94 2 94 6 L94 10 Z',
      shape: 'round',
      color: '#ff7a1a',
      lamp: true,
    },
  ],
  face: { y: 62, radius: 8, z: 19 },
  wheels: [30, 124].map((x) => ({ x, y: 96, radius: 14, width: 10, outset: 4 })),
  arches: false,
  width: 60,
  taper: 0.06,
  worldLength: 3.2,
  sound: 'digger',
};
