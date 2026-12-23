import type { VehicleDef } from './types.ts';

/** A combine harvester: it eats the corn in front, and the grain comes out of the pipe. */
export const combine: VehicleDef = {
  id: 'combine',
  name: 'Combine harvester',
  color: '#3f9fe0',
  pageIndex: 29,
  body:
    'M12 44 Q12 36 20 36 L102 36 L105 20 Q107 12 115 12 L144 12 Q152 12 154 20 L163 52 L168 60 ' +
    'L168 76 Q168 84 160 84 L36 84 Q24 84 18 72 L12 58 Z',
  windows: [
    'M116 21 L124 21 L124 52 L112 52 L112 24 Q112 21 116 21 Z',
    'M130 21 L143 21 Q146 21 147 24 L154 48 Q155 52 151 52 L130 52 Z',
  ],
  details: [
    'M22 46 L92 46 L92 72 L30 72 Z',
    'M32 53 L82 53 M34 59 L82 59 M36 65 L82 65',
    'M102 38 L102 82',
    'M108 60 L158 60',
    // Teeth and spokes of the reel
    'M205 68 L205 98 M190 83 L220 83 M194.5 72.5 L215.5 93.5 M215.5 72.5 L194.5 93.5',
  ],
  props: [
    // Grain tank
    {
      path: 'M26 38 L20 22 Q19 18 24 18 L94 18 Q99 18 98 22 L92 38 Z',
      width: 42,
      color: '#ffd23f',
      bevel: 2,
    },
    // Pipe
    {
      path: 'M88 14 L20 5 Q8 4 7 14 L7 24 L15 24 L15 17 Q15 14 19 14 L86 23 Q91 23 92 19 Q92 15 88 14 Z',
      width: 8,
      z: [22],
      color: '#ff8a3c',
      bevel: 2,
    },
    // Feeds what is cut to the inside
    {
      path: 'M156 68 L164 64 L196 88 L196 102 L184 104 L156 82 Z',
      width: 24,
      color: '#5b5f6e',
      bevel: 1.5,
    },
    // The table with its points
    {
      path: 'M184 80 L190 80 L193 99 L217 101 L227 106 L217 109 L188 109 Q184 109 184 104 Z',
      width: 66,
      color: '#f2545b',
      bevel: 1.5,
    },
    // Reel
    {
      path: 'M189 83 a16 16 0 0 1 32 0 a16 16 0 0 1 -32 0 Z',
      width: 60,
      color: '#ffd23f',
      bevel: 1,
      page: 'front',
    },
    {
      path: 'M119 13 L119 7 Q119 3 123 3 L129 3 Q133 3 133 7 L133 13 Z',
      shape: 'round',
      color: '#ff7a1a',
      lamp: true,
    },
  ],
  face: { y: 66, radius: 9, z: 18 },
  wheels: [
    { x: 134, y: 86, radius: 24, width: 14, outset: 7.4 },
    { x: 48, y: 94, radius: 16, width: 11, outset: 7 },
  ],
  arches: false,
  width: 54,
  taper: 0.06,
  worldLength: 3.3,
  sound: 'tractor',
};
