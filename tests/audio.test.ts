import { afterEach, beforeEach, expect, it, vi } from 'vitest';

/** Enough of Web Audio to see which context sounds go to. */
class FakeContext {
  static made: FakeContext[] = [];
  state = 'running';
  currentTime = 0;
  sounds = 0;
  destination = {};
  constructor() {
    FakeContext.made.push(this);
  }
  private node() {
    const param = new Proxy({}, { get: () => () => {}, set: () => true });
    const node: Record<string, unknown> = { disconnect() {}, start() {}, stop() {} };
    node.connect = (to: unknown) => to;
    for (const name of ['gain', 'frequency', 'threshold', 'knee', 'ratio', 'attack', 'release'])
      node[name] = param;
    return node;
  }
  createGain = () => this.node();
  createDynamicsCompressor = () => this.node();
  createOscillator = () => (this.sounds++, this.node());
  resume = async () => void (this.state = 'running');
  close = async () => void (this.state = 'closed');
}

let now = 0;
let page: EventTarget & { visibilityState: string };
beforeEach(() => {
  vi.resetModules();
  FakeContext.made = [];
  now = 1000;
  page = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  vi.stubGlobal('AudioContext', FakeContext);
  vi.stubGlobal('document', page);
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('performance', { now: () => now });
});
afterEach(() => vi.unstubAllGlobals());

const tap = () => window.dispatchEvent(new Event('pointerup'));
const wait = (seconds: number, clockRuns = true) => {
  now += seconds * 1000;
  if (clockRuns) FakeContext.made.at(-1)!.currentTime += seconds;
};

it('makes a new context for the first tap after leaving the app', async () => {
  const audio = await import('../src/client/audio.ts');
  audio.unlockAudio();
  page.visibilityState = 'hidden';
  page.dispatchEvent(new Event('visibilitychange'));
  page.visibilityState = 'visible';
  page.dispatchEvent(new Event('visibilitychange'));
  tap();
  expect(FakeContext.made.length).toBe(2);
  expect(FakeContext.made[0]!.state).toBe('closed');
  audio.playPop();
  expect(FakeContext.made[1]!.sounds).toBeGreaterThan(0);
  wait(1);
  tap();
  expect(FakeContext.made.length).toBe(2);
});

it('replaces a context that says it runs while its clock stands still', async () => {
  const audio = await import('../src/client/audio.ts');
  audio.unlockAudio();
  wait(1);
  tap();
  wait(1);
  tap();
  expect(FakeContext.made.length).toBe(1);
  wait(1, false);
  tap();
  expect(FakeContext.made.length).toBe(2);
});
