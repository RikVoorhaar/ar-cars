import type { FrameScan } from './detect.ts';

/** How long the page must be held still. */
const HOLD_MS = 450;
const MIN_FRAMES = 4;
/** Frames without a detection that are forgiven: autofocus and shaky hands cause short dropouts. */
const MAX_GAP_MS = 300;
/** Largest corner movement between frames 33 ms apart, as a fraction of the page's diagonal. */
const MAX_MOVE = 0.012;
/** Accepted edge width in page millimetres, relaxed when nothing sharper comes along. */
const SHARP_ENOUGH: readonly [afterMs: number, blur: number][] = [
  [HOLD_MS, 0.8],
  [1200, 1.4],
  [2500, Infinity],
];

export interface CaptureStep {
  /** 0..1 */
  steadiness: number;
  /** This is the sharpest frame so far: keep it. */
  keep: boolean;
  /** Take the kept frame now. */
  capture: boolean;
}

/** Decides from successive frames when to capture and which frame to use. */
export class CaptureGate {
  #start = 0;
  #last = 0;
  #frames = 0;
  #bestBlur = Infinity;
  #previous: FrameScan['detection'] = null;

  reset(): void {
    this.#previous = null;
    this.#frames = 0;
  }

  /** `time` in milliseconds. */
  update({ detection, blur }: FrameScan, time: number): CaptureStep {
    const previous = this.#previous;
    if (!detection) {
      if (previous && time - this.#last > MAX_GAP_MS) this.reset();
      return { steadiness: this.#steadiness(time), keep: false, capture: false };
    }

    const dt = time - this.#last;
    let held = previous !== null && dt <= MAX_GAP_MS && previous.vehicle === detection.vehicle;
    if (held) {
      const at = detection.corners;
      const diagonal = Math.hypot(at[0]!.x - at[10]!.x, at[0]!.y - at[10]!.y);
      const moved = Math.max(
        ...at.map((p, i) =>
          Math.hypot(p.x - previous!.corners[i]!.x, p.y - previous!.corners[i]!.y),
        ),
      );
      held = moved / diagonal < MAX_MOVE * Math.min(3, Math.max(1, dt / 33));
    }
    if (!held) {
      this.#start = time;
      this.#frames = 0;
      this.#bestBlur = Infinity;
    }
    this.#previous = detection;
    this.#last = time;
    this.#frames++;

    const keep = this.#frames === 1 || blur < this.#bestBlur * 0.98;
    if (keep) this.#bestBlur = blur;
    const elapsed = time - this.#start;
    const capture =
      this.#frames >= MIN_FRAMES &&
      SHARP_ENOUGH.some(([after, limit]) => elapsed >= after && this.#bestBlur <= limit);
    return { steadiness: capture ? 1 : this.#steadiness(time), keep, capture };
  }

  #steadiness(time: number): number {
    if (!this.#previous) return 0;
    return Math.min(0.95, Math.max(0, (time - this.#start) / HOLD_MS), this.#frames / MIN_FRAMES);
  }
}
