import type { VehicleDef } from './types.ts';

/** A round nose, a cab and big wheels at the back. */
export const tractor: VehicleDef = {
  id: 'tractor',
  name: 'Tractor',
  color: '#46b35a',
  pageIndex: 27,
  body:
    'M36 52 Q36 46 42 45 L45 15 Q46 9 52 9 L96 9 Q102 9 104 15 L113 44 L172 46 Q190 47 192 62 ' +
    'L192 78 Q192 86 184 86 L44 86 Q36 86 36 78 Z',
  windows: ['M54 18 L71 18 L71 43 L52 43 Z', 'M77 18 L94 18 Q97 18 98 21 L104 43 L77 43 Z'],
  details: [
    // Slots of the engine
    'M126 56 L160 56 M126 63 L160 63 M126 70 L160 70',
    'M118 48 L118 84',
    'M176 49 L176 84',
  ],
  props: [
    // Mudguard over the big wheel
    {
      path:
        'M34 78 A35 35 0 0 1 104 78 Q104 82 99 82 Q95 82 95 78 A26 26 0 0 0 43 78 Q43 82 39 82 ' +
        'Q34 82 34 78 Z',
      width: 15,
      z: [-28, 28],
      color: '#ffd23f',
      bevel: 1.5,
      page: 'front',
    },
    // Roof
    {
      path: 'M42 8 L106 8 Q111 8 111 12 Q111 15 106 15 L42 15 Q37 15 37 12 Q37 8 42 8 Z',
      width: 50,
      color: '#ffd23f',
      bevel: 2,
      page: 'front',
    },
    // Exhaust
    {
      path: 'M137 50 L137 16 Q137 12 141 12 L146 12 Q150 12 150 16 L150 50 Z',
      shape: 'round',
      color: '#8d93a3',
    },
    {
      path: 'M58 10 L58 5 Q58 1 62 1 L69 1 Q73 1 73 5 L73 10 Z',
      shape: 'round',
      color: '#ff7a1a',
      lamp: true,
    },
  ],
  face: { y: 62, radius: 9, z: 12 },
  wheels: [
    { x: 69, y: 80, radius: 30, width: 17, outset: 17 },
    { x: 168, y: 92, radius: 18, width: 13, outset: 13 },
  ],
  arches: false,
  width: 42,
  taper: 0.05,
  worldLength: 2.2,
  sound: 'tractor',
};
