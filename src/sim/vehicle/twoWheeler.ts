/**
 * Scooter and motorcycle. `input.brake` is the rear brake
 * and `input.frontBrake` the front one: a single pad for both sends both.
 * Every value is our estimate (E) or guess (G). Nothing here ever tips over.
 */
import type { Ground, VSafeParams, Vehicle } from '../types.ts';
import type { DriveStep, FamilyStep } from './family.ts';
import { GRAVITY, sidewaysOf, stepLean } from './lean.ts';
import { maxSteer } from './steering.ts';

/** Tyre grip on each ground. Paving is `vehicle.brake` over gravity; wet and gravel are two-wheelers 4, the rest G. */
const GRIP = { wet: 0.4, gravel: 0.3, firm: 0.6, soft: 0.35, paint: 0.45 };
const WET_PAINT = 0.3;
const WET_AY = 2;
/** The bars follow the slide as asked below this speed, m/s. G */
const QUICK_BELOW = 3;
/** Steering input per second at speed: `BARS_RATE / speed`, never under `BARS_SLOWEST`. G */
const BARS_RATE = 9;
const BARS_SLOWEST = 1.2;

const FOOT_SPEED = 3 / 3.6;
const FOOT_AFTER = 0.4;
const WALKING = 8 / 3.6;
/** Throttle under this is closed. */
const CLOSED = 0.05;
/** Brake that slows the bike while the rider dabs a foot, share of full. G */
const DAB_BRAKE = 0.3;
/** Sway per second, 1 is the foot down. All G. */
const SWAY_JERK = 2;
const SWAY_FRONT = 0.8;
const SWAY_COAST = 0.15;
const SWAY_SETTLE = 0.8;
/** Input this far from where the bars are is still smooth. */
const SMOOTH = 0.25;
/** Sway grows this much slower while the rider looks toward the exit. */
const LOOKING = 0.5;

/** How far past the grip, and for how long, before the tyre lets go. G: forgiving. */
const GRIP_MARGIN = 1.05;
const GRIP_AFTER = 0.15;

/** A stepless scooter's engine note: for sound only. */
const CVT_LOW = 3000;
const CVT_HIGH = 5500;
const CVT_SMOOTH = 0.3;

/** Worked out in `before` and read in `after` of the same step, never later. */
const now = { decel: 0, grip: 0, jerk: 0, front: 0, rpm: 0 };

function gripOf(vehicle: Vehicle, ground: Ground, rain: boolean): number {
  if (ground === 'paved') return rain ? GRIP.wet : vehicle.brake / GRAVITY;
  return ground === 'paint' && rain ? WET_PAINT : GRIP[ground];
}

/** Point-mass braking with the weight moving forward: rear only, front only, or both up to the grip. */
function braking(vehicle: Vehicle, rearGrip: number, frontGrip: number, rear: number, front: number): number {
  const { height, ahead } = vehicle.cg!;
  const length = vehicle.wheelbase;
  const rearMost = (rearGrip * GRAVITY * (length - ahead)) / (length + rearGrip * height);
  const frontMost = (frontGrip * GRAVITY * ahead) / (length - frontGrip * height);
  return Math.min(((rearGrip + frontGrip) / 2) * GRAVITY, rear * rearMost + front * frontMost);
}

/** The bars take longer to move the faster the bike goes, and come back twice as fast. */
function slowedSteer({ player, input, vehicle, conditions, dt }: DriveStep): void {
  const speed = Math.abs(player.speed);
  const most = maxSteer(vehicle, player.speed, conditions.ayMax);
  const bars = Math.sign(player.steer) * (Math.abs(player.steer) / most) ** (2 / 3);
  now.jerk = Math.max(0, Math.abs(input.steer - bars) - SMOOTH);
  if (speed <= QUICK_BELOW) return;
  const back = Math.abs(input.steer) < Math.abs(bars) ? 2 : 1;
  const reach = back * Math.max(BARS_SLOWEST, BARS_RATE / speed) * dt;
  input.steer = Math.max(bars - reach, Math.min(bars + reach, input.steer));
}

function before(step: DriveStep): void {
  const { player, input, vehicle, conditions } = step;
  const rain = conditions.brakeScale < 1;
  const rearGrip = gripOf(vehicle, conditions.ground!.rear, rain);
  const frontGrip = gripOf(vehicle, conditions.ground!.front, rain);
  now.grip = Math.min(rearGrip, frontGrip);
  if (rain) conditions.ayMax = Math.min(conditions.ayMax, WET_AY);
  now.front = input.frontBrake;
  now.rpm = player.rpm;
  player.pedal = Math.max(input.brake, input.frontBrake);

  let rear = input.brake;
  if (player.footDown && player.sway >= 1 && Math.abs(player.speed) >= FOOT_SPEED) {
    input.throttle = 0;
    rear = Math.max(rear, DAB_BRAKE);
  }
  now.decel = braking(vehicle, rearGrip, frontGrip, rear, input.frontBrake);
  // The shared drive has one pedal, and the grips above already count the rain.
  input.brake = Math.max(0, now.decel - vehicle.rolling * GRAVITY) / vehicle.brake;
  conditions.brakeScale = 1;
  slowedSteer(step);
}

function putFootDown({ player, events }: DriveStep): void {
  player.footDown = true;
  events.push({ type: 'footDown' });
}

/** Slow balance and the foot. Only under walking pace, and never a fall. */
function balance(step: DriveStep): void {
  const { player, conditions, dt } = step;
  const speed = Math.abs(player.speed);
  const open = player.throttle >= CLOSED;
  // Under this the bike is standing unless the rider is driving it.
  const standing = speed < FOOT_SPEED && !open;

  // A dab: the foot stays out until the bike is nearly still.
  if (player.footDown && player.sway >= 1) {
    if (speed < FOOT_SPEED) player.sway = 0;
    return;
  }
  if (speed >= WALKING || standing || player.footDown) {
    player.sway = Math.max(0, player.sway - SWAY_SETTLE * dt);
  } else {
    const unsettled = SWAY_JERK * now.jerk + SWAY_FRONT * now.front + (open ? 0 : SWAY_COAST);
    const grow = conditions.looksToExit ? unsettled * LOOKING : unsettled;
    const settle = open && now.jerk === 0 && now.front === 0 ? SWAY_SETTLE : 0;
    player.sway = Math.max(0, Math.min(1, player.sway + (grow - settle) * dt));
    if (player.sway >= 1) {
      putFootDown(step);
      return;
    }
  }
  if (player.footDown && (speed >= FOOT_SPEED || open)) player.footDown = false;
}

/** `slowFor` times the foot under `FOOT_SPEED`, `overFor` the tyre above it. */
function footAndGrip(step: DriveStep): void {
  const { player, vehicle, events, dt } = step;
  const speed = Math.abs(player.speed);
  const slow = speed < FOOT_SPEED;
  player.slowFor = slow && player.throttle < CLOSED ? player.slowFor + dt : 0;
  if (slow) {
    player.overFor = 0;
    if (!player.footDown && player.slowFor >= FOOT_AFTER) putFootDown(step);
    return;
  }
  const need = Math.hypot(now.decel, sidewaysOf(vehicle, speed, player.steer));
  if (now.decel === 0 || need <= now.grip * GRAVITY * GRIP_MARGIN) {
    player.overFor = 0;
    return;
  }
  const was = player.overFor;
  player.overFor += dt;
  if (was < GRIP_AFTER && player.overFor >= GRIP_AFTER) events.push({ type: 'gripLost' });
}

function after(step: DriveStep): void {
  const { player, vehicle, dt } = step;
  player.brake = player.pedal;
  player.lean = stepLean(player.lean, vehicle, player.speed, player.steer, dt);
  balance(step);
  footAndGrip(step);
  if (vehicle.gears.length === 0 && player.engineOn) {
    const note = player.throttle < CLOSED ? vehicle.engine.idleRpm : CVT_LOW + (CVT_HIGH - CVT_LOW) * player.throttle;
    player.rpm = now.rpm + (note - now.rpm) * (1 - Math.exp(-dt / CVT_SMOOTH));
  }
}

/** A braking a rider can count on without a skid, m/s^2. E */
const RIDER_BRAKE = 3;

/** The safe speed for the view: a rider plans on gentler braking than a car, and on less still in rain. */
export function riderSight(vehicle: Vehicle, params: VSafeParams, rain: boolean): { params: VSafeParams; brakeScale?: number } {
  if (vehicle.family !== 'twoWheeler') return { params };
  return {
    params: { ...params, brake: Math.min(params.brake, RIDER_BRAKE) },
    brakeScale: rain ? (GRIP.wet * GRAVITY) / vehicle.brake : undefined,
  };
}

export const twoWheeler: FamilyStep = { before, after };
