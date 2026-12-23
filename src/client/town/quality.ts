/** Frames slower than this are visibly less than smooth. */
const SLOW_MS = 23;
const WINDOW = 90;

/**
 * Watches the frame rate and gives up some sharpness when the device can not keep up. It does not go
 * back up later, so that the picture does not keep changing, unless lowering it made no difference:
 * in Low Power Mode an iPhone draws 30 frames per second no matter how little there is to do.
 */
export class Quality {
  level = 0;
  private frames = 0;
  private slow = 0;
  private total = 0;
  /** Average frame time before the first step down. */
  private atFirst = 0;
  private settled = false;
  private skip = 60;

  /** Highest useful pixel ratio at each level. */
  get pixelRatio(): number {
    return [2, 1.6, 1.3, 1][this.level] ?? 1;
  }

  /** At the lower levels shadows are only redrawn every other frame. */
  shadowsDue(frame: number): boolean {
    return this.level < 2 || frame % 2 === 0;
  }

  /** Loading and coming back from a pause say nothing about the speed. */
  settle(frames = 60): void {
    this.skip = Math.max(this.skip, frames);
    this.frames = this.slow = this.total = 0;
  }

  sample(ms: number): void {
    if (this.skip > 0) {
      this.skip--;
      return;
    }
    this.frames++;
    this.total += ms;
    if (ms > SLOW_MS) this.slow++;
    if (this.frames < WINDOW) return;
    const average = this.total / this.frames;
    if (this.slow > WINDOW * 0.6 && this.level < 3 && !this.settled) {
      if (this.level === 0) this.atFirst = average;
      if (this.level === 2 && average > this.atFirst * 0.9) {
        this.level = 0;
        this.settled = true;
      } else this.level++;
      this.skip = 45;
    }
    this.frames = this.slow = this.total = 0;
  }
}
