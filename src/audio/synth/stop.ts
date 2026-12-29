/** The Double Stop's sounds, all made here. The voices are a buzz saying no words; they copy no person. */
import { add, band, buffer, level, lowpass, noise, RATE, shape, tone } from './dsp.ts';
import { voice } from './funny.ts';

function thunk(): Float32Array {
  const out = tone(0.3, 'sine', (t) => 120 - 200 * t);
  add(out, lowpass(noise(RATE * 0.12), 500), 0, 0.6);
  return level(shape(out, [[0, 0], [0.005, 1], [0.08, 0.4], [0.3, 0]]), 0.9);
}

/** Rubber and glass, going down in jerks. */
function squeak(seconds: number, peak: number): Float32Array {
  const out = tone(seconds, 'saw', (t) => 900 + 250 * Math.sin(2 * Math.PI * 7 * t) - 200 * t);
  return level(shape(band(out, 1900, 5), [[0, 0], [0.03, 1], [seconds * 0.6, 0.5], [seconds, 0]]), peak);
}

/** Syllables of one buzzing voice: pitch and length of each. */
function talk(syllables: [hz: number, seconds: number][], peak: number): Float32Array {
  const out = buffer(syllables.reduce((sum, [, s]) => sum + s + 0.05, 0));
  let at = 0;
  for (const [i, [hz, seconds]] of syllables.entries()) {
    const f1 = [700, 450, 600][i % 3]!;
    const word = voice(seconds, [[0, hz * 1.08], [seconds, hz * 0.92]], [[0, f1], [seconds, f1 * 0.9]], [[0, 1200], [seconds, 1500]]);
    add(out, shape(word, [[0, 0], [0.02, 1], [seconds - 0.04, 0.7], [seconds, 0]]), at);
    at += seconds + 0.05;
  }
  return level(out, peak);
}

/** A small, sheepish horn: one short tap and a shorter one. */
function sheep(): Float32Array {
  const out = buffer(0.55);
  for (const [at, seconds] of [[0, 0.2], [0.28, 0.12]] as const) {
    const beep = tone(seconds, 'square', () => 415);
    add(out, shape(lowpass(beep, 1800), [[0, 0], [0.02, 1], [seconds - 0.03, 1], [seconds, 0]]), at);
  }
  return level(out, 0.4);
}

/** Tea, drawn in with air. */
function sip(): Float32Array {
  const out = band(noise(RATE * 0.5), (t) => 1400 + 1800 * t, 4);
  return level(shape(out, [[0, 0], [0.1, 1], [0.4, 0.8], [0.5, 0]]), 0.35);
}

/** A cloth rustle, then the card: a flick, or a slap on the knee. */
function card(seconds: number, hz: number, peak: number): Float32Array {
  const out = buffer(0.22 + seconds);
  add(out, shape(band(noise(RATE * 0.2), 3000, 1), [[0, 0], [0.08, 1], [0.2, 0]]), 0, 0.25);
  const hit = add(band(noise(Math.round(RATE * seconds)), hz, 3), tone(seconds, 'sine', () => hz / 6), 0, 0.5);
  add(out, shape(hit, [[0, 1], [0.02, 0.4], [seconds, 0]]), 0.22);
  return level(out, peak);
}

export const STOP = {
  cardFlick: () => card(0.07, 2400, 0.45),
  cardSlap: () => card(0.16, 900, 0.8),
  stopThunk: thunk,
  stopShout: () => talk([[250, 0.55]], 0.85),
  stopSqueak: () => squeak(0.5, 0.35),
  stopSqueakBig: () => squeak(0.6, 0.55),
  stopScold: () => talk([[210, 0.16], [240, 0.14], [200, 0.2], [230, 0.14], [190, 0.3], [220, 0.16], [170, 0.35]], 0.7),
  stopSoft: () => talk([[170, 0.2], [185, 0.18], [160, 0.3], [150, 0.35]], 0.5),
  stopSheep: sheep,
  stopSip: sip,
} satisfies Record<string, () => Float32Array>;

export type StopId = keyof typeof STOP;
