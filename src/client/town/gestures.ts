import type { FlatPoint } from './layoutTypes.ts';
import type { View } from './view.ts';

/** A finger may wobble this many CSS pixels and still be tapping. */
const SLOP = 12;
/** Momentum after a flick dies out with this time constant, in seconds. */
const GLIDE = 0.32;
/** The camera only moves by itself when nobody has touched the town for this long. */
const IDLE_MS = 1500;

interface Finger {
  startX: number;
  startY: number;
  x: number;
  y: number;
  moved: boolean;
}

/**
 * Turns touches into panning, pinching and taps. Every finger taps on its own, so a toddler can
 * hammer with both hands. A tap counts on release, and only if the finger stayed in place.
 */
export class Gestures {
  private readonly fingers = new Map<number, Finger>();
  private velocity = { x: 0, y: 0 };
  private lastMove = 0;
  private lastTouch = -Infinity;
  private follow: { where: () => FlatPoint | null; seconds: number; scale: number } | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly view: View,
    private readonly onTap: (x: number, y: number) => void,
    signal: AbortSignal,
  ) {
    const options = { signal, passive: false };
    canvas.addEventListener('pointerdown', this.down, options);
    canvas.addEventListener('pointermove', this.move, options);
    canvas.addEventListener('pointerup', this.up, options);
    canvas.addEventListener('pointercancel', this.cancel, options);
    canvas.addEventListener('wheel', this.wheel, options);
  }

  /** Whether anyone has touched the town yet. */
  get used(): boolean {
    return this.lastTouch > -Infinity;
  }

  /** Travel along with something until someone drags the town away. */
  travel(where: () => FlatPoint | null, seconds = Infinity): void {
    this.velocity = { x: 0, y: 0 };
    this.follow = { where, seconds, scale: Math.max(this.view.scale, this.view.comfortableScale) };
  }

  /** Glide to something and stay with it for a while, unless someone is playing. */
  watch(where: () => FlatPoint | null, seconds: number): void {
    if (this.fingers.size > 0 || performance.now() - this.lastTouch < IDLE_MS) return;
    this.travel(where, seconds);
  }

  /** Forget all fingers, e.g. when something else covers the town. */
  reset(): void {
    this.fingers.clear();
    this.velocity = { x: 0, y: 0 };
  }

  update(dt: number): void {
    const { view, follow } = this;
    if (follow) {
      follow.seconds -= dt;
      const goal = follow.where();
      if (!goal || follow.seconds <= 0) {
        this.follow = null;
        return;
      }
      const ease = 1 - Math.exp(-dt * 3.5);
      view.zoom((follow.scale / view.scale) ** ease, view.width / 2, view.height / 2);
      const { x, z } = view.target;
      view.lookAt({ x: x + (goal.x - x) * ease, z: z + (goal.z - z) * ease });
      return;
    }
    if (this.fingers.size > 0) return;
    const { velocity } = this;
    if (Math.hypot(velocity.x, velocity.y) < 5) return;
    view.pan(velocity.x * dt, velocity.y * dt);
    const slower = Math.exp(-dt / GLIDE);
    velocity.x *= slower;
    velocity.y *= slower;
  }

  private position(event: PointerEvent | WheelEvent): { x: number; y: number } {
    const box = this.canvas.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  }

  private readonly down = (event: PointerEvent): void => {
    event.preventDefault();
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    try {
      this.canvas.setPointerCapture(event.pointerId);
    } catch {
      // The pointer is already gone.
    }
    const { x, y } = this.position(event);
    this.fingers.set(event.pointerId, { startX: x, startY: y, x, y, moved: false });
    this.velocity = { x: 0, y: 0 };
    this.lastTouch = performance.now();
  };

  private readonly move = (event: PointerEvent): void => {
    const finger = this.fingers.get(event.pointerId);
    if (!finger) return;
    const { x, y } = this.position(event);
    const now = performance.now();
    this.lastTouch = now;
    if (!finger.moved) {
      if (Math.hypot(x - finger.startX, y - finger.startY) < SLOP) return;
      finger.moved = true;
      // Start from here, so that the town does not jump by the slop.
      finger.x = x;
      finger.y = y;
      this.lastMove = now;
      return;
    }

    // Two fingers pinch; any others are resting palms.
    const [a, b] = [...this.fingers.values()];
    if (a && b && (finger === a || finger === b)) {
      const other = finger === a ? b : a;
      const before = Math.hypot(finger.x - other.x, finger.y - other.y);
      const after = Math.hypot(x - other.x, y - other.y);
      // Moving the middle between the fingers pans by half of what this finger moved.
      this.view.pan((x - finger.x) / 2, (y - finger.y) / 2);
      if (before > 20 && after > 20) {
        this.view.zoom(after / before, (x + other.x) / 2, (y + other.y) / 2);
        // Zooming in on a train while travelling with it is fine.
        if (this.follow) this.follow.scale = this.view.scale;
      }
      other.moved = true;
      this.velocity = { x: 0, y: 0 };
    } else if (this.fingers.size === 1) {
      this.follow = null;
      const dx = x - finger.x;
      const dy = y - finger.y;
      this.view.pan(dx, dy);
      const dt = Math.max(0.001, (now - this.lastMove) / 1000);
      const blend = Math.min(1, dt / 0.05);
      this.velocity.x += (dx / dt - this.velocity.x) * blend;
      this.velocity.y += (dy / dt - this.velocity.y) * blend;
    }
    this.lastMove = now;
    finger.x = x;
    finger.y = y;
  };

  private readonly up = (event: PointerEvent): void => {
    const finger = this.fingers.get(event.pointerId);
    if (!finger) return;
    this.fingers.delete(event.pointerId);
    const now = performance.now();
    this.lastTouch = now;
    // The finger rested before it was lifted, so this was no flick.
    if (now - this.lastMove > 60) this.velocity = { x: 0, y: 0 };
    if (!finger.moved) this.onTap(finger.startX, finger.startY);
  };

  private readonly cancel = (event: PointerEvent): void => {
    this.fingers.delete(event.pointerId);
    this.velocity = { x: 0, y: 0 };
  };

  private readonly wheel = (event: WheelEvent): void => {
    event.preventDefault();
    this.follow = null;
    this.lastTouch = performance.now();
    const { x, y } = this.position(event);
    this.view.zoom(Math.exp(-event.deltaY * (event.ctrlKey ? 0.01 : 0.0015)), x, y);
  };
}
