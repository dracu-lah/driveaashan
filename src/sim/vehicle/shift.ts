/**
 * The gear the vehicle is in, its engine speed and the change being made. The
 * automatic's forces never read any of it, so in `auto` it only shows. In
 * `choose` the player picks the gear, which limits the drive force. A step
 * makes no new objects.
 */
import type { Vehicle, DriveInput, GearControl, GearRequest, PlayerState, ShiftKind, ShiftPart, ShiftScript, ShiftState, TextKey } from '../types.ts';

/** Below this speed a braked vehicle goes to neutral: 7 km/h. */
const STOP_SPEED = 7 / 3.6;
/** A chosen gear above first does not pull away: 3 km/h. */
const AWAY_SPEED = 3 / 3.6;
/** Wait before the next change, and before one back the other way. */
const GAP = 0.4;
const BACK_GAP = 2;
const RPM_SMOOTH = 0.12;
const RPM_STEP = 400;
const RPM_MOVE_OFF = 900;
const REDLINE = 6000;
const CUT_OUT = 6500;
/** The engine labours this close over idle, and a gear is too high once it has for this long, s. Our own figures. */
const LABOUR_OVER_IDLE = 150;
const LABOUR_AFTER = 1;
/** Above this engine speed a gear is too low. A big diesel is changed up sooner, at this much of its peak speed. */
const SHIFT_UP_RPM = 4000;
const DIESEL_SHIFT_UP = 1.5;
/** First gear is for moving off: still in it above this under the accelerator, it is time to change up, km/h. Our own figure. */
const FIRST_KMH = 15;
/** The exhaust brake holds a load in the gears that suit this speed downhill, km/h. Our own figure. */
const HOLD_KMH = 25;
/** Highest engine speed a low gear is taken at: rated power speed, as listed by the maker. */
export const HOLD_RPM = 2400;

/** The vehicle's gearbox. */
export function controlOf(vehicle: Vehicle): GearControl {
  return vehicle.gearControl;
}

export function createShift(): ShiftState {
  return { kind: null, t: 0, from: 0, to: 0, clutch: 0, lift: 0, count: 0, since: BACK_GAP, stallFor: 0, startFor: 0, refused: 0, labourFor: 0 };
}

/** Engine speed the road speed asks of a gear; 0 in neutral. */
export function roadRpm(vehicle: Vehicle, gear: number, speed: number): number {
  if (gear === 0) return 0;
  const ratio = gear < 0 ? vehicle.reverseGear : vehicle.gears[gear - 1];
  return ((Math.abs(speed) / vehicle.wheelRadius) * ratio * vehicle.finalDrive * 30) / Math.PI;
}

/** Most force at the wheels a forward gear gives. Neutral counts as first, which is being engaged. */
export function gearForce(vehicle: Vehicle, gear: number, speed: number): number {
  // Stepless: no gear to limit the drive.
  if (vehicle.gears.length === 0) return Infinity;
  const used = Math.max(1, gear);
  if (used > 1 && Math.abs(speed) < AWAY_SPEED) return 0;
  const { peakNm, peakRpm, idleRpm } = vehicle.engine;
  const rpm = Math.max(idleRpm, roadRpm(vehicle, used, speed));
  let share: number;
  if (rpm < peakRpm) share = 0.7 + (0.3 * (rpm - idleRpm)) / (peakRpm - idleRpm);
  else if (rpm < REDLINE) share = 1 - (0.2 * (rpm - peakRpm)) / (REDLINE - peakRpm);
  else share = 0.8 * Math.max(0, (CUT_OUT - rpm) / (CUT_OUT - REDLINE));
  return (share * peakNm * vehicle.gears[used - 1] * vehicle.finalDrive * vehicle.efficiency) / vehicle.wheelRadius;
}

/** The highest gear that still holds a load on a long slope. */
export function holdTopGear(vehicle: Vehicle): number {
  let gear = 1;
  while (gear < vehicle.gears.length && roadRpm(vehicle, gear, HOLD_KMH / 3.6) > HOLD_RPM) gear++;
  return gear;
}

/** Counts how long the engine has laboured under the accelerator. */
export function stepLabour(player: PlayerState, vehicle: Vehicle, dt: number): void {
  const labouring = player.gear > 1 && player.throttle > 0 && roadRpm(vehicle, player.gear, player.speed) < vehicle.engine.idleRpm + LABOUR_OVER_IDLE;
  player.shift.labourFor = labouring ? player.shift.labourFor + dt : 0;
}

/** The word for a badly chosen gear, or for one the manual refused. */
export function gearAdvice(player: PlayerState, vehicle: Vehicle): TextKey | null {
  if (player.shift.refused > 0) return 'gears.clutchFirst';
  if (player.holdSpeed) return vehicle.retarderNm && player.gear > holdTopGear(vehicle) ? 'bus.high_gear' : null;
  const rpm = roadRpm(vehicle, player.gear, player.speed);
  if (player.shift.labourFor >= LABOUR_AFTER) return 'gears.tooHigh';
  const up = vehicle.family === 'heavy' ? Math.min(SHIFT_UP_RPM, vehicle.engine.peakRpm * DIESEL_SHIFT_UP) : SHIFT_UP_RPM;
  const longInFirst = player.gear === 1 && player.throttle > 0 && Math.abs(player.speed) > FIRST_KMH / 3.6;
  if (player.gear > 0 && player.gear < vehicle.gears.length && (rpm > up || longInFirst)) return 'gears.shiftUp';
  return null;
}

/** Where each part of a script stands. One scratch copy, so sampling allocates nothing. */
export type ShiftChannels = Record<ShiftPart, number>;

/**
 * Fills `out` with each part's position at `t` of the script and returns the
 * step being done.
 */
export function sampleScript(script: ShiftScript, t: number, out: ShiftChannels): number {
  const { steps } = script;
  let left = t * scriptSeconds(script);
  out.clutch = 0;
  out.gear = 0;
  out.accelerator = 1;
  out.brake = 0;
  out.air = 0;
  let first = 0;
  for (let i = 0; i < steps.length; i++) {
    const { seconds } = steps[i];
    if (seconds === 0) continue;
    const done = Math.max(0, Math.min(1, left / seconds));
    for (let j = first; j <= i; j++) out[steps[j].part] += (steps[j].to - out[steps[j].part]) * done;
    if (left < seconds) return i;
    left -= seconds;
    first = i + 1;
  }
  return steps.length - 1;
}

export function scriptSeconds(script: ShiftScript): number {
  let total = 0;
  for (let i = 0; i < script.steps.length; i++) total += script.steps[i].seconds;
  return total;
}

function secondsBefore(script: ShiftScript, part: ShiftPart): number {
  let total = 0;
  for (let i = 0; i < script.steps.length && script.steps[i].part !== part; i++) total += script.steps[i].seconds;
  return total;
}

const channels: ShiftChannels = { clutch: 0, gear: 0, accelerator: 1, brake: 0, air: 0 };

/** The gear a vehicle rolling at this speed is in. */
function gearAt(vehicle: Vehicle, speed: number): number {
  const { up } = controlOf(vehicle);
  const kmh = Math.abs(speed) * 3.6;
  if (vehicle.gears.length === 0 || kmh < STOP_SPEED * 3.6) return 0;
  let gear = 1;
  while (gear < vehicle.gears.length && kmh > up[gear - 1]) gear++;
  return gear;
}

/** No change under way, the gear and rpm that fit the speed. */
export function resetShift(player: PlayerState, vehicle: Vehicle): void {
  const { shift } = player;
  player.gear = gearAt(vehicle, player.speed);
  player.rpm = Math.max(vehicle.engine.idleRpm, roadRpm(vehicle, player.gear, player.speed));
  shift.kind = null;
  shift.t = shift.from = shift.to = shift.clutch = shift.lift = shift.count = 0;
  shift.since = BACK_GAP;
  shift.stallFor = shift.startFor = shift.refused = shift.labourFor = 0;
}

function start(player: PlayerState, kind: ShiftKind, to: number): void {
  const { shift } = player;
  shift.kind = kind;
  shift.t = 0;
  shift.from = player.gear;
  shift.to = to;
  shift.count++;
}

function end(shift: ShiftState): void {
  shift.kind = null;
  shift.t = shift.clutch = shift.lift = 0;
  shift.since = 0;
}

/** Whether a change to `to` may start: not at once after one, nor soon straight back. */
function ready(shift: ShiftState, to: number): boolean {
  if (shift.count === 0) return true;
  const back = Math.sign(to - shift.to) !== Math.sign(shift.to - shift.from);
  return shift.since >= (back ? BACK_GAP : GAP);
}

function asked(request: GearRequest | null, gear: number, top: number): number {
  if (request === 'up') return Math.min(top, gear + 1);
  if (request === 'down') return Math.max(1, gear - 1);
  return typeof request === 'number' ? Math.max(1, Math.min(top, request)) : gear;
}

function decide(player: PlayerState, input: DriveInput, vehicle: Vehicle, choose: boolean): void {
  const { shift, selector, gear } = player;
  const control = controlOf(vehicle);
  if (selector === 'R') {
    if (gear !== -1 && shift.kind !== 'reverse') start(player, 'reverse', -1);
    return;
  }
  if (selector !== 'D' || gear < 0) {
    player.gear = 0;
    if (shift.kind) end(shift);
    if (selector !== 'D') return;
  }
  const speed = Math.abs(player.speed);
  const braked = player.brake > 0 || player.handbrake;
  if (shift.kind === 'stop') {
    if (!braked && player.throttle > 0) end(shift);
    return;
  }
  if (!choose && braked && player.gear > 0 && speed < STOP_SPEED) {
    start(player, 'stop', 0);
    return;
  }
  if (shift.kind) return;
  if (player.gear === 0) {
    if (player.throttle > 0 || (speed >= STOP_SPEED && !braked)) start(player, 'moveOff', 1);
    return;
  }
  const top = vehicle.gears.length;
  if (choose) {
    const to = asked(input.gear, gear, top);
    if (to !== gear) start(player, to > gear ? 'up' : 'down', to);
    return;
  }
  const kmh = speed * 3.6;
  if (gear < top && kmh > control.up[gear - 1]) {
    if (ready(shift, gear + 1)) start(player, 'up', gear + 1);
  } else if (gear > 1 && kmh < control.down[gear - 2] && ready(shift, gear - 1)) start(player, 'down', gear - 1);
}

/** Moves the change on, then puts the gear and pedals it has reached on the player. */
function advance(player: PlayerState, vehicle: Vehicle, dt: number): void {
  const { shift } = player;
  const script = shift.kind && controlOf(vehicle).scripts[shift.kind];
  if (!script) {
    if (shift.kind) {
      player.gear = shift.to;
      end(shift);
    } else shift.since += dt;
    return;
  }
  const total = scriptSeconds(script);
  let elapsed = shift.t * total + dt;
  // A stopping vehicle keeps the clutch down until it stands.
  if (shift.kind === 'stop' && player.speed !== 0) elapsed = Math.min(elapsed, secondsBefore(script, 'gear'));
  shift.t = Math.min(1, elapsed / total);
  sampleScript(script, shift.t, channels);
  shift.clutch = channels.clutch;
  shift.lift = 1 - channels.accelerator;
  if (channels.gear >= 1) player.gear = shift.to;
  if (shift.t >= 1 - 1e-9) end(shift);
}

function engineSpeed(player: PlayerState, vehicle: Vehicle): number {
  const { shift, speed } = player;
  const idle = vehicle.engine.idleRpm;
  let rpm = roadRpm(vehicle, player.gear, speed);
  if (shift.kind) {
    const from = roadRpm(vehicle, shift.from, speed);
    rpm = from + (roadRpm(vehicle, shift.to, speed) - from) * shift.t;
    if (shift.kind === 'moveOff') rpm = Math.max(rpm, idle + RPM_MOVE_OFF * player.throttle);
  }
  return Math.min(CUT_OUT, Math.max(idle, rpm));
}

/** Call after the drive step, which has set the selector, pedals and speed. */
export function stepShift(player: PlayerState, input: DriveInput, vehicle: Vehicle, choose: boolean, dt: number): void {
  if (controlOf(vehicle).layout === 'none') return;
  decide(player, input, vehicle, choose);
  advance(player, vehicle, dt);
  stepLabour(player, vehicle, dt);
  const change = (engineSpeed(player, vehicle) - player.rpm) * (1 - Math.exp(-dt / RPM_SMOOTH));
  player.rpm += Math.max(-RPM_STEP, Math.min(RPM_STEP, change));
}
