/**
 * Engines for a phone speaker, which plays almost nothing under 300 Hz. The
 * harmonics come from the recording itself and are baked into its buffer, so
 * they rise and fall with its pitch and cost nothing while driving. The low part
 * stays for headphones.
 */

/** RMS from 300 to 3000 Hz that every engine buffer is brought to. */
const PRESENCE = 0.1;
/** Below this a recording only uses up headroom, Hz. */
const RUMBLE = 70;
/** How hard the recording is pushed into the curve that makes the harmonics. */
const DRIVE = 8;

/** A second order filter, run twice over so that the loop has no seam. */
function filter(data: Float32Array, rate: number, type: 'high' | 'low', hz: number): Float32Array {
  const w = (2 * Math.PI * hz) / rate;
  const alpha = Math.sin(w) / Math.SQRT2;
  const c = Math.cos(w);
  const b1 = type === 'high' ? -(1 + c) : 1 - c;
  const b0 = Math.abs(b1) / 2;
  const out = new Float32Array(data.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < data.length; i++) {
      const x = data[i]!;
      const y = (b0 * x + b1 * x1 + b0 * x2 + 2 * c * y1 - (1 - alpha) * y2) / (1 + alpha);
      x2 = x1;
      x1 = x;
      y2 = y1;
      y1 = y;
      out[i] = y;
    }
  }
  return out;
}

const speakerBand = (data: Float32Array, rate: number): Float32Array =>
  filter(filter(data, rate, 'high', 300), rate, 'low', 3000);

const speakerLevel = (data: Float32Array, rate: number): number =>
  Math.sqrt(speakerBand(data, rate).reduce((sum, x) => sum + x * x, 0) / data.length);

/** The same loop, as loud on a small speaker as every other engine. */
export function presence(data: Float32Array, rate: number): Float32Array {
  const body = filter(data, rate, 'high', RUMBLE);
  const own = speakerLevel(body, rate);
  if (own >= PRESENCE) return body.map((x) => (x * PRESENCE) / own);
  const peak = body.reduce((max, x) => Math.max(max, Math.abs(x)), 0) || 1;
  const rich = speakerBand(body.map((x) => Math.tanh((DRIVE * x) / peak)), rate);
  const added = speakerLevel(rich, rate);
  if (!added) return body;
  const mix = Math.sqrt(PRESENCE ** 2 - own ** 2) / added;
  return body.map((x, i) => x + mix * rich[i]!);
}
