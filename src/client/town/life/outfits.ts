import * as THREE from 'three';
import { BRIGHT, smoothstep, type World } from './common.ts';
import type { Look } from './person.ts';
import { sculpt } from './sculpt.ts';
import type { Part } from './stage.ts';

/** What people wear for the weather. Everything belongs on the body of a person. */
const nth = <T>(items: readonly T[], i: number) => items[i % items.length]!;

/** Some wear a sun hat in summer; in winter everyone has a warm hat and a scarf. */
export function dress(world: World, body: Part, look: Look): void {
  if (!world.during) return;
  const r = look.kid ? 0.24 : 0.2;
  const head = 0.555 + r * 0.92;
  const luck = (look.top ^ (look.hair >> 3) ^ look.skin) >>> 0;
  const color = nth(BRIGHT, luck % 97);
  const other = nth(BRIGHT, (luck % 97) + 3);

  const warm = sculpt();
  // The scarf, with one end hanging down.
  warm.tube(0.125, 0.14, 0.09, other, 0, 0.575, 0.01, undefined, 8);
  warm.box(0.075, 0.2, 0.04, other, 0.07, 0.48, 0.13, [-0.25, 0, 0.1]);
  if (look.hat !== 'helmet') {
    const hat = sculpt()
      .dome(r * 1.27, color, 0, r * 0.22, -r * 0.05, 0.47, [-0.4, 0, 0], 9)
      .tube(r * 1.29, r * 1.31, r * 0.3, 0xffffff, 0, r * 0.3, -r * 0.1, [-0.4, 0, 0], 9, true)
      .ball(r * 0.33, 0xffffff, 0, r * 1.4, -r * 0.62, undefined, 5);
    warm.attach(hat, 0, head, 0, [-0.42, 0, 0]);
  }
  world.during('winter').stage.part(warm, { parent: body });

  if (look.hat !== 'none' || luck % 5 < 2) return;
  const sun = sculpt()
    .tube(r * 1.65, r * 1.75, r * 0.1, 0xffe08a, 0, r * 0.52, -r * 0.3, [-0.5, 0, 0], 10)
    .dome(r * 1.16, 0xffe08a, 0, r * 0.5, -r * 0.3, 0.5, [-0.5, 0, 0])
    .tube(r * 1.2, r * 1.2, r * 0.2, color, 0, r * 0.62, -r * 0.35, [-0.5, 0, 0], 8, true);
  world
    .during('summer')
    .stage.part(sculpt().attach(sun, 0, head, 0, [-0.42, 0, 0]), { parent: body });
}

/** Opens when it rains. Returns whether it is up. */
export function umbrella(world: World, body: Part, seed: number): (time: number) => boolean {
  const s = sculpt().bar([0, 0, 0], [0, 0.85, 0], 0.014, 0x5b6170, 4);
  const colors = [nth(BRIGHT, seed * 3), seed % 2 ? 0xffffff : nth(BRIGHT, seed * 3 + 2)];
  for (let i = 0; i < 8; i++)
    s.add(
      new THREE.ConeGeometry(0.4, 0.2, 1, 1, true, (i / 8) * Math.PI * 2, Math.PI / 4),
      colors[i % 2]!,
      0,
      0.82,
      0,
    );
  const part = world.stage.part(s, { parent: body }).at(0.17, 0.42, 0.06).turn(-0.1, 0, -0.06);
  part.visible = false;
  return (time) => {
    const { rain } = world.mood.weather;
    const open = smoothstep((rain - 0.1) * 3);
    part.visible = open > 0.02;
    if (!part.visible) return false;
    part.sx = part.sz = Math.max(0.12, open);
    part.rz = -0.06 + Math.sin(time * 1.7 + seed) * 0.03;
    return true;
  };
}
