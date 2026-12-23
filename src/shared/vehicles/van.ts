import type { VehicleDef } from './types.ts';

/** A delivery van with a big plain side to color. */
export const van: VehicleDef = {
  id: 'van',
  name: 'Van',
  color: '#2fbfae',
  pageIndex: 1,
  body:
    'M20 98 Q10 98 10 88 L10 24 Q10 10 24 10 L140 10 C158 10 166 20 184 49 ' +
    'C208 51 220 58 220 74 L220 88 Q220 98 210 98 Z',
  windows: [
    'M128 20 L140 20 Q149 20 154 28 L166 46 Q168 51 162 51 L128 51 Q124 51 124 47 L124 24 Q124 20 128 20 Z',
  ],
  details: [
    // Sliding door with its rail, front door handle
    'M80 20 L108 20 Q114 20 114 26 L114 84 Q114 90 108 90 L86 90 Q80 90 80 84 Z',
    'M88 50 L88 62',
    'M22 32 L80 32',
    'M128 62 L140 62',
    // Headlight, tail light and bumpers
    'M199 69 A6.5 6.5 0 1 0 212 69 A6.5 6.5 0 1 0 199 69 Z',
    'M10 48 L16 48 Q19 48 19 51 L19 65 Q19 68 16 68 L10 68',
    'M220 83 L206 83',
    'M10 83 L25 83',
  ],
  wheels: [
    { x: 52, y: 93, radius: 20 },
    { x: 180, y: 93, radius: 20 },
  ],
  width: 86,
  taper: 0.12,
  worldLength: 2.3,
  sound: 'honk',
};
