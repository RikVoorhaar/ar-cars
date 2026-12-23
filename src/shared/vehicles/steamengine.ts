import { buffers, roundedBox } from './railParts.ts';
import type { VehicleDef } from './types.ts';

/** A small steam engine: a round boiler, a tall chimney and big wheels that share a rod. */
export const steamengine: VehicleDef = {
  id: 'steamengine',
  name: 'Steam engine',
  color: '#e8633a',
  pageIndex: 12,
  rail: { role: 'engine', line: 'railway' },
  // Cab, footplate and the beams that carry the buffers
  body:
    'M12 92 Q9 92 9 89 L9 23 Q9 20 12 20 L72 20 Q75 20 75 23 L75 62 L208 62 Q211 62 211 65 ' +
    'L211 89 Q211 92 208 92 L202 92 Q199 92 199 89 L199 71 L21 71 L21 89 Q21 92 18 92 Z',
  windows: [roundedBox(23, 28, 61, 50, 6)],
  details: [
    // Rings around the boiler
    'M104 23 L104 62',
    'M156 23 L156 62',
  ],
  props: [
    // Boiler and smokebox
    {
      path: 'M70 23 L176 23 L176 65 L70 65 Z',
      shape: 'barrel',
      color: '#21968c',
    },
    {
      path: 'M174 21 L203 21 Q206 21 206 24 L206 64 Q206 67 203 67 L174 67 Z',
      shape: 'barrel',
      color: '#3d4150',
    },
    {
      path: 'M204 29 L207 29 Q209 29 209 31 L209 57 Q209 59 207 59 L204 59 Z',
      shape: 'barrel',
      color: '#6b7182',
      page: 'none',
    },
    // Chimney and dome
    {
      path: 'M182 26 L184 13 L178 5 Q178 2 181 2 L199 2 Q202 2 202 5 L196 13 L198 26 Z',
      shape: 'round',
      color: '#3d4150',
    },
    {
      path: 'M117 27 L117 18 Q117 8 130 8 Q143 8 143 18 L143 27 Z',
      shape: 'round',
      color: '#ffc93c',
    },
    // Roof of the cab
    {
      path: 'M7 10 L77 10 Q82 10 82 14 L82 18 Q82 21 79 21 L5 21 Q2 21 2 18 L2 14 Q2 10 7 10 Z',
      width: 70,
      color: '#ffe3a8',
    },
    // Frame between the wheels, with a cylinder on each side
    {
      path: 'M15 68 L205 68 L205 90 L15 90 Z',
      width: 32,
      color: '#3f4350',
      bevel: 0,
      page: 'none',
    },
    {
      path: roundedBox(167, 73, 196, 92, 2),
      shape: 'barrel',
      z: [-24, 24],
      color: '#ffc93c',
    },
    // Cowcatcher
    {
      path: 'M203 89 L211 89 L226 105 L226 107 L203 107 Z',
      width: 52,
      color: '#ffc93c',
      bevel: 1.5,
    },
    buffers(3, 220, 83),
    {
      path: roundedBox(55, 85.5, 145, 92.5, 3.4),
      width: 4,
      z: [-37, 37],
      color: '#dfe3ea',
      bevel: 0,
      crank: 7,
    },
  ],
  face: { y: 40, radius: 9.5, z: 11, x: 209 },
  wheels: [
    { x: 58, y: 91, radius: 20, width: 8, outset: 3 },
    { x: 138, y: 91, radius: 20, width: 8, outset: 3 },
  ],
  arches: false,
  wheelColor: '#e2453b',
  width: 62,
  taper: 0,
  worldLength: 2.4,
  sound: 'whistle',
  livery: true,
};
