import { smoothstep, TO_CAMERA } from './common.ts';
import { sculpt } from './sculpt.ts';
import type { Part, Stage } from './stage.ts';

const COLORS = [0xf2545b, 0xff9f43, 0xffe14d, 0x4cd97b, 0x4aa8ff, 0xa66bff];
const LIFE = 4;

/** An arc of toy colors that grows, stays a moment and shrinks. */
export class Rainbow {
  private readonly part: Part;
  private age = LIFE;

  constructor(stage: Stage, radius: number, width: number) {
    const s = sculpt();
    const band = width / COLORS.length;
    COLORS.forEach((c, i) =>
      s.ring(radius - i * band, band * 0.6, c, 0, 0, 0, undefined, 18, Math.PI),
    );
    this.part = stage.part(s).turn(0, TO_CAMERA, 0);
    this.part.tint(0xffffff, 1.15);
    this.part.visible = false;
  }

  show(x: number, y: number, z: number): void {
    // Tapped again while it is there: it simply stays longer.
    this.age = this.age < LIFE ? Math.min(this.age, 0.4) : 0;
    this.part.at(x, y, z);
    this.part.visible = true;
  }

  update(dt: number): void {
    if (this.age >= LIFE) return;
    this.age += dt;
    const t = Math.min(1, this.age / 0.4);
    const pop = t * (1 + 0.4 * Math.sin(t * Math.PI));
    this.part.scale(Math.max(0.001, pop * smoothstep((LIFE - this.age) / 0.5)));
    if (this.age >= LIFE) this.part.visible = false;
  }
}
