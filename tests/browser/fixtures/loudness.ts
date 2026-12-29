/**
 * The game's own sound graph, rendered off line and measured by frequency band.
 * A phone speaker gives almost nothing under 300 Hz, so the level that counts is
 * the one from 300 to 3000 Hz.
 */
import type { Frame } from '../../../src/audio/cues.ts';
import { Player } from '../../../src/audio/player.ts';
import { VEHICLES } from '../../../src/sim/vehicle/index.ts';
import type { VehicleId } from '../../../src/sim/types.ts';

/** A phone runs at this. */
const RATE = 48000;
const SECONDS = 1.5;
/** Loops need this long to reach their level. */
const SETTLE = 0.3;

const BANDS = { low: [0, 150], lowMid: [150, 400], mid: [400, 1000], high: [1000, 3000], top: [3000, 12000], phone: [300, 3000] } as const;
export type Levels = Record<keyof typeof BANDS | 'peak', number>;

export interface Scene {
  vehicle: VehicleId;
  frame: Partial<Frame>;
  /** Seconds from the start over which the level is taken. */
  window?: [number, number];
  /** Birds are a background of their own and would hide what is measured. */
  birds?: boolean;
}

/** Power spectrum in place, radix 2. */
function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j]!, re[i]!];
      [im[i], im[j]] = [im[j]!, im[i]!];
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const step = (-2 * Math.PI) / size;
    for (let start = 0; start < n; start += size) {
      for (let k = 0; k < size / 2; k++) {
        const c = Math.cos(step * k);
        const s = Math.sin(step * k);
        const a = start + k;
        const b = a + size / 2;
        const x = re[b]! * c - im[b]! * s;
        const y = re[b]! * s + im[b]! * c;
        re[b] = re[a]! - x;
        im[b] = im[a]! - y;
        re[a] = re[a]! + x;
        im[a] = im[a]! + y;
      }
    }
  }
}

/** RMS in each band in dB below full scale, of `data` padded to a power of two. */
function bands(data: Float32Array): Omit<Levels, 'peak'> {
  let n = 1;
  while (n < data.length) n *= 2;
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  re.set(data);
  fft(re, im);
  const out = {} as Omit<Levels, 'peak'>;
  for (const [name, [from, to]] of Object.entries(BANDS)) {
    let power = 0;
    for (let i = Math.ceil((from * n) / RATE); i < (to * n) / RATE && i <= n / 2; i++) power += re[i]! ** 2 + im[i]! ** 2;
    out[name as keyof typeof BANDS] = 10 * Math.log10((2 * power) / (n * data.length) + 1e-20);
  }
  return out;
}

const quiet: Frame = {
  rpm: null, throttle: 0, brake: 0, speed: 0, horn: false, buzzer: false, gravel: 0,
  squeal: false, rain: false, hush: false, others: [], shots: [], chips: [], noAnswer: false,
};

async function measure({ vehicle, frame, window: [from, to] = [SETTLE, SECONDS], birds }: Scene): Promise<Levels> {
  const context = new OfflineAudioContext(2, RATE * SECONDS, RATE);
  Object.assign(window, { AudioContext: function () { return context; } });
  const player = new Player('/');
  await player.unlock();
  if (!birds) (player as unknown as { buffers: Map<string, AudioBuffer> }).buffers.delete('birds');
  player.render({ ...quiet, ...frame }, VEHICLES[vehicle]);
  const rendered = await context.startRendering();
  const left = rendered.getChannelData(0);
  const right = rendered.getChannelData(1);
  let peak = 0;
  for (let i = 0; i < left.length; i++) peak = Math.max(peak, Math.abs(left[i]!), Math.abs(right[i]!));
  // A phone has one speaker.
  const mono = left.slice(from * RATE, to * RATE).map((x, i) => (x + right[Math.round(from * RATE) + i]!) / 2);
  return { ...bands(mono), peak: 20 * Math.log10(peak + 1e-10) };
}

Object.assign(window, { measure });
export type Measure = typeof measure;
