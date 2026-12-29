/**
 * Small building blocks for sounds made in code. Plain arrays of samples, so the
 * same sound can be checked in a test and played in the game.
 */
export const RATE = 24000;

export const buffer = (seconds: number): Float32Array => new Float32Array(Math.round(seconds * RATE));

/** Value at `t` seconds of a line through `[time, value]` points. */
export function line(points: [number, number][], t: number): number {
  // Asked once for every sample, so nothing is allocated here.
  let next = 0;
  while (next < points.length && points[next]![0] <= t) next++;
  if (next === 0) return points[0]![1];
  if (next === points.length) return points[next - 1]![1];
  const before = points[next - 1]!;
  const after = points[next]!;
  return before[1] + ((after[1] - before[1]) * (t - before[0])) / (after[0] - before[0]);
}

/** Fixed sequence: noise needs no real randomness. */
export function noise(length: number): Float32Array {
  const out = new Float32Array(length);
  for (let i = 0, n = 7; i < length; i++) {
    n = (n * 48271) % 2147483647;
    out[i] = (n / 2147483647) * 2 - 1;
  }
  return out;
}

export type Shape = 'sine' | 'saw' | 'square';

/** An oscillator whose pitch in Hz may change over time. */
export function tone(seconds: number, shape: Shape, pitch: (t: number) => number): Float32Array {
  const out = buffer(seconds);
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    phase = (phase + pitch(i / RATE) / RATE) % 1;
    out[i] = shape === 'sine' ? Math.sin(2 * Math.PI * phase) : shape === 'saw' ? 2 * phase - 1 : phase < 0.5 ? 1 : -1;
  }
  return out;
}

/** A band-pass whose middle may move, peak gain 1. */
export function band(input: Float32Array, centre: number | ((t: number) => number), q: number): Float32Array {
  const out = new Float32Array(input.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < input.length; i++) {
    const w = (2 * Math.PI * (typeof centre === 'number' ? centre : centre(i / RATE))) / RATE;
    const alpha = Math.sin(w) / (2 * q);
    const y = (alpha * (input[i] - x2) + 2 * Math.cos(w) * y1 - (1 - alpha) * y2) / (1 + alpha);
    x2 = x1;
    x1 = input[i];
    y2 = y1;
    y1 = y;
    out[i] = y;
  }
  return out;
}

export function lowpass(input: Float32Array, cutoff: number): Float32Array {
  const k = 1 - Math.exp((-2 * Math.PI * cutoff) / RATE);
  let y = 0;
  return input.map((x) => (y += k * (x - y)));
}

/** Multiplies by a loudness line. */
export const shape = (input: Float32Array, points: [number, number][]): Float32Array =>
  input.map((x, i) => x * line(points, i / RATE));

/** Adds `part` into `out`, starting at `at` seconds. */
export function add(out: Float32Array, part: Float32Array, at = 0, gain = 1): Float32Array {
  const from = Math.round(at * RATE);
  for (let i = 0; i < part.length && from + i < out.length; i++) out[from + i] += part[i] * gain;
  return out;
}

/** Scales the loudest sample to `peak`, so nothing clips. */
export function level(input: Float32Array, peak: number): Float32Array {
  let max = 0;
  for (const x of input) max = Math.max(max, Math.abs(x));
  return max ? input.map((x) => (x * peak) / max) : input;
}
