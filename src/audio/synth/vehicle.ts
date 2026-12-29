/** Sounds of the other vehicles' own parts, all made here. */
import { add, band, buffer, level, lowpass, noise, RATE, shape, tone } from './dsp.ts';

/** Air let out of a brake valve. */
function airHiss(): Float32Array {
  const out = band(noise(RATE * 0.6), 4200, 0.8);
  return level(shape(out, [[0, 0], [0.01, 1], [0.15, 0.5], [0.6, 0]]), 0.4);
}

/** An air door: the cylinder breathes out, then the leaves meet. */
function airDoor(): Float32Array {
  const out = buffer(0.9);
  add(out, shape(band(noise(RATE * 0.7), (t) => 2600 - 1400 * t, 1.5), [[0, 0], [0.05, 1], [0.5, 0.6], [0.7, 0]]));
  add(out, doorClunk(), 0.6, 1.2);
  return level(out, 0.5);
}

/** A hand door shutting: a low knock and the latch. */
function doorClunk(): Float32Array {
  const out = add(tone(0.22, 'sine', (t) => 140 - 250 * t), lowpass(noise(RATE * 0.05), 1800), 0, 0.7);
  return level(shape(out, [[0, 0], [0.004, 1], [0.06, 0.35], [0.22, 0]]), 0.6);
}

/** The low air warning: a flat buzz, a whole second so that it loops. */
function airBuzzer(): Float32Array {
  const out = add(tone(1, 'square', () => 620), tone(1, 'square', () => 634), 0, 0.6);
  return level(lowpass(out, 2600), 0.4);
}

/** The conductor's bell, struck twice. */
function busBell(): Float32Array {
  const out = buffer(1.1);
  for (const at of [0, 0.32]) {
    const ring = add(tone(0.75, 'sine', () => 1180), tone(0.75, 'sine', () => 3150), 0, 0.45);
    add(out, shape(ring, [[0, 0], [0.003, 1], [0.12, 0.4], [0.75, 0]]), at);
  }
  return level(out, 0.6);
}

/** An electric motor and its drive: two thin tones, a whole second so that it loops. */
function engineElectric(): Float32Array {
  const out = add(tone(1, 'sine', () => 320), tone(1, 'sine', () => 643), 0, 0.5);
  add(out, tone(1, 'saw', () => 1286), 0, 0.08);
  return level(out, 0.5);
}

/** Soft pads on a turning disc, a whole second with seven turns so that it loops. */
function brakePads(): Float32Array {
  const rub = add(band(noise(RATE), 900, 1.2), band(noise(RATE), 2300, 3), 0, 0.35);
  return level(rub.map((x, i) => x * (0.75 + 0.25 * Math.sin((2 * Math.PI * 7 * i) / RATE))), 0.6);
}

/** The springs give back as the vehicle comes to rest: a short creak and a soft knock. */
function brakeSettle(): Float32Array {
  const creak = band(tone(0.25, 'saw', (t) => 170 - 220 * t), 650, 2);
  add(creak, band(noise(RATE * 0.05), 500, 2), 0.12, 0.6);
  return level(shape(creak, [[0, 0], [0.01, 1], [0.1, 0.35], [0.13, 0.8], [0.25, 0]]), 0.45);
}

export const VEHICLE_SOUNDS = { airHiss, airDoor, doorClunk, airBuzzer, busBell, engineElectric, brakePads, brakeSettle };
export type VehicleSoundId = keyof typeof VEHICLE_SOUNDS;
