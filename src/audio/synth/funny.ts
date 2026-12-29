/**
 * The funny sounds, all made here. The voice-like ones are a buzz through three
 * formants; they copy no recording and no person.
 */
import { add, band, buffer, level, line, lowpass, noise, RATE, shape, tone } from './dsp.ts';

type Line = [number, number][];

/** A sung vowel: a buzz with vibrato through moving formants. */
export function voice(seconds: number, pitch: Line, f1: Line, f2: Line, f3 = 2600): Float32Array {
  const source = tone(seconds, 'saw', (t) => line(pitch, t) * (1 + 0.025 * Math.sin(2 * Math.PI * 5.5 * t)));
  const air = noise(source.length);
  for (let i = 0; i < source.length; i++) source[i] += air[i] * 0.08;
  const out = buffer(seconds);
  add(out, band(source, (t) => line(f1, t), 6), 0, 1);
  add(out, band(source, (t) => line(f2, t), 9), 0, 0.8);
  add(out, band(source, f3, 12), 0, 0.3);
  return out;
}

function faah(): Float32Array {
  const out = buffer(1.7);
  add(out, shape(band(noise(RATE * 0.25), 5000, 0.8), [[0, 0], [0.1, 1], [0.22, 0]]), 0, 0.25);
  const vowel = voice(1.55, [[0, 230], [0.2, 215], [1.5, 130]], [[0, 700], [0.15, 780], [1.5, 650]], [[0, 1150], [1.5, 1080]]);
  add(out, shape(vowel, [[0, 0], [0.06, 1], [0.8, 0.85], [1.55, 0]]), 0.15);
  return level(out, 0.8);
}

function trombone(): Float32Array {
  const out = buffer(2.1);
  const notes: [at: number, hz: number, seconds: number][] = [[0, 233, 0.35], [0.4, 220, 0.35], [0.8, 208, 0.35], [1.2, 196, 0.85]];
  for (const [at, hz, seconds] of notes) {
    const last = seconds > 0.5;
    const brass = tone(seconds, 'saw', (t) => hz * (1 + (last ? 0.03 * Math.sin(2 * Math.PI * 5 * t) : 0) - 0.02 * Math.max(0, 0.08 - t) * 12));
    // The mute opens and closes: "wah".
    const wah = band(brass, (t) => line([[0, 350], [seconds * 0.35, 900], [seconds, 500]], t), 2.5);
    add(out, shape(wah, [[0, 0], [0.05, 1], [seconds * 0.7, 0.8], [seconds, 0]]), at);
  }
  return level(out, 0.75);
}

function scratch(): Float32Array {
  const out = buffer(0.55);
  for (const [at, from, to, seconds] of [[0, 500, 2800, 0.16], [0.18, 2600, 350, 0.3]]) {
    const move: Line = [[0, from], [seconds, to]];
    const part = band(noise(Math.round(seconds * RATE)), (t) => line(move, t), 5);
    add(part, tone(seconds, 'saw', (t) => line(move, t) * 0.25), 0, 0.12);
    add(out, shape(part, [[0, 0], [0.02, 1], [seconds - 0.03, 0.8], [seconds, 0]]), at);
  }
  return level(out, 0.8);
}

function boing(): Float32Array {
  const pitch = (t: number) => 150 * (1 + 1.2 * Math.min(t / 0.12, 1)) * (1 + 0.25 * Math.exp(-3 * t) * Math.sin(2 * Math.PI * 13 * t));
  const out = tone(0.8, 'sine', pitch);
  add(out, tone(0.8, 'sine', (t) => pitch(t) * 2.76), 0, 0.25);
  return level(shape(out, [[0, 0], [0.01, 1], [0.3, 0.45], [0.8, 0]]), 0.8);
}

function sputter(): Float32Array {
  const out = buffer(1.3);
  // Two coughs, then pops that slow down and give up.
  for (const [at, gain] of [[0, 1], [0.22, 0.8]]) {
    const cough = add(band(noise(RATE * 0.16), 700, 1.2), band(noise(RATE * 0.16), 1500, 2), 0, 0.5);
    add(out, shape(cough, [[0, 0], [0.01, 1], [0.05, 0.4], [0.16, 0]]), at, gain);
  }
  let at = 0.48;
  for (let gap = 0.09, gain = 0.9; at < 1.2; at += gap, gap *= 1.22, gain *= 0.82) {
    const pop = add(lowpass(noise(RATE * 0.07), 600), tone(0.07, 'sine', () => 95), 0, 0.6);
    add(out, shape(pop, [[0, 1], [0.07, 0]]), at, gain);
  }
  return level(out, 0.8);
}

/** A light "ay-yo": up, then a soft landing. */
function ayyo(): Float32Array {
  const vowels = voice(
    0.75,
    [[0, 220], [0.22, 300], [0.34, 330], [0.75, 210]],
    [[0, 760], [0.18, 700], [0.3, 320], [0.5, 500]],
    [[0, 1200], [0.18, 1500], [0.3, 2200], [0.5, 900]],
  );
  return level(shape(vowels, [[0, 0], [0.03, 1], [0.24, 0.7], [0.3, 0.45], [0.4, 1], [0.75, 0]]), 0.75);
}

function fanfare(): Float32Array {
  const out = buffer(1.3);
  const notes: [number, number, number][] = [[0, 523, 0.14], [0.15, 659, 0.14], [0.3, 784, 0.14], [0.48, 1047, 0.75]];
  for (const [at, hz, seconds] of notes) {
    const brass = lowpass(tone(seconds, 'saw', () => hz), 2600);
    add(brass, tone(seconds, 'sine', () => hz * 1.5), 0, 0.25);
    add(out, shape(brass, [[0, 0], [0.02, 1], [seconds * 0.6, 0.7], [seconds, 0]]), at);
  }
  return level(out, 0.7);
}

/** A spoon against a tea glass, twice. */
function glass(): Float32Array {
  const out = buffer(0.9);
  for (const [at, gain] of [[0, 1], [0.16, 0.6]]) {
    for (const [hz, share] of [[2150, 1], [3420, 0.5], [5230, 0.25]]) {
      add(out, shape(tone(0.6, 'sine', () => hz), [[0, 0], [0.004, 1], [0.12, 0.3], [0.6, 0]]), at, gain * share);
    }
  }
  return level(out, 0.6);
}

/** A slow, proud entrance on a drum, our own pattern. */
function drums(): Float32Array {
  const out = buffer(2.1);
  for (const [at, gain] of [[0, 1], [0.45, 0.7], [0.9, 0.8], [1.12, 0.6], [1.34, 1]]) {
    const skin = tone(0.4, 'sine', (t) => 70 + 90 * Math.exp(-18 * t));
    add(skin, shape(lowpass(noise(RATE * 0.05), 1800), [[0, 1], [0.05, 0]]), 0, 0.4);
    add(out, shape(skin, [[0, 0], [0.005, 1], [0.4, 0]]), at, gain);
  }
  return level(out, 0.8);
}

/** "Correct": two bright notes, as a quiz does, in our own interval. */
function correct(): Float32Array {
  const out = buffer(0.7);
  for (const [at, hz, seconds] of [[0, 740, 0.12], [0.13, 1109, 0.5]]) {
    add(out, shape(tone(seconds, 'sine', () => hz), [[0, 0], [0.01, 1], [seconds, 0]]), at);
  }
  return level(out, 0.6);
}

/** Three plucked notes going up. */
function hello(): Float32Array {
  const out = buffer(1);
  for (const [at, hz] of [[0, 392], [0.18, 523], [0.36, 659]]) {
    const string = lowpass(tone(0.6, 'saw', () => hz), 1800);
    add(out, shape(string, [[0, 0], [0.008, 1], [0.15, 0.35], [0.6, 0]]), at);
  }
  return level(out, 0.6);
}

/** A breath let out, falling. */
function whew(): Float32Array {
  const air = band(noise(RATE * 0.7), (t) => line([[0, 2200], [0.7, 600]], t), 3);
  return level(shape(air, [[0, 0], [0.12, 1], [0.7, 0]]), 0.5);
}

/** Two tongue clicks. */
function tsk(): Float32Array {
  const out = buffer(0.35);
  for (const at of [0, 0.2]) add(out, shape(band(noise(RATE * 0.04), 4200, 2), [[0, 1], [0.04, 0]]), at);
  return level(out, 0.6);
}

/** A dry "hm?": how was that? */
function hmm(): Float32Array {
  const hum = voice(0.5, [[0, 150], [0.25, 145], [0.5, 230]], [[0, 300], [0.5, 320]], [[0, 900], [0.5, 1000]], 2200);
  return level(shape(hum, [[0, 0], [0.04, 1], [0.4, 0.8], [0.5, 0]]), 0.6);
}

/** "Hm-mm", falling: was that meant? */
function hmmDown(): Float32Array {
  const hum = voice(0.8, [[0, 210], [0.3, 205], [0.42, 150], [0.8, 125]], [[0, 310], [0.8, 290]], [[0, 950], [0.8, 850]], 2200);
  return level(shape(hum, [[0, 0], [0.04, 1], [0.3, 0.7], [0.36, 0.1], [0.45, 0.9], [0.8, 0]]), 0.6);
}

/** A long shocked rise, then it breaks off. */
function entammo(): Float32Array {
  const vowels = voice(
    0.9,
    [[0, 190], [0.6, 380], [0.9, 340]],
    [[0, 500], [0.2, 780], [0.9, 420]],
    [[0, 1800], [0.2, 1250], [0.9, 850]],
  );
  return level(shape(vowels, [[0, 0], [0.05, 0.7], [0.6, 1], [0.9, 0]]), 0.7);
}

export const FUNNY = {
  faah, trombone, scratch, boing, sputter, ayyo, fanfare,
  glass, drums, correct, hello, whew, tsk, hmm, hmmDown, entammo,
};
export type FunnyId = keyof typeof FUNNY;
