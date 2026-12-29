/** Sounds for which no file with a usable licence fitted. */
import { add, band, buffer, level, lowpass, noise, RATE, shape, tone } from './dsp.ts';

/** A buzzer horn: two square waves a little apart. */
function horn(low: number, high: number, cutoff: number, seconds = 0.8): Float32Array {
  const out = tone(seconds, 'square', () => low);
  add(out, tone(seconds, 'square', () => high), 0, 0.8);
  return level(shape(lowpass(out, cutoff), [[0, 0], [0.02, 1], [seconds - 0.05, 1], [seconds, 0]]), 0.7);
}

/** One short single-cylinder putter, a whole number of firings, so it loops. */
function engineAuto(): Float32Array {
  const out = buffer(1);
  for (let i = 0; i < 24; i++) {
    const pop = add(lowpass(noise(RATE / 30), 900), tone(1 / 30, 'sine', () => 110), 0, 0.8);
    add(out, shape(pop, [[0, 0], [0.002, 1], [1 / 30, 0]]), i / 24, i % 2 ? 0.85 : 1);
  }
  return level(out, 0.8);
}

/** One sweep there and back: rubber on glass. */
function wiper(): Float32Array {
  const out = buffer(0.9);
  for (const [at, from, to] of [[0, 600, 1500], [0.45, 1500, 600]]) {
    const swish = band(noise(RATE * 0.4), (t) => from + (to - from) * (t / 0.4), 3);
    add(out, shape(swish, [[0, 0], [0.12, 1], [0.3, 0.7], [0.4, 0]]), at);
  }
  return level(out, 0.35);
}

function click(out: Float32Array, at: number, hz: number, gain: number): void {
  const snap = add(band(noise(RATE * 0.04), hz, 4), tone(0.04, 'sine', () => hz), 0, 0.3);
  add(out, shape(snap, [[0, 1], [0.008, 0.4], [0.04, 0]]), at, gain);
}

/** The tongue goes in, then latches. */
function belt(): Float32Array {
  const out = buffer(0.25);
  click(out, 0, 1800, 0.5);
  click(out, 0.11, 3200, 1);
  return level(out, 0.6);
}

/** Three clucks and a longer last one. */
function hen(): Float32Array {
  const out = buffer(1.2);
  for (const [at, seconds, from] of [[0, 0.08, 520], [0.18, 0.08, 500], [0.36, 0.08, 540], [0.62, 0.45, 600]]) {
    const call = tone(seconds, 'saw', (t) => from * (1 + 0.5 * Math.sin((Math.PI * t) / seconds)));
    add(out, shape(band(call, 1100, 3), [[0, 0], [0.015, 1], [seconds * 0.7, 0.6], [seconds, 0]]), at);
  }
  return level(out, 0.5);
}

/** Tap and star are one family: short soft bells. */
function bell(seconds: number, notes: [at: number, hz: number][], peak: number): Float32Array {
  const out = buffer(seconds);
  for (const [at, hz] of notes) {
    const ring = add(tone(seconds - at, 'sine', () => hz), tone(seconds - at, 'sine', () => hz * 2), 0, 0.2);
    add(out, shape(ring, [[0, 0], [0.004, 1], [(seconds - at) * 0.3, 0.35], [seconds - at, 0]]), at);
  }
  return level(out, peak);
}

/** A crossing bell: one struck stroke, repeated by the cue. */
function crossingBell(): Float32Array {
  return bell(0.45, [[0, 1175], [0, 1490]], 0.45);
}

/** Wheels over rail joints: two dull knocks in a low rumble. */
function train(): Float32Array {
  const out = add(buffer(0.6), shape(lowpass(noise(RATE * 0.6), 220), [[0, 0.5], [0.3, 0.8], [0.6, 0.5]]));
  for (const at of [0, 0.16]) add(out, shape(band(noise(RATE * 0.08), 500, 2), [[0, 1], [0.08, 0]]), at, 1.5);
  return level(out, 0.6);
}

export const EFFECTS = {
  crossingBell,
  train,
  hornScooter: () => horn(510, 640, 3500),
  hornMotorcycle: () => horn(420, 520, 3000),
  hornAuto: () => horn(330, 350, 1800),
  hornLorry: () => horn(175, 220, 1600),
  engineAuto,
  wiper,
  belt,
  hen,
  tap: () => bell(0.09, [[0, 880]], 0.3),
  star: () => bell(0.5, [[0, 1047], [0.08, 1568]], 0.55),
};
export type EffectId = keyof typeof EFFECTS;
