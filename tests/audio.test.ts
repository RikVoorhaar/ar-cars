import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** Audio as iOS has it, with everything that can go wrong. */
class FakeContext {
  static all: FakeContext[] = [];
  static next: 'running' | 'suspended' = 'running';
  state: string = FakeContext.next;
  frozen = false;
  started = performance.now();
  sounds = 0;
  destination = {};
  onstatechange: (() => void) | null = null;
  constructor() {
    FakeContext.all.push(this);
  }
  get currentTime() {
    return this.frozen || this.state !== 'running' ? 0 : (performance.now() - this.started) / 1000;
  }
  resume = () => Promise.resolve();
  close = () => ((this.state = 'closed'), Promise.resolve());
  private node() {
    const param = () =>
      new Proxy(
        { value: 0 },
        { get: (t, k) => (k === 'value' ? t.value : () => {}), set: () => true },
      );
    const node: Record<string, unknown> = {
      connect: (to: unknown) => to,
      disconnect() {},
      stop() {},
    };
    for (const k of ['gain', 'frequency', 'threshold', 'knee', 'ratio', 'attack', 'release'])
      node[k] = param();
    node.start = () => this.sounds++;
    return node;
  }
  createGain = () => this.node();
  createOscillator = () => this.node();
  createDynamicsCompressor = () => this.node();
}

let audio: typeof import('../src/client/audio.ts');
let page: EventTarget & { visibilityState: string };
let view: EventTarget;
let stop: () => void;
const last = () => FakeContext.all.at(-1)!;
/** Whether a tap at this moment is heard. */
function tap(): boolean {
  view.dispatchEvent(new Event('pointerup'));
  view.dispatchEvent(new Event('click'));
  const before = last().sounds;
  audio.playNotes('test', [{ at: 0, length: 0.1, frequency: 440 }]);
  return last().sounds > before && last().state === 'running' && !last().frozen;
}
function show(state: 'hidden' | 'visible') {
  page.visibilityState = state;
  page.dispatchEvent(new Event('visibilitychange'));
}

beforeEach(async () => {
  vi.useFakeTimers();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  FakeContext.all = [];
  FakeContext.next = 'running';
  page = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  view = new EventTarget();
  vi.stubGlobal('document', page);
  vi.stubGlobal('window', view);
  vi.stubGlobal('AudioContext', FakeContext);
  vi.resetModules();
  audio = await import('../src/client/audio.ts');
  stop = audio.keepAudio();
});
afterEach(() => {
  stop();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('sound', () => {
  it('is heard from the first tap, with one context', () => {
    for (let i = 0; i < 20; i++) {
      expect(tap()).toBe(true);
      vi.advanceTimersByTime(i * 90);
    }
    expect(FakeContext.all).toHaveLength(1);
  });

  it('comes back at the first tap after leaving the app, with nothing left open meanwhile', () => {
    for (let i = 0; i < 5; i++) {
      expect(tap()).toBe(true);
      show('hidden');
      expect(last().state).toBe('closed');
      vi.advanceTimersByTime(60_000);
      show('visible');
    }
    expect(tap()).toBe(true);
  });

  it.each(['frozen', 'suspended', 'interrupted'])('recovers when it is %s', (problem) => {
    tap();
    vi.advanceTimersByTime(5000);
    if (problem === 'frozen') last().frozen = true;
    else last().state = problem;
    last().onstatechange?.();
    tap();
    vi.advanceTimersByTime(1000);
    expect(tap()).toBe(true);
    // The old one is closed, but not while the new one starts.
    expect(FakeContext.all[0]!.state).not.toBe('closed');
    vi.advanceTimersByTime(2500);
    expect(FakeContext.all[0]!.state).toBe('closed');
  });

  it('recovers while someone keeps tapping', () => {
    tap();
    last().frozen = true;
    let heard = 0;
    for (let i = 0; i < 20; i++) {
      vi.advanceTimersByTime(100);
      if (tap()) heard++;
    }
    expect(heard).toBeGreaterThan(8);
  });

  it('keeps trying when the new one does not start either', () => {
    FakeContext.next = 'suspended';
    for (let i = 0; i < 4; i++) {
      tap();
      vi.advanceTimersByTime(1000);
    }
    FakeContext.next = 'running';
    expect(tap()).toBe(true);
  });

  it('starts afresh when it is switched off and on', () => {
    tap();
    audio.setMuted(true);
    expect(tap()).toBe(false);
    audio.setMuted(false);
    expect(FakeContext.all).toHaveLength(2);
    expect(tap()).toBe(true);
  });
});
