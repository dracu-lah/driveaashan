/** Engine torque, idle governor, starting and stalling. */
import type { Vehicle } from '../types.ts';

export const RADS = Math.PI / 30;
/** An engine held below this for `STALL_AFTER` seconds stops. */
export const STALL_RPM = 420;
export const STALL_AFTER = 0.03;
/** Seconds with the drive taken up before a stalled engine starts again by itself. */
export const RESTART_AFTER = 0.4;
/** Above this the accelerator gives nothing. */
export const CUT_OUT = 6500;
/** No torque from the accelerator below this. */
const CURVE_FROM = 400;
const CURVE_WIDTH = 4200;
/** Engine drag, Nm for each rpm above idle. Our own estimate; at idle the governor covers it. */
const FRICTION_PER_RPM = 0.004;
/** A two-wheeler's drag is that, scaled by its torque against the small car's. G */
const FRICTION_PEAK = 65;
/** The idle governor's most, Nm, held under the peak of a small engine. */
const GOVERNOR_MAX = 45;
const GOVERNOR_SHARE = 0.7;
const GOVERNOR_GAIN = 0.25;
/** A big diesel's governor feeds in much more, so that it creeps on the flat: share of the peak, and rpm below idle for all of it. Our own figures. */
const DIESEL_SHARE = 0.35;
const DIESEL_DROOP = 60;

/** Torque the engine gives at the clutch, Nm. */
export function engineTorque(vehicle: Vehicle, throttle: number, rpm: number): number {
  const { peakNm, peakRpm, idleRpm } = vehicle.engine;
  // A small two-wheeler peaks high up: the usual width would give nothing just above its idle.
  const off = (rpm - peakRpm) / (vehicle.family === 'twoWheeler' ? peakRpm : CURVE_WIDTH);
  const curve = rpm < CURVE_FROM || rpm > CUT_OUT ? 0 : peakNm * Math.max(0, 1 - off * off);
  const diesel = vehicle.family === 'heavy';
  const most = diesel ? DIESEL_SHARE * peakNm : Math.min(GOVERNOR_MAX, GOVERNOR_SHARE * peakNm);
  const governor = Math.max(0, Math.min(most, (idleRpm - rpm) * (diesel ? most / DIESEL_DROOP : GOVERNOR_GAIN)));
  const friction = vehicle.family === 'twoWheeler' ? (FRICTION_PER_RPM * peakNm) / FRICTION_PEAK : FRICTION_PER_RPM;
  return Math.max(throttle * curve, governor) - Math.max(0, rpm - idleRpm) * friction;
}
