const SPEED = 1.1;
const PUSH = 0.5;

/** To and fro over a stretch of track, with long rests: pure maths. */
export class Shuttle {
  /** Distance from the near end of the stretch. */
  at = 0;
  speed = 0;
  private way: 1 | -1 = -1;

  constructor(
    /** May change on the way; it then drives back if it has gone too far. */
    public reach: number,
    private readonly pause = 9,
    private rest = 4,
  ) {}

  /** Sets off right away, or turns the rest of this trip into a short one. */
  go(): void {
    this.rest = Math.min(this.rest, 0.4);
  }

  /** Starts all over at the near end. */
  reset(rest: number): void {
    this.at = 0;
    this.speed = 0;
    this.way = -1;
    this.rest = rest;
  }

  update(dt: number): void {
    for (let left = Math.min(dt, 5); left > 1e-9; left -= 0.05) this.step(Math.min(0.05, left));
  }

  private step(dt: number): void {
    if (this.at > this.reach) {
      this.at = Math.max(this.reach, this.at - SPEED * dt);
      this.speed = 0;
      return;
    }
    if (this.reach < 0.5) return;
    if (this.rest > 0) {
      this.rest -= dt;
      if (this.rest <= 0) this.way = this.way > 0 ? -1 : 1;
      return;
    }
    const room = this.way > 0 ? this.reach - this.at : this.at;
    const safe = -PUSH * dt + Math.sqrt((PUSH * dt) ** 2 + 2 * PUSH * Math.max(0, room));
    this.speed = Math.min(SPEED, safe, this.speed + PUSH * dt);
    const step = Math.min(room, this.speed * dt);
    this.at += this.way * step;
    if (room - step < 0.004) {
      this.at = this.way > 0 ? this.reach : 0;
      this.speed = 0;
      this.rest = this.pause;
    }
  }
}
