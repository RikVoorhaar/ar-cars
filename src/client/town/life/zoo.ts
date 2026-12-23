import type { Actor, World } from './common.ts';

export function createZoo(_world: World): Actor {
  return { update() {} };
}
