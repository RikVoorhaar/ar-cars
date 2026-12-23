import type { SoundKind } from '../shared/vehicles/types.ts';
import { hashString } from './town/random.ts';

/**
 * All sounds, synthesized with Web Audio. Silent until `unlockAudio` has been called from a tap.
 */
const MASTER_VOLUME = 0.5;
const MAX_VOICES = 6;

interface Voice {
  key: string;
  out: GainNode;
  until: number;
}

let context: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;
let voices: Voice[] = [];

/** Call inside a user gesture; calling it again is harmless and revives interrupted audio. */
export function unlockAudio(): void {
  if (context) {
    resume();
    return;
  }
  if (typeof AudioContext === 'undefined') return;
  // Without this, the iPhone's silent switch mutes Web Audio.
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  if (session) session.type = 'playback';

  context = new AudioContext();
  master = context.createGain();
  master.gain.value = muted ? 0 : MASTER_VOLUME;
  const limiter = context.createDynamicsCompressor();
  limiter.threshold.value = -14;
  limiter.knee.value = 6;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.15;
  master.connect(limiter).connect(context.destination);

  // Phone calls, Siri and the lock screen interrupt audio; the next chance brings it back.
  document.addEventListener('visibilitychange', resume);
  window.addEventListener('pointerdown', resume, true);
  window.addEventListener('touchend', resume, true);
  resume();
}

function resume(): void {
  if (!context || document.visibilityState !== 'visible') return;
  if (context.state !== 'running' && context.state !== 'closed')
    void context.resume().catch(() => {});
}

export function setMuted(value: boolean): void {
  muted = value;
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
    resume();
    // Sounds scheduled while suspended would all play at once later. The first tap may still be waking it.
    if (context.currentTime > 0) return null;
  }
  const t = context.currentTime + 0.005;
  voices = voices.filter((v) => v.until > t);
  const same = voices.filter((v) => v.key === key);
  const surplus =
    voices.length - same.length >= MAX_VOICES
      ? voices.filter((v) => v.key !== key).slice(0, 1)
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

interface Note {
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

/** Semitones above middle C. */
const pitch = (semitones: number) => 261.63 * 2 ** (semitones / 12);

export function playVehicleSound(kind: SoundKind, seed: string): void {
  const hash = hashString(seed);
  // Every car has its own voice: up to four semitones higher or lower.
  const tune = 2 ** (((hash % 9) - 4) / 12);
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
