import type { VehicleDef } from './types.ts';

/** Placeholder shape; keep pageIndex 0. */
export const car: VehicleDef = {
  id: 'car',
  pageIndex: 0,
  body: 'M12 88 L12 58 Q14 50 26 48 L58 44 L82 18 Q86 14 94 14 L142 14 Q150 14 156 20 L180 46 L206 52 Q218 56 218 68 L218 88 Z',
  windows: ['M72 44 L90 24 L112 24 L112 44 Z', 'M120 44 L120 24 L142 24 L162 44 Z'],
  details: ['M116 46 L116 84'],
  wheels: [{ x: 58, y: 90, radius: 20 }, { x: 172, y: 90, radius: 20 }],
  width: 90,
  worldLength: 2,
  sound: 'honk',
};
