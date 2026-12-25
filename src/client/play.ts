import {
  LATEST_REPORT,
  MOST_SPANS,
  TOUCHING,
  type PlayHistory,
  type Span,
} from '../shared/play.ts';

/** Watching what happens after a tap is playing too, but a forgotten iPad is not. */
export const COOLDOWN = 60_000;
const SEND_EVERY = 30_000;
const STORAGE = 'ar-cars:play';

/**
 * Turns touches into time played: it runs from a touch until COOLDOWN after the last one, or until
 * the app is closed.
 */
export class PlayClock {
  private from = 0;
  private until = 0;
  private ended: Span[] = [];

  touch(now: number): void {
    // Also when the clock of the device was set back.
    if (now > this.until || now < this.from) {
      this.end();
      this.from = now;
    }
    this.until = now + COOLDOWN;
  }
  /** The app is closed, or a parent takes over. */
  stop(now: number): void {
    this.until = Math.max(this.from, Math.min(this.until, now));
  }
  /** Everything that was played since the last time this was called. */
  take(now: number): Span[] {
    const to = Math.min(this.until, now);
    if (to > this.from) {
      this.ended.push([this.from, to]);
      this.from = to;
    }
    return this.ended.splice(0);
  }
  private end(): void {
    if (this.until > this.from) this.ended.push([this.from, this.until]);
  }
}

/** Adds a span; one that goes on where the last one stopped makes that longer. */
export function append(spans: readonly Span[], [from, to]: Span): Span[] {
  const last = spans.at(-1);
  if (last && from >= last[0] && from <= last[1] + TOUCHING)
    return [...spans.slice(0, -1), [last[0], Math.max(last[1], to)]];
  return [...spans, [from, to] as const].slice(-MOST_SPANS);
}

function stored(): Span[] {
  try {
    const spans: unknown = JSON.parse(localStorage.getItem(STORAGE) ?? '[]');
    return Array.isArray(spans)
      ? spans.filter(
          (s): s is Span => Array.isArray(s) && s.length === 2 && s.every(Number.isFinite),
        )
      : [];
  } catch {
    return [];
  }
}
function store(spans: readonly Span[]): void {
  try {
    localStorage.setItem(STORAGE, JSON.stringify(spans));
  } catch {
    // Then it only lives as long as the app.
  }
}

/** Counts play on this device and reports it to the server, which adds up all devices. */
export class PlayTracker {
  private readonly clock = new PlayClock();
  /** Not on the server yet; kept for when there is no connection. */
  private waiting = stored();
  private paused = false;
  private sending: Promise<void> | null = null;
  private readonly timer: ReturnType<typeof setInterval>;

  /** `serverTime` is the clock that all devices share. */
  constructor(private readonly serverTime: () => number) {
    for (const type of ['pointerdown', 'pointermove', 'keydown'])
      window.addEventListener(type, this.touched, { capture: true, passive: true });
    document.addEventListener('visibilitychange', this.hidden);
    window.addEventListener('pagehide', this.leave);
    this.timer = setInterval(() => void this.flush(), SEND_EVERY);
  }

  /** While a parent is busy in the menu, nothing counts. */
  pause(paused: boolean): void {
    if (paused && !this.paused) this.clock.stop(this.serverTime());
    this.paused = paused;
  }

  /** Never fails: what could not be sent waits for the next time. */
  async flush(): Promise<void> {
    this.collect();
    // One that is on its way does not have the latest.
    if (this.sending) await this.sending;
    if (this.waiting.length === 0) return;
    this.sending ??= this.send().finally(() => (this.sending = null));
    await this.sending;
  }

  dispose(): void {
    this.leave();
    clearInterval(this.timer);
    for (const type of ['pointerdown', 'pointermove', 'keydown'])
      window.removeEventListener(type, this.touched, { capture: true });
    document.removeEventListener('visibilitychange', this.hidden);
    window.removeEventListener('pagehide', this.leave);
  }

  private readonly touched = (event: Event) => {
    // A mouse that only moves is not playing.
    if (this.paused || (event.type === 'pointermove' && !(event as PointerEvent).buttons)) return;
    this.clock.touch(this.serverTime());
  };
  private readonly hidden = () => {
    if (document.visibilityState === 'hidden') this.leave();
  };
  private readonly leave = () => {
    this.clock.stop(this.serverTime());
    void this.flush();
  };

  private collect(): void {
    const spans = this.clock.take(this.serverTime());
    if (spans.length === 0) return;
    for (const span of spans) this.waiting = append(this.waiting, span);
    store(this.waiting);
  }

  private async send(): Promise<void> {
    const oldest = this.serverTime() - LATEST_REPORT;
    const spans = this.waiting.filter(([from]) => from > oldest);
    this.waiting = [];
    let failed = false;
    try {
      if (spans.length > 0) {
        const response = await fetch('/api/play', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ spans }),
          // Goes on when the app is closed.
          keepalive: true,
          signal: AbortSignal.timeout(10_000),
        });
        // Sending something wrong again does not make it right.
        failed = !response.ok && response.status !== 400;
      }
    } catch {
      failed = true;
    }
    // Sending something twice is fine: the server counts every moment once.
    if (failed) {
      const later = this.waiting;
      this.waiting = spans;
      for (const span of later) this.waiting = append(this.waiting, span);
    }
    store(this.waiting);
  }
}

export async function getPlay(from: number, to: number): Promise<PlayHistory> {
  const response = await fetch(`/api/play?from=${from}&to=${to}`, {
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`${response.status} ${await response.text()}`);
  return (await response.json()) as PlayHistory;
}

/** 45 min, or 1 h 05. */
export function duration(ms: number): string {
  if (ms <= 0) return '0 min';
  const minutes = Math.round(ms / 60_000);
  if (minutes < 1) return '< 1 min';
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`;
}

/** Midnight in the time zone of this device, that many days after it. */
export const dayAfter = (day: Date, days: number) =>
  new Date(day.getFullYear(), day.getMonth(), day.getDate() + days);
/** The Monday of this week. */
export const weekOf = (day: Date) => dayAfter(day, -((day.getDay() + 6) % 7));
export const hoursOf = (day: Date) =>
  Array.from({ length: 25 }, (_, h) =>
    new Date(day.getFullYear(), day.getMonth(), day.getDate(), h).getTime(),
  );
