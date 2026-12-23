import type { World } from './common.ts';

/** How long one that was woken up stays awake, in seconds. */
const AWAKE = 9;

/**
 * Whether an animal sleeps: most do at night, each going to bed at its own moment, until somebody
 * taps them.
 */
export class Sleep {
  asleep = false;
  private awake = 0;
  private breath: number;
  private readonly bedtime: number;

  constructor(
    private readonly world: World,
    private readonly never = false,
  ) {
    // Not from the random numbers of the world: everything else keeps its place.
    const luck = (count++ * 0.61803) % 1;
    this.bedtime = 0.5 + luck * 0.35;
    this.breath = luck * 3;
    if (luck > 0.86) this.never = true;
  }

  wake(): void {
    this.awake = AWAKE;
    this.asleep = false;
  }

  /** `at` gives the place above its head, for the letters. */
  update(dt: number, at: () => { x: number; y: number; z: number }): boolean {
    if (this.awake > 0) this.awake -= dt;
    this.asleep = !this.never && this.awake <= 0 && this.world.mood.dark > this.bedtime;
    if (!this.asleep) return false;
    this.breath -= dt;
    if (this.breath < 0) {
      this.breath = 2.8;
      const { x, y, z } = at();
      this.world.bits.zzz(x, y, z);
    }
    return true;
  }
}
let count = 0;
