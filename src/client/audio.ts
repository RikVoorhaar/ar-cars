import type { SoundKind } from '../shared/vehicles/types.ts';
import { hashString } from './town/random.ts';

/**
 * All sounds, synthesized with Web Audio. Silent until the first tap after `keepAudio`.
 */
const MASTER_VOLUME = 0.5;
const MAX_VOICES = 6;
/** The long jingle, which other sounds do not push out. */
const CELEBRATION_KEY = 'celebration';

interface Voice {
  key: string;
  out: GainNode;
  until: number;
}

let context: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;
let voices: Voice[] = [];

/** Something interrupted the audio, or it was found to be silent. Only a new context helps then. */
let broken: string | null = null;
/** When the current context was made. */
let born = 0;
let watch: ReturnType<typeof setTimeout> | undefined;

/** How long a context gets to start, before the next tap makes another one. */
const START_TIME = 700;

/**
 * Keeps the sound working, from the first tap on. Leaving the app, phone calls, Siri and the camera
 * interrupt audio on iOS, and it can come back in many bad ways: a context that says it is running
 * while its clock stands still, or one that never resumes. So nothing is left to be interrupted:
 * it is closed when the app is left, and the first tap afterwards makes a new one.
 */
export function keepAudio(): () => void {
  if (typeof AudioContext === 'undefined') return () => {};
  const listeners = new AbortController();
  const { signal } = listeners;
  const leave = () => {
    if (document.visibilityState === 'hidden') shut();
  };
  document.addEventListener('visibilitychange', leave, { signal });
  window.addEventListener('pagehide', shut, { signal });
  // Safari only accepts the end of a touch as a gesture that may start audio. These run before
  // anything reacts to the tap, so that its own sound is already heard.
  for (const type of ['pointerup', 'touchend', 'click'])
    window.addEventListener(type, unlockAudio, { capture: true, signal });
  return () => {
    listeners.abort();
    shut();
  };
}

function shut(): void {
  clearTimeout(watch);
  watch = undefined;
  const old = context;
  context = master = null;
  voices = [];
  broken = null;
  if (old && old.state !== 'closed') void old.close().catch(() => {});
}

/** Call inside a user gesture; calling it again is harmless. */
export function unlockAudio(): void {
  if (typeof AudioContext === 'undefined') return;
  const age = performance.now() - born;
  if (!context || context.state === 'closed') build();
  else if (broken && age > START_TIME) {
    console.warn('Starting the sound again:', broken);
    build();
  } else if (context.state !== 'running') void context.resume().catch(() => {});
  check();
}

/** Looks a moment after a tap whether time really passes for the audio. */
function check(): void {
  // Tapping on and on may not put this off.
  if (watch) return;
  const ctx = context!;
  const clock = ctx.currentTime;
  watch = setTimeout(() => {
    watch = undefined;
    if (ctx !== context) return;
    if (ctx.state !== 'running') broken = ctx.state;
    else broken = ctx.currentTime === clock ? 'frozen' : null;
  }, START_TIME);
}

function build(): void {
  // Without this, the iPhone's silent switch mutes Web Audio. Setting it anew claims the speaker
  // again after another app had it.
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  if (session) {
    session.type = 'auto';
    session.type = 'playback';
  }

  const old = context;
  clearTimeout(watch);
  watch = undefined;
  voices = [];
  broken = null;
  born = performance.now();
  const ctx = new AudioContext();
  context = ctx;
  ctx.onstatechange = () => {
    if (ctx === context && (ctx.state as string) === 'interrupted') broken = 'interrupted';
  };
  master = ctx.createGain();
  master.gain.value = muted ? 0 : MASTER_VOLUME;
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -14;
  limiter.knee.value = 6;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.15;
  master.connect(limiter).connect(ctx.destination);
  if (ctx.state !== 'running') void ctx.resume().catch(() => {});
  // Closing one while the next is starting could silence both.
  if (old && old.state !== 'closed') setTimeout(() => void old.close().catch(() => {}), 2000);
}

export function setMuted(value: boolean): void {
  muted = value;
  // Switching the sound on is also a way to get it back, whatever is wrong with it.
  if (!value && typeof AudioContext !== 'undefined') build();
  if (context && master)
    master.gain.setTargetAtTime(value ? 0 : MASTER_VOLUME, context.currentTime, 0.02);
}

export function isMuted(): boolean {
  return muted;
}

/** A fresh output for one sound. The same key restarts; too many at once drop the oldest. */
function openVoice(
  key: string,
  volume: number,
  duration: number,
): { ctx: AudioContext; out: GainNode; t: number } | null {
  if (!context || !master || muted) return null;
  if (context.state !== 'running') {
    void context.resume().catch(() => {});
    // Sounds scheduled while suspended would all play at once later. The first tap may still be waking it.
    if (context.currentTime > 0) return null;
  }
  const t = context.currentTime + 0.005;
  voices = voices.filter((v) => v.until > t);
  const same = voices.filter((v) => v.key === key);
  const surplus =
    voices.length - same.length >= MAX_VOICES
      ? voices.filter((v) => v.key !== key && v.key !== CELEBRATION_KEY).slice(0, 1)
      : [];
  for (const old of [...same, ...surplus]) {
    old.out.gain.setTargetAtTime(0, t, 0.012);
    voices.splice(voices.indexOf(old), 1);
  }
  const out = context.createGain();
  out.gain.value = volume;
  out.connect(master);
  voices.push({ key, out, until: t + duration });
  setTimeout(() => out.disconnect(), (duration + 0.5) * 1000);
  return { ctx: context, out, t };
}

export interface Note {
  /** Seconds after the start of the sound. */
  at: number;
  length: number;
  frequency: number;
  /** Glide to this frequency. */
  to?: number;
  type?: OscillatorType;
  gain?: number;
  attack?: number;
  /** Plucked notes fade from the start; others hold. */
  pluck?: boolean;
}

function play(ctx: BaseAudioContext, out: AudioNode, t: number, note: Note): void {
  const {
    at,
    length,
    frequency,
    to,
    type = 'sine',
    gain = 0.3,
    attack = 0.008,
    pluck = false,
  } = note;
  const start = t + at;
  const oscillator = ctx.createOscillator();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, start);
  if (to) oscillator.frequency.exponentialRampToValueAtTime(to, start + length);
  const envelope = ctx.createGain();
  envelope.gain.setValueAtTime(0, start);
  envelope.gain.linearRampToValueAtTime(gain, start + attack);
  if (!pluck) envelope.gain.setValueAtTime(gain, start + Math.max(attack, length - 0.05));
  envelope.gain.exponentialRampToValueAtTime(0.0005, start + length);
  oscillator.connect(envelope).connect(out);
  oscillator.start(start);
  oscillator.stop(start + length + 0.02);
}

/**
 * For sounds that are described elsewhere: plays any list of notes as one sound, within the shared
 * limit on how many sounds there are at once. The same `key` restarts its sound. A `volume` of 0.6
 * with note gains that add up to about 0.6 at any moment is as loud as everything else.
 * Call it only from a tap; `pitch` turns semitones above middle C into a frequency.
 *
 *   playNotes('zoo:owl', [{ at: 0, length: 0.4, frequency: pitch(4), gain: 0.5 }]);
 */
export function playNotes(key: string, notes: readonly Note[], volume = 0.6): void {
  const length = notes.reduce((end, n) => Math.max(end, n.at + n.length), 0);
  const voice = notes.length > 0 ? openVoice(key, volume, length) : null;
  if (voice) for (const note of notes) play(voice.ctx, voice.out, voice.t, note);
}

/** Semitones above middle C. */
export const pitch = (semitones: number) => 261.63 * 2 ** (semitones / 12);

const TRAIN_SOUNDS = {
  whistle: 'whistle',
  horn: 'sTrain',
  metro: 'metro',
  bell: 'tram',
  toot: 'toot',
} as const satisfies Partial<Record<SoundKind, LifeSound>>;

export function playVehicleSound(kind: SoundKind, seed: string): void {
  const hash = hashString(seed);
  // Every car has its own voice: up to four semitones higher or lower.
  const tune = 2 ** (((hash % 9) - 4) / 12);
  if (kind in TRAIN_SOUNDS) {
    playLifeSound(TRAIN_SOUNDS[kind as keyof typeof TRAIN_SOUNDS], seed);
    return;
  }
  if (kind === 'digger') {
    playLifeSound('dig', seed);
    return;
  }
  if (kind === 'backup') {
    // Beep, beep, beep, and a friendly toot.
    const tones = [0, 0.36, 0.72].map((at) => ({ at, length: 0.2, frequency: pitch(24) * tune }));
    playNotes(seed, [
      ...tones.map((note): Note => ({ ...note, type: 'square', gain: 0.12 })),
      ...[0, 4].map((n): Note => ({
        at: 1.05,
        length: 0.4,
        frequency: pitch(n) * tune,
        type: 'square',
        gain: 0.15,
        attack: 0.02,
      })),
    ]);
    return;
  }
  if (kind === 'tractor') {
    // Putt, putt, putt-putt-putt, and a friendly horn.
    playNotes(seed, [
      ...[0, 0.17, 0.32, 0.45, 0.56, 0.66, 0.75, 0.84].map((at): Note => ({
        at,
        length: 0.09,
        frequency: 118 * tune,
        to: 59 * tune,
        type: 'triangle',
        gain: 0.45,
        attack: 0.004,
        pluck: true,
      })),
      ...[0.95, 1.2].flatMap((at) =>
        [2, 6].map((n): Note => ({
          at,
          length: 0.18,
          frequency: pitch(n) * tune,
          type: 'triangle',
          gain: 0.22,
          attack: 0.01,
        })),
      ),
    ]);
    return;
  }
  if (kind === 'sonar') {
    // A ping and its echo from the bottom of the sea.
    const ping = (at: number, gain: number) => ({
      at,
      length: 0.9,
      frequency: pitch(24) * tune,
      to: pitch(23.6) * tune,
      gain,
      attack: 0.004,
      pluck: true,
    });
    playNotes(seed, [ping(0, 0.42), ping(0.45, 0.16), ping(0.9, 0.36), ping(1.35, 0.12)]);
    return;
  }
  if (kind === 'siren') siren(seed, tune);
  else if (kind === 'jingle') jingle(seed, tune);
  else honk(seed, tune, (hash >>> 8) % 3);
}

function honk(key: string, tune: number, rhythm: number): void {
  const voice = openVoice(key, 0.55, 0.7);
  if (!voice) return;
  const { ctx, t } = voice;
  // Two reedy notes a third apart through a soft filter: a toy horn, not a truck.
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 1900 * tune;
  filter.Q.value = 1.5;
  filter.connect(voice.out);
  const beeps = [
    [
      [0, 0.13],
      [0.18, 0.28],
    ],
    [[0, 0.34]],
    [
      [0, 0.1],
      [0.14, 0.1],
      [0.28, 0.24],
    ],
  ][rhythm]!;
  for (const [at, length] of beeps as [number, number][]) {
    for (const [semitones, gain] of [
      [5, 0.3],
      [9, 0.24],
    ] as const) {
      const f = pitch(semitones) * tune;
      play(ctx, filter, t, {
        at,
        length,
        frequency: f * 0.94,
        to: f,
        type: 'square',
        gain,
        attack: 0.012,
      });
    }
  }
}

function siren(key: string, tune: number): void {
  const voice = openVoice(key, 0.5, 1.7);
  if (!voice) return;
  [9, 4, 9, 4].forEach((n, i) => {
    const at = i * 0.4;
    play(voice.ctx, voice.out, voice.t, {
      at,
      length: 0.39,
      frequency: pitch(n) * tune,
      type: 'triangle',
      gain: 0.55,
      attack: 0.03,
    });
    play(voice.ctx, voice.out, voice.t, {
      at,
      length: 0.39,
      frequency: pitch(n + 12) * tune,
      gain: 0.12,
      attack: 0.03,
    });
  });
}

function jingle(key: string, tune: number): void {
  const voice = openVoice(key, 0.55, 2.8);
  if (!voice) return;
  // A made-up little tune in 6/8, for music box.
  const beat = 0.15;
  const melody: [number, number][] = [
    [0, 12],
    [1, 16],
    [2, 19],
    [3, 21],
    [5, 19],
    [6, 17],
    [7, 14],
    [8, 17],
    [9, 16],
    [11, 12],
    [12, 14],
    [13, 11],
    [14, 7],
    [15, 12],
  ];
  for (const [step, note] of melody) {
    const f = pitch(note) * tune;
    play(voice.ctx, voice.out, voice.t, {
      at: step * beat,
      length: 0.6,
      frequency: f,
      gain: 0.34,
      attack: 0.003,
      pluck: true,
    });
    play(voice.ctx, voice.out, voice.t, {
      at: step * beat,
      length: 0.22,
      frequency: f * 3,
      gain: 0.07,
      attack: 0.002,
      pluck: true,
    });
  }
  for (const [step, note] of [
    [0, 0],
    [3, 5],
    [6, 2],
    [9, 0],
    [12, -5],
    [15, 0],
  ] as const) {
    play(voice.ctx, voice.out, voice.t, {
      at: step * beat,
      length: 0.5,
      frequency: pitch(note) * tune,
      type: 'triangle',
      gain: 0.2,
      pluck: true,
    });
  }
}

/** The scanner has caught a drawing: a quick, happy "got it". */
export function playCapture(): void {
  const voice = openVoice('capture', 0.6, 0.6);
  if (!voice) return;
  play(voice.ctx, voice.out, voice.t, {
    at: 0,
    length: 0.07,
    frequency: 1800,
    to: 700,
    type: 'triangle',
    gain: 0.35,
    attack: 0.002,
    pluck: true,
  });
  play(voice.ctx, voice.out, voice.t, {
    at: 0.09,
    length: 0.18,
    frequency: pitch(16),
    gain: 0.4,
    pluck: true,
  });
  play(voice.ctx, voice.out, voice.t, {
    at: 0.19,
    length: 0.38,
    frequency: pitch(21),
    gain: 0.45,
    pluck: true,
  });
}

/** A new car enters the town. */
export function playFanfare(): void {
  const voice = openVoice('fanfare', 0.5, 1.6);
  if (!voice) return;
  const { ctx, t } = voice;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 2400;
  filter.connect(voice.out);
  for (const [at, length, notes] of [
    [0, 0.13, [7]],
    [0.15, 0.13, [7]],
    [0.3, 0.13, [12]],
    [0.45, 0.26, [16]],
    [0.73, 0.75, [12, 16, 19]],
  ] as const) {
    for (const n of notes) {
      play(ctx, filter, t, {
        at,
        length,
        frequency: pitch(n),
        type: 'sawtooth',
        gain: 0.32 / Math.sqrt(notes.length),
        attack: 0.015,
      });
    }
  }
  [24, 28, 31, 36].forEach((n, i) => {
    play(ctx, voice.out, t, {
      at: 0.8 + i * 0.08,
      length: 0.4,
      frequency: pitch(n),
      gain: 0.12,
      attack: 0.003,
      pluck: true,
    });
  });
}

/** All butterflies were found: a merry tune of 32 beats that lasts exactly ten seconds. */
export function playCelebration(): void {
  const beat = 10 / 32;
  const notes: Note[] = [];
  const add = (at: number, beats: number, n: number, gain: number, type: OscillatorType) =>
    notes.push({
      at: at * beat,
      length: beats * beat,
      frequency: pitch(n),
      type,
      gain,
      attack: 0.01,
      pluck: true,
    });
  // [semitones above middle C, beats]
  const tune = [
    [12, 1],
    [12, 0.5],
    [14, 0.5],
    [16, 1],
    [19, 1],
    [17, 1],
    [14, 0.5],
    [17, 0.5],
    [21, 2],
    [19, 1],
    [16, 0.5],
    [19, 0.5],
    [24, 1],
    [19, 1],
    [17, 0.5],
    [16, 0.5],
    [14, 0.5],
    [16, 0.5],
    [14, 2],
    [12, 1],
    [12, 0.5],
    [14, 0.5],
    [16, 1],
    [19, 1],
    [21, 1],
    [17, 0.5],
    [21, 0.5],
    [24, 2],
    [23, 0.5],
    [21, 0.5],
    [19, 0.5],
    [17, 0.5],
    [16, 1],
    [14, 1],
    [19, 0.5],
    [23, 0.5],
    [24, 3],
  ] as const;
  let at = 0;
  for (const [n, beats] of tune) {
    add(at, beats * 1.05, n, 0.2, 'triangle');
    add(at, beats * 0.9, n + 12, 0.05, 'square');
    at += beats;
  }
  // Oom-pah underneath, one chord for each bar.
  const chords = [
    [0, 4, 7],
    [5, 9, 12],
    [0, 4, 7],
    [-5, 2, 5],
    [0, 4, 7],
    [5, 9, 12],
    [-5, 2, 5],
    [0, 4, 7],
  ];
  chords.forEach(([root, third, fifth], bar) => {
    for (const half of [0, 2]) {
      if (bar === 7 && half) break;
      add(bar * 4 + half, 0.9, root! - 12 + (half ? 7 : 0), 0.24, 'triangle');
      for (const n of [third!, fifth!]) add(bar * 4 + half + 1, 0.5, n, 0.07, 'triangle');
    }
    // Twinkles on the way up at the end of every other bar.
    if (bar % 2)
      [third!, fifth!, third! + 12, fifth! + 12].forEach((n, i) =>
        add(bar * 4 + 2 + i / 2, 0.5, n + 12, 0.06, 'sine'),
      );
  });
  playNotes(CELEBRATION_KEY, notes, 0.7);
}

let popCount = 0;
/** A tap on nothing in particular; walks up a scale so that hammering makes a tune. */
export function playPop(): void {
  const scale = [0, 2, 4, 7, 9, 12, 9, 7, 4, 2];
  const step = scale[popCount++ % scale.length]!;
  const voice = openVoice(`pop${popCount % 3}`, 1.3, 0.2);
  if (!voice) return;
  const f = pitch(step + 7);
  play(voice.ctx, voice.out, voice.t, {
    at: 0,
    length: 0.14,
    frequency: f * 0.6,
    to: f * 1.3,
    gain: 0.5,
    attack: 0.004,
    pluck: true,
  });
}

/** What people, animals and rides say when tapped. Nothing here plays by itself. */
export type LifeSound =
  | 'whee'
  | 'giggle'
  | 'hello'
  | 'moo'
  | 'oink'
  | 'baa'
  | 'cluck'
  | 'woof'
  | 'meow'
  | 'boo'
  | 'cackle'
  | 'groan'
  | 'quack'
  | 'ribbit'
  | 'tweet'
  | 'flutter'
  | 'splash'
  | 'dingdong'
  | 'goal'
  | 'boing'
  | 'carousel'
  | 'ferris'
  | 'helicopter'
  | 'crane'
  | 'dig'
  | 'choo'
  | 'toot'
  | 'whale'
  | 'dino'
  | 'balloon'
  | 'plane'
  | 'twinkle'
  | 'tower'
  | 'shop'
  | 'station'
  | 'sTrain'
  | 'metro'
  | 'tram'
  | 'barrier'
  | 'diesel'
  | 'whistle'
  | 'clank'
  | 'plough'
  | 'wash';

interface Say {
  at?: number;
  length: number;
  /** Pitch over time: [seconds after `at`, frequency]. */
  tune: readonly (readonly [number, number])[];
  /** The two resonances of a mouth, gliding from the first pair to the second. */
  mouth: readonly [number, number];
  mouthTo?: readonly [number, number];
  gain?: number;
  type?: OscillatorType;
  attack?: number;
  /** Bleating and purring: how fast and how deep the loudness wobbles. */
  wobble?: readonly [number, number];
}

/** A voice without words: a buzz through two resonances. */
function say(ctx: BaseAudioContext, out: AudioNode, t: number, s: Say): void {
  const start = t + (s.at ?? 0);
  const end = start + s.length;
  const buzz = ctx.createOscillator();
  buzz.type = s.type ?? 'sawtooth';
  s.tune.forEach(([at, f], i) => {
    if (i === 0) buzz.frequency.setValueAtTime(f, start);
    else buzz.frequency.exponentialRampToValueAtTime(f, start + at);
  });
  const envelope = ctx.createGain();
  const gain = s.gain ?? 0.5;
  const attack = s.attack ?? 0.03;
  envelope.gain.setValueAtTime(0, start);
  envelope.gain.linearRampToValueAtTime(gain, start + attack);
  envelope.gain.setValueAtTime(gain, Math.max(start + attack, end - 0.12));
  envelope.gain.linearRampToValueAtTime(0, end);
  let last: AudioNode = envelope;
  if (s.wobble) {
    const [rate, depth] = s.wobble;
    const tremolo = ctx.createGain();
    tremolo.gain.value = 1 - depth / 2;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = rate;
    const amount = ctx.createGain();
    amount.gain.value = depth / 2;
    lfo.connect(amount).connect(tremolo.gain);
    lfo.start(start);
    lfo.stop(end);
    last = envelope.connect(tremolo);
  }
  last.connect(out);
  s.mouth.forEach((f, i) => {
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = i ? 5 : 3;
    filter.frequency.setValueAtTime(f, start);
    if (s.mouthTo) filter.frequency.linearRampToValueAtTime(s.mouthTo[i]!, end);
    const level = ctx.createGain();
    level.gain.value = i ? 0.9 : 1.5;
    buzz.connect(filter).connect(level).connect(envelope);
  });
  buzz.start(start);
  buzz.stop(end + 0.02);
}

let hiss: AudioBuffer | null = null;

interface Rush {
  at?: number;
  length: number;
  frequency: number;
  to?: number;
  q?: number;
  gain?: number;
  attack?: number;
  type?: BiquadFilterType;
}

/** Steam, splashes and cheering crowds: filtered noise that fades out. */
function rush(ctx: BaseAudioContext, out: AudioNode, t: number, r: Rush): void {
  if (!hiss || hiss.sampleRate !== ctx.sampleRate) {
    hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const samples = hiss.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }
  const start = t + (r.at ?? 0);
  const source = ctx.createBufferSource();
  source.buffer = hiss;
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = r.type ?? 'bandpass';
  filter.Q.value = r.q ?? 1;
  filter.frequency.setValueAtTime(r.frequency, start);
  if (r.to) filter.frequency.exponentialRampToValueAtTime(r.to, start + r.length);
  const envelope = ctx.createGain();
  envelope.gain.setValueAtTime(0, start);
  envelope.gain.linearRampToValueAtTime(r.gain ?? 0.4, start + (r.attack ?? 0.01));
  envelope.gain.exponentialRampToValueAtTime(0.0005, start + r.length);
  source.connect(filter).connect(envelope).connect(out);
  source.start(start, Math.random());
  source.stop(start + r.length + 0.02);
}

/** Notes one after another: [step, semitones above middle C]. */
function melody(
  ctx: BaseAudioContext,
  out: AudioNode,
  t: number,
  beat: number,
  notes: readonly (readonly [number, number])[],
  note: Omit<Note, 'at' | 'frequency'>,
): void {
  for (const [step, n] of notes)
    play(ctx, out, t, { ...note, at: step * beat, frequency: pitch(n) });
}

type Performance = (
  ctx: BaseAudioContext,
  out: AudioNode,
  t: number,
  /** This one's own pitch: up to four semitones higher or lower. */
  tune: number,
  /** Counts up, for a different version every time. */
  turn: number,
) => void;

/** Volume, length in seconds, and the sound itself. */
const LIFE: Record<LifeSound, readonly [number, number, Performance]> = {
  whee: [
    0.5,
    0.75,
    (ctx, out, t, tune, turn) => {
      const f = 420 * tune * (1 + (turn % 3) * 0.09);
      say(ctx, out, t, {
        length: 0.7,
        tune: [
          [0, f],
          [0.22, f * 1.75],
          [0.7, f * 1.15],
        ],
        mouth: [420, 2500],
        type: 'triangle',
        gain: 0.75,
      });
    },
  ],
  giggle: [
    1.3,
    0.75,
    (ctx, out, t, tune, turn) => {
      for (let i = 0; i < 5; i++) {
        const f = (620 - i * 38 + (turn % 2) * 60) * tune;
        say(ctx, out, t, {
          at: i * 0.125,
          length: 0.1,
          tune: [
            [0, f * 1.12],
            [0.09, f * 0.86],
          ],
          mouth: [850, 1900],
          gain: 0.55 - i * 0.05,
          attack: 0.015,
        });
      }
    },
  ],
  hello: [
    0.7,
    0.6,
    (ctx, out, t, tune) => {
      say(ctx, out, t, {
        length: 0.2,
        tune: [
          [0, 380 * tune],
          [0.18, 470 * tune],
        ],
        mouth: [650, 1900],
        gain: 0.55,
      });
      say(ctx, out, t, {
        at: 0.2,
        length: 0.36,
        tune: [
          [0, 600 * tune],
          [0.36, 390 * tune],
        ],
        mouth: [650, 1300],
        mouthTo: [430, 850],
        gain: 0.55,
      });
    },
  ],
  moo: [
    0.95,
    1.25,
    (ctx, out, t, tune) =>
      say(ctx, out, t, {
        length: 1.2,
        tune: [
          [0, 150 * tune],
          [0.3, 205 * tune],
          [0.8, 195 * tune],
          [1.2, 140 * tune],
        ],
        mouth: [260, 700],
        mouthTo: [620, 1100],
        gain: 0.6,
        attack: 0.12,
      }),
  ],
  oink: [
    1.25,
    0.55,
    (ctx, out, t, tune) => {
      for (const at of [0, 0.24]) {
        say(ctx, out, t, {
          at,
          length: 0.2,
          tune: [
            [0, 210 * tune],
            [0.08, 330 * tune],
            [0.2, 190 * tune],
          ],
          mouth: [500, 1500],
          mouthTo: [900, 2100],
          gain: 0.6,
          wobble: [48, 0.8],
        });
      }
    },
  ],
  baa: [
    1.1,
    0.85,
    (ctx, out, t, tune) =>
      say(ctx, out, t, {
        length: 0.8,
        tune: [
          [0, 330 * tune],
          [0.15, 400 * tune],
          [0.8, 340 * tune],
        ],
        mouth: [750, 1750],
        gain: 0.6,
        wobble: [11, 0.85],
      }),
  ],
  cluck: [
    0.85,
    0.75,
    (ctx, out, t, tune) => {
      for (const [at, f, length] of [
        [0, 560, 0.07],
        [0.13, 540, 0.07],
        [0.26, 580, 0.07],
        [0.4, 640, 0.3],
      ] as const) {
        say(ctx, out, t, {
          at,
          length,
          tune: [
            [0, f * tune],
            [length * 0.5, f * 1.6 * tune],
            [length, f * 1.05 * tune],
          ],
          mouth: [950, 2300],
          gain: 0.5,
          attack: 0.008,
        });
      }
    },
  ],
  woof: [
    0.95,
    0.45,
    (ctx, out, t, tune) => {
      for (const at of [0, 0.21])
        say(ctx, out, t, {
          at,
          length: 0.16,
          tune: [
            [0, 300 * tune],
            [0.05, 460 * tune],
            [0.16, 210 * tune],
          ],
          mouth: [550, 1100],
          gain: 0.75,
          attack: 0.008,
        });
    },
  ],
  // A ghost that would like to be scary.
  boo: [
    0.7,
    1.15,
    (ctx, out, t, tune, turn) => {
      const f = 330 * tune * (1 + (turn % 3) * 0.08);
      say(ctx, out, t, {
        length: 1.1,
        tune: [
          [0, f],
          [0.35, f * 1.6],
          [0.75, f * 1.35],
          [1.1, f * 0.8],
        ],
        mouth: [330, 760],
        mouthTo: [430, 900],
        type: 'triangle',
        gain: 0.85,
        attack: 0.12,
        wobble: [6.5, 0.45],
      });
    },
  ],
  cackle: [
    0.8,
    1,
    (ctx, out, t, tune, turn) => {
      for (let i = 0; i < 6; i++) {
        const f = (560 + (turn % 2) * 50 + (i < 3 ? i * 70 : 210 - i * 45)) * tune;
        say(ctx, out, t, {
          at: i * 0.14,
          length: i === 5 ? 0.24 : 0.11,
          tune: [
            [0, f * 1.2],
            [0.1, f * 0.85],
          ],
          mouth: [950, 2300],
          gain: 0.5,
          attack: 0.012,
        });
      }
    },
  ],
  groan: [
    0.75,
    1.05,
    (ctx, out, t, tune, turn) => {
      const f = 135 * tune * (1 + (turn % 3) * 0.07);
      say(ctx, out, t, {
        length: 1,
        tune: [
          [0, f],
          [0.3, f * 1.35],
          [1, f * 0.8],
        ],
        mouth: [420, 900],
        mouthTo: [650, 1150],
        gain: 0.65,
        attack: 0.09,
        wobble: [9, 0.3],
      });
    },
  ],
  meow: [
    0.55,
    0.75,
    (ctx, out, t, tune) =>
      say(ctx, out, t, {
        length: 0.7,
        tune: [
          [0, 480 * tune],
          [0.22, 760 * tune],
          [0.7, 430 * tune],
        ],
        mouth: [500, 2200],
        mouthTo: [800, 1100],
        gain: 0.6,
        attack: 0.06,
      }),
  ],
  quack: [
    0.75,
    0.5,
    (ctx, out, t, tune) => {
      for (const at of [0, 0.2])
        say(ctx, out, t, {
          at,
          length: 0.17,
          tune: [
            [0, 340 * tune],
            [0.17, 255 * tune],
          ],
          mouth: [1050, 2150],
          gain: 0.75,
          type: 'square',
          attack: 0.01,
        });
    },
  ],
  ribbit: [
    1.3,
    0.5,
    (ctx, out, t, tune) => {
      say(ctx, out, t, {
        length: 0.16,
        tune: [
          [0, 190 * tune],
          [0.16, 230 * tune],
        ],
        mouth: [650, 1500],
        gain: 0.7,
        wobble: [38, 1],
      });
      say(ctx, out, t, {
        at: 0.2,
        length: 0.24,
        tune: [
          [0, 240 * tune],
          [0.24, 360 * tune],
        ],
        mouth: [800, 1900],
        gain: 0.7,
        wobble: [42, 1],
      });
    },
  ],
  tweet: [
    0.55,
    0.6,
    (ctx, out, t, tune, turn) => {
      const steps = turn % 2 ? [0, 0.1, 0.2, 0.36] : [0, 0.15, 0.25, 0.35];
      steps.forEach((at, i) =>
        play(ctx, out, t, {
          at,
          length: 0.11,
          frequency: (i % 2 ? 2100 : 2500) * tune,
          to: (i % 2 ? 2900 : 2000) * tune,
          gain: 0.3,
          attack: 0.01,
        }),
      );
    },
  ],
  flutter: [
    1.3,
    0.75,
    (ctx, out, t, tune) => {
      for (let i = 0; i < 9; i++)
        rush(ctx, out, t, {
          at: i * 0.065 + i * i * 0.001,
          length: 0.07,
          frequency: 900 + i * 90,
          gain: 0.5 - i * 0.04,
        });
      for (const at of [0.02, 0.24])
        say(ctx, out, t, {
          at,
          length: 0.2,
          tune: [
            [0, 380 * tune],
            [0.1, 460 * tune],
            [0.2, 370 * tune],
          ],
          mouth: [480, 900],
          gain: 0.4,
          type: 'triangle',
          wobble: [26, 0.7],
        });
    },
  ],
  splash: [
    1.6,
    1,
    (ctx, out, t, tune) => {
      rush(ctx, out, t, {
        length: 0.75,
        frequency: 700,
        to: 2600,
        q: 0.6,
        gain: 0.55,
        attack: 0.03,
      });
      for (let i = 0; i < 6; i++)
        play(ctx, out, t, {
          at: 0.2 + i * 0.1,
          length: 0.12,
          frequency: (520 + ((i * 7) % 5) * 150) * tune,
          to: (900 + ((i * 7) % 5) * 230) * tune,
          gain: 0.22,
          pluck: true,
        });
    },
  ],
  dingdong: [
    0.65,
    1,
    (ctx, out, t, tune) => {
      for (const [at, n] of [
        [0, 16],
        [0.32, 12],
      ] as const) {
        const f = pitch(n) * tune;
        play(ctx, out, t, {
          at,
          length: 0.65,
          frequency: f,
          gain: 0.45,
          attack: 0.003,
          pluck: true,
        });
        play(ctx, out, t, {
          at,
          length: 0.3,
          frequency: f * 2.76,
          gain: 0.1,
          attack: 0.002,
          pluck: true,
        });
      }
    },
  ],
  goal: [
    0.7,
    1.5,
    (ctx, out, t) => {
      for (const [f, q] of [
        [750, 2],
        [1250, 3],
      ] as const)
        rush(ctx, out, t, { length: 1.4, frequency: f, to: f * 1.15, q, gain: 0.55, attack: 0.15 });
      melody(
        ctx,
        out,
        t,
        0.13,
        [
          [0, 7],
          [1, 12],
          [2, 16],
          [3, 19],
          [5, 16],
          [6, 19],
        ],
        { length: 0.24, type: 'triangle', gain: 0.4 },
      );
    },
  ],
  boing: [
    0.75,
    0.55,
    (ctx, out, t, tune, turn) => {
      const up = 1 + (turn % 4) * 0.12;
      for (let i = 0; i < 5; i++)
        play(ctx, out, t, {
          at: i * 0.09,
          length: 0.1,
          frequency: (i % 2 ? 330 : 210) * tune * up,
          to: (i % 2 ? 210 : 330) * tune * up,
          type: 'triangle',
          gain: 0.55 - i * 0.09,
          attack: 0.004,
        });
    },
  ],
  carousel: [
    0.55,
    3.1,
    (ctx, out, t, _tune, turn) => {
      // Oom-pah-pah with a tootling organ on top; two tunes that take turns.
      const tunes = [
        [
          [0, 19],
          [1, 16],
          [2, 19],
          [3, 24],
          [5, 21],
          [6, 17],
          [7, 21],
          [8, 23],
          [9, 19],
          [11, 23],
          [12, 24],
          [14, 19],
          [15, 24],
        ],
        [
          [0, 12],
          [1, 14],
          [2, 16],
          [3, 19],
          [4, 16],
          [5, 19],
          [6, 21],
          [7, 17],
          [8, 21],
          [9, 19],
          [10, 17],
          [11, 14],
          [12, 12],
          [14, 16],
          [15, 12],
        ],
      ] as const;
      melody(ctx, out, t, 0.18, tunes[turn % 2]!, { length: 0.2, type: 'triangle', gain: 0.4 });
      melody(
        ctx,
        out,
        t,
        0.18,
        tunes[turn % 2]!.map(([s, n]) => [s, n + 12] as const),
        { length: 0.16, gain: 0.12 },
      );
      [0, -7, 2, -5, 0].forEach((bass, bar) => {
        play(ctx, out, t, {
          at: bar * 0.54,
          length: 0.2,
          frequency: pitch(bass),
          type: 'triangle',
          gain: 0.4,
          pluck: true,
        });
        for (const beat of [1, 2])
          play(ctx, out, t, {
            at: (bar * 3 + beat) * 0.18,
            length: 0.09,
            frequency: pitch(bass + 12 + (beat === 1 ? 4 : 7)),
            type: 'triangle',
            gain: 0.18,
          });
      });
    },
  ],
  ferris: [
    0.8,
    1.5,
    (ctx, out, t, tune) => {
      const up = [0, 4, 7, 12, 16, 19, 24, 19, 16, 12];
      up.forEach((n, i) =>
        play(ctx, out, t, {
          at: i * 0.11,
          length: 0.4,
          frequency: pitch(n + 5) * tune,
          type: i % 2 ? 'sine' : 'triangle',
          gain: 0.35,
          attack: 0.004,
          pluck: true,
        }),
      );
    },
  ],
  helicopter: [
    1.4,
    1.9,
    (ctx, out, t) => {
      let at = 0;
      for (let i = 0; i < 17; i++) {
        rush(ctx, out, t, {
          at,
          length: 0.09,
          frequency: 240 + i * 8,
          q: 0.9,
          gain: Math.min(1, 0.4 + i * 0.09) * Math.min(1, (17 - i) / 6),
          attack: 0.012,
        });
        at += 0.17 - Math.min(0.085, i * 0.012);
      }
      play(ctx, out, t, {
        at: 0.1,
        length: 1.4,
        frequency: 170,
        to: 420,
        type: 'triangle',
        gain: 0.16,
        attack: 0.4,
      });
    },
  ],
  crane: [
    0.6,
    1.1,
    (ctx, out, t) => {
      for (let i = 0; i < 3; i++)
        play(ctx, out, t, {
          at: i * 0.2,
          length: 0.11,
          frequency: 880,
          type: 'triangle',
          gain: 0.4,
        });
      play(ctx, out, t, {
        at: 0.05,
        length: 0.95,
        frequency: 130,
        to: 270,
        type: 'triangle',
        gain: 0.5,
        attack: 0.1,
      });
    },
  ],
  dig: [
    1.2,
    0.95,
    (ctx, out, t, tune) => {
      say(ctx, out, t, {
        length: 0.5,
        tune: [
          [0, 70 * tune],
          [0.25, 120 * tune],
          [0.5, 85 * tune],
        ],
        mouth: [240, 620],
        gain: 0.55,
        wobble: [17, 0.6],
      });
      rush(ctx, out, t, {
        at: 0.42,
        length: 0.42,
        frequency: 1400,
        to: 500,
        gain: 0.65,
        attack: 0.04,
      });
    },
  ],
  choo: [
    0.75,
    1.9,
    (ctx, out, t) => {
      for (const [at, length] of [
        [0, 0.22],
        [0.3, 0.62],
      ] as const) {
        for (const n of [7, 11, 14])
          play(ctx, out, t, {
            at,
            length,
            frequency: pitch(n) * 0.97,
            to: pitch(n),
            type: 'triangle',
            gain: 0.27,
            attack: 0.04,
          });
        rush(ctx, out, t, { at, length, frequency: 2600, q: 0.7, gain: 0.13, attack: 0.04 });
      }
      for (let i = 0; i < 6; i++)
        rush(ctx, out, t, {
          at: 1 + i * 0.14,
          length: 0.12,
          frequency: i % 2 ? 900 : 1300,
          gain: 0.55 - i * 0.05,
        });
    },
  ],
  toot: [
    0.7,
    0.95,
    (ctx, out, t, tune) => {
      for (const [at, length] of [
        [0, 0.2],
        [0.27, 0.6],
      ] as const)
        for (const [n, gain] of [
          [-5, 0.42],
          [2, 0.26],
          [7, 0.16],
        ] as const)
          play(ctx, out, t, {
            at,
            length,
            frequency: pitch(n) * tune,
            type: 'triangle',
            gain,
            attack: 0.03,
          });
    },
  ],
  whale: [
    0.6,
    1.7,
    (ctx, out, t, tune) => {
      say(ctx, out, t, {
        length: 1.1,
        tune: [
          [0, 190 * tune],
          [0.4, 390 * tune],
          [0.7, 300 * tune],
          [1.1, 520 * tune],
        ],
        mouth: [350, 800],
        mouthTo: [600, 1200],
        type: 'triangle',
        gain: 0.8,
        attack: 0.15,
      });
      rush(ctx, out, t, {
        at: 0.45,
        length: 1.1,
        frequency: 1200,
        to: 3400,
        q: 0.6,
        gain: 0.35,
        attack: 0.12,
      });
    },
  ],
  dino: [
    0.85,
    1,
    (ctx, out, t, tune) => {
      say(ctx, out, t, {
        length: 0.55,
        tune: [
          [0, 190 * tune],
          [0.2, 330 * tune],
          [0.55, 210 * tune],
        ],
        mouth: [450, 1200],
        mouthTo: [800, 1600],
        gain: 0.6,
        wobble: [24, 0.55],
        attack: 0.06,
      });
      play(ctx, out, t, { at: 0.62, length: 0.16, frequency: 500, to: 900, gain: 0.35 });
      play(ctx, out, t, { at: 0.78, length: 0.18, frequency: 640, to: 1150, gain: 0.35 });
    },
  ],
  balloon: [
    0.7,
    1.4,
    (ctx, out, t, tune) => {
      rush(ctx, out, t, {
        length: 0.9,
        frequency: 380,
        to: 1100,
        q: 0.7,
        gain: 0.55,
        attack: 0.18,
      });
      [0, 4, 7, 11, 14].forEach((n, i) =>
        play(ctx, out, t, {
          at: 0.3 + i * 0.13,
          length: 0.5,
          frequency: pitch(n + 7) * tune,
          gain: 0.3,
          pluck: true,
        }),
      );
    },
  ],
  plane: [
    0.65,
    1.35,
    (ctx, out, t, tune) => {
      const buzz = ctx.createBiquadFilter();
      buzz.type = 'lowpass';
      buzz.frequency.value = 900;
      buzz.connect(out);
      for (const [at, from, to] of [
        [0, 170, 330],
        [0.42, 330, 190],
        [0.84, 190, 290],
      ] as const)
        play(ctx, buzz, t, {
          at,
          length: 0.44,
          frequency: from * tune,
          to: to * tune,
          type: 'sawtooth',
          gain: 0.5,
          attack: 0.05,
        });
    },
  ],
  twinkle: [
    0.65,
    0.85,
    (ctx, out, t, tune, turn) =>
      [24, 28, 31, 35, 36].forEach((n, i) =>
        play(ctx, out, t, {
          at: i * 0.075,
          length: 0.4,
          frequency: pitch(n + ((turn % 3) - 1) * 2) * tune,
          gain: 0.3,
          attack: 0.003,
          pluck: true,
        }),
      ),
  ],
  tower: [
    0.75,
    1.1,
    (ctx, out, t, tune, turn) => {
      // Lift music: up one time, down the next.
      const notes = [0, 2, 4, 7, 9, 12, 14, 16];
      if (turn % 2) notes.reverse();
      notes.forEach((n, i) =>
        play(ctx, out, t, {
          at: i * 0.085,
          length: 0.3,
          frequency: pitch(n + 12) * tune,
          type: 'triangle',
          gain: 0.35,
          attack: 0.004,
          pluck: true,
        }),
      );
    },
  ],
  shop: [
    0.6,
    1,
    (ctx, out, t, tune) => {
      rush(ctx, out, t, { length: 0.06, frequency: 3200, gain: 0.4 });
      rush(ctx, out, t, { at: 0.09, length: 0.06, frequency: 2400, gain: 0.4 });
      for (const [at, n] of [
        [0.16, 24],
        [0.24, 28],
        [0.34, 31],
      ] as const)
        play(ctx, out, t, {
          at,
          length: 0.55,
          frequency: pitch(n) * tune,
          gain: 0.32,
          attack: 0.003,
          pluck: true,
        });
    },
  ],
  station: [
    0.65,
    1.5,
    (ctx, out, t) => {
      melody(
        ctx,
        out,
        t,
        0.2,
        [
          [0, 7],
          [1, 11],
          [2, 14],
          [3, 19],
        ],
        { length: 0.75, gain: 0.38, attack: 0.004, pluck: true },
      );
    },
  ],
  // A friendly two-tone horn, low then high.
  sTrain: [
    0.7,
    1.15,
    (ctx, out, t, tune) => {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1500;
      filter.connect(out);
      for (const [at, length, n] of [
        [0, 0.36, 2],
        [0.38, 0.7, 7],
      ] as const)
        for (const [up, gain] of [
          [0, 0.3],
          [4, 0.22],
          [-12, 0.2],
        ] as const)
          play(ctx, filter, t, {
            at,
            length,
            frequency: pitch(n + up) * tune,
            type: 'sawtooth',
            gain,
            attack: 0.03,
          });
    },
  ],
  // An electric motor that speeds up in soft steps and glides away.
  metro: [
    0.75,
    1.9,
    (ctx, out, t, tune) => {
      const steps = [-5, 0, 4, 7];
      steps.forEach((n, i) => {
        const f = pitch(n) * tune;
        const last = i === steps.length - 1;
        const note = { at: i * 0.24, length: last ? 1.1 : 0.27, attack: 0.07 };
        play(ctx, out, t, { ...note, frequency: f, to: f * 1.06, type: 'triangle', gain: 0.4 });
        play(ctx, out, t, { ...note, frequency: f * 2.01, to: f * 2.14, gain: 0.14 });
      });
      rush(ctx, out, t, { length: 1.8, frequency: 500, to: 1500, q: 0.8, gain: 0.2, attack: 0.5 });
    },
  ],
  // Ding ding, a real bell with a bit of brass in it.
  tram: [
    0.7,
    1.25,
    (ctx, out, t, tune, turn) => {
      const times = turn % 2 ? [0, 0.17, 0.34] : [0, 0.22];
      for (const at of times)
        for (const [ratio, gain, length] of [
          [1, 0.36, 0.8],
          [2.76, 0.14, 0.4],
          [5.4, 0.06, 0.16],
        ] as const)
          play(ctx, out, t, {
            at,
            length,
            frequency: pitch(17) * tune * ratio,
            gain,
            attack: 0.002,
            pluck: true,
          });
    },
  ],
  barrier: [
    0.6,
    1.3,
    (ctx, out, t) => {
      for (let i = 0; i < 4; i++)
        for (const [ratio, gain] of [
          [1, 0.36],
          [2.4, 0.1],
        ] as const)
          play(ctx, out, t, {
            at: i * 0.27,
            length: 0.4,
            frequency: pitch(i % 2 ? 12 : 16) * ratio,
            type: 'triangle',
            gain,
            attack: 0.002,
            pluck: true,
          });
    },
  ],
  // A small engine that coughs, and a cheerful toot.
  diesel: [
    0.7,
    1.35,
    (ctx, out, t, tune) => {
      for (let i = 0; i < 7; i++)
        play(ctx, out, t, {
          at: i * 0.085,
          length: 0.08,
          frequency: (105 + i * 9) * tune,
          to: (75 + i * 9) * tune,
          type: 'square',
          gain: 0.3,
          attack: 0.004,
          pluck: true,
        });
      for (const [at, length] of [
        [0.66, 0.14],
        [0.86, 0.42],
      ] as const)
        for (const n of [4, 9])
          play(ctx, out, t, {
            at,
            length,
            frequency: pitch(n) * tune,
            type: 'triangle',
            gain: 0.36,
            attack: 0.02,
          });
    },
  ],
  // The old engine: one long breathy note that slides up and down.
  whistle: [
    0.7,
    1.7,
    (ctx, out, t, tune) => {
      for (const [n, gain] of [
        [12, 0.3],
        [15.8, 0.22],
        [19, 0.16],
      ] as const) {
        const f = pitch(n) * tune;
        const note = { type: 'triangle' as const, gain };
        play(ctx, out, t, { ...note, at: 0, length: 0.2, frequency: f * 0.86, to: f });
        play(ctx, out, t, { ...note, at: 0.18, length: 0.75, frequency: f, attack: 0.02 });
        play(ctx, out, t, { ...note, at: 0.91, length: 0.32, frequency: f, to: f * 0.8 });
      }
      rush(ctx, out, t, {
        length: 1.6,
        frequency: 3000,
        to: 1800,
        q: 0.6,
        gain: 0.2,
        attack: 0.08,
      });
    },
  ],
  // Buffers bumping into each other, all along a row of wagons.
  clank: [
    0.7,
    1.1,
    (ctx, out, t, tune) => {
      for (let i = 0; i < 4; i++) {
        const at = i * 0.17;
        for (const [ratio, gain] of [
          [1, 0.4],
          [1.52, 0.22],
          [2.63, 0.12],
        ] as const)
          play(ctx, out, t, {
            at,
            length: 0.32,
            frequency: 330 * tune * ratio * (1 - i * 0.05),
            type: 'triangle',
            gain: gain * (1 - i * 0.15),
            attack: 0.002,
            pluck: true,
          });
        rush(ctx, out, t, { at, length: 0.07, frequency: 1900, gain: 0.4 });
      }
    },
  ],
  // Whirr, and a big soft heap of snow.
  plough: [
    0.75,
    1.5,
    (ctx, out, t, tune) => {
      const f = 150 * tune;
      play(ctx, out, t, {
        at: 0,
        length: 0.7,
        frequency: f,
        to: f * 2.6,
        type: 'triangle',
        gain: 0.4,
      });
      play(ctx, out, t, {
        at: 0.65,
        length: 0.7,
        frequency: f * 2.6,
        to: f,
        type: 'triangle',
        gain: 0.4,
      });
      rush(ctx, out, t, { length: 0.9, frequency: 700, to: 2600, q: 0.6, gain: 0.45, attack: 0.3 });
      rush(ctx, out, t, { at: 0.75, length: 0.7, frequency: 1600, to: 400, q: 0.6, gain: 0.5 });
    },
  ],
  // Water, brushes and rising bubbles.
  wash: [
    0.7,
    1.7,
    (ctx, out, t) => {
      for (let i = 0; i < 4; i++)
        rush(ctx, out, t, {
          at: i * 0.3,
          length: 0.36,
          frequency: i % 2 ? 1300 : 2100,
          to: i % 2 ? 2100 : 1300,
          q: 0.7,
          gain: 0.4,
          attack: 0.12,
        });
      [0, 5, 3, 9, 7, 14, 12].forEach((n, i) =>
        play(ctx, out, t, {
          at: 0.2 + i * 0.19,
          length: 0.13,
          frequency: pitch(n + 2),
          to: pitch(n + 9),
          gain: 0.36,
          attack: 0.004,
          pluck: true,
        }),
      );
    },
  ],
};

const turns = new Map<LifeSound, number>();

/** The same `seed` always has the same pitch, and tapping it again restarts its sound. */
export function playLifeSound(kind: LifeSound, seed = ''): void {
  const [volume, length, perform] = LIFE[kind];
  const voice = openVoice(`${kind}:${seed}`, volume, length);
  if (!voice) return;
  const turn = turns.get(kind) ?? 0;
  turns.set(kind, turn + 1);
  const tune = seed ? 2 ** (((hashString(seed) % 9) - 4) / 12) : 1;
  perform(voice.ctx, voice.out, voice.t, tune, turn);
}
