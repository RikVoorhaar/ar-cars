import type { VehicleDef } from './types.ts';

/** An ice cream truck: a giant cone on the roof and an awning over the serving window. */
export const icecream: VehicleDef = {
  id: 'icecream',
  name: 'Ice cream truck',
  color: '#ff9ccb',
  pageIndex: 9,
  body:
    'M36 99 Q26 99 26 89 L26 55 Q26 44 37 44 L146 44 Q158 44 165 53 L177 69 Q204 71 204 84 ' +
    'L204 89 Q204 99 194 99 Z',
  windows: [
    'M150 52 Q154 52 157 56 L164 64 Q166 68 162 68 L150 68 Q146 68 146 64 L146 56 Q146 52 150 52 Z',
    'M80 60 L130 60 L130 80 L80 80 Z',
  ],
  details: [
    // Stripes of the awning
    'M88.4 50 L88 64 M96.8 50 L96.7 64 M105 50 L105 64 M113.2 50 L113.3 64 M121.6 50 L122 64',
    // Waffle pattern
    'M95 26 L107 38 M103 26 L110 33 M115 26 L103 38 M107 26 L100 33',
    // Door, lights
    'M140 52 L140 78',
    'M189 82 A5 5 0 1 0 199 82 A5 5 0 1 0 189 82 Z',
    'M26 60 L31 60 Q34 60 34 63 L34 71 Q34 74 31 74 L26 74',
  ],
  props: [
    // Cone, scoop and cherry
    { path: 'M92 21 L118 21 L107 48 L103 48 Z', shape: 'round', color: '#e39a4c' },
    {
      path: 'M105 8.5 C114 8.5 119 12 119 17 Q122 20 120 23.5 Q117 27 113 25 Q109 29 105 26 Q101 29 97 25 Q93 27 90 23.5 Q88 20 91 17 C91 12 96 8.5 105 8.5 Z',
      shape: 'round',
      color: '#fff4dc',
    },
    {
      path: 'M101.6 4.2 A3.4 3.4 0 1 0 108.4 4.2 A3.4 3.4 0 1 0 101.6 4.2 Z',
      shape: 'round',
      color: '#ee3b46',
    },
    // Awning and counter
    {
      path:
        'M82 49 L128 49 Q130 49 130.5 51 L133 63 Q133 68 127.5 68 Q122 68 122 64 Q122 68 116.5 68 ' +
        'Q113 68 113.5 64 Q113 68 109 68 Q105 68 105 64 Q105 68 101 68 Q97 68 96.5 64 Q96 68 92 68 ' +
        'Q88 68 88 64 Q88 68 82.5 68 Q77 68 77 63 L79.5 51 Q80 49 82 49 Z',
      width: 3,
      z: [-29, 29],
      flare: 6,
      bevel: 0,
      color: '#ff5f7e',
      page: 'front',
    },
    {
      path: 'M78 80 L132 80 L132 85 L78 85 Z',
      width: 8,
      z: [-31, 31],
      bevel: 0,
      color: '#ffffff',
      page: 'front',
    },
  ],
  wheels: [
    { x: 58, y: 95, radius: 18 },
    { x: 163, y: 95, radius: 18 },
  ],
  width: 62,
  taper: 0.06,
  worldLength: 2.6,
  sound: 'jingle',
};
