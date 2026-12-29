/**
 * The manual gearbox: the player's clutch joins the engine to the wheels, and
 * the engine stalls if it is asked for too much. A stall costs
 * nothing: the engine starts again once the clutch is down.
 */
import type { Vehicle, DriveInput, GearRequest, PlayerState } from '../types.ts';
import { dragForce, limitFade, nextSpeed, SELECT_SPEED, type DriveConditions } from './automatic.ts';
import { engineTorque, RADS, RESTART_AFTER, STALL_AFTER, STALL_RPM } from './engine.ts';
import { roadRpm, stepLabour } from './shift.ts';

const GRAVITY = 9.81;
const SUBSTEPS = 4;
/** For a vehicle that says nothing about its bite. */
export const USUAL_BITE = { from: 0.8, span: 0.7 };
/** Slip in rpm, and share of the clutch, at which the bite is felt in full. */
const FELT_SLIP = 300;
const FELT_SHARE = 0.12;
/** Seconds the word "clutch first" stays after a refused gear. */
const REFUSED = 1.5;

/** Share of its full torque the clutch can pass with the pedal here. */
export function clutchShare(pedal: number, bite = USUAL_BITE): number {
  const e = Math.max(0, Math.min(1, (bite.from - pedal) / bite.span));
  return e * e;
}

/** How strongly the driver feels the clutch taking, 0 to 1: it passes torque and still slips. */
export function biteFeel(player: PlayerState, vehicle: Vehicle): number {
  const { gear } = player;
  if (gear === 0 || player.stalled) return 0;
  const share = clutchShare(player.clutch, vehicle.bite);
  const slip = Math.abs(player.rpm - roadRpm(vehicle, gear, player.speed));
  return Math.min(1, share / FELT_SHARE) * Math.min(1, slip / FELT_SLIP);
}

function asked(request: GearRequest, gear: number, top: number): number {
  if (request === 'up') return Math.min(top, gear + 1);
  if (request === 'down') return Math.max(0, gear - 1);
  if (typeof request === 'number') return Math.max(-1, Math.min(top, request));
  return request === 'R' ? -1 : request === 'D' ? 1 : 0;
}

/** Neutral is always free. A gear needs the clutch down, and a change of direction a standing vehicle. */
function select(player: PlayerState, request: GearRequest, vehicle: Vehicle): void {
  const to = asked(request, player.gear, vehicle.gears.length);
  if (to === player.gear || (to < 0 && vehicle.reverseGear <= 0)) return;
  const wrongWay = (to < 0 && player.speed > SELECT_SPEED) || (to > 0 && player.speed < -SELECT_SPEED);
  if (to !== 0 && (wrongWay || clutchShare(player.clutch, vehicle.bite) > 0)) {
    player.shift.refused = REFUSED;
    return;
  }
  player.gear = to;
  player.shift.refused = 0;
}

/**
 * Applies one step of input to gear, engine and speed. Returns the signed
 * distance travelled, for `movePose`.
 */
export function stepManual(
  player: PlayerState,
  input: DriveInput,
  vehicle: Vehicle,
  conditions: DriveConditions,
  dt: number,
): number {
  const { shift } = player;
  player.clutch = input.clutch;
  player.throttle = input.throttle * limitFade(player.speed, conditions.limit);
  player.brake = input.brake;
  player.handbrake = input.handbrake;
  shift.refused = Math.max(0, shift.refused - dt);
  if (input.gear !== null) select(player, input.gear, vehicle);

  const { gear } = player;
  player.selector = gear < 0 ? 'R' : gear === 0 ? 'N' : 'D';
  const share = clutchShare(player.clutch, vehicle.bite);
  if (player.stalled) {
    shift.startFor = gear === 0 || share === 0 ? shift.startFor + dt : 0;
    if (shift.startFor >= RESTART_AFTER) {
      player.stalled = false;
      player.engineOn = true;
      player.rpm = vehicle.engine.idleRpm;
    }
  }

  const ratio = gear === 0 ? 0 : (gear < 0 ? -vehicle.reverseGear : vehicle.gears[gear - 1]) * vehicle.finalDrive;
  const { inertia } = vehicle.engine;
  const loadInertia = gear === 0 ? 0 : (vehicle.mass * vehicle.wheelRadius ** 2) / ratio ** 2;
  let brake = (input.brake * vehicle.brake + (input.handbrake ? vehicle.handbrake : 0)) * conditions.brakeScale;
  // A stopped engine left in gear holds the vehicle, so a stall on a slope does not run away.
  if (player.stalled && gear !== 0) brake += share * vehicle.handbrake;

  const h = dt / SUBSTEPS;
  let distance = 0;
  let w = player.stalled ? 0 : player.rpm * RADS;
  for (let i = 0; i < SUBSTEPS; i++) {
    const before = player.speed;
    let clutch = 0;
    if (!player.stalled) {
      const torque = engineTorque(vehicle, player.throttle, w / RADS);
      if (gear !== 0) {
        const resist = Math.sign(before) * (vehicle.rolling * GRAVITY + brake) * vehicle.mass;
        const force = vehicle.mass * GRAVITY * Math.sin(conditions.slope) + dragForce(vehicle, before) + resist;
        const load = (force * vehicle.wheelRadius) / ratio;
        const wheels = (before / vehicle.wheelRadius) * ratio;
        const lock = ((w - wheels) / h + torque / inertia - load / loadInertia) / (1 / inertia + 1 / loadInertia);
        const most = vehicle.clutchNm * share;
        clutch = Math.max(-most, Math.min(most, lock));
      }
      w = Math.max(0, w + ((torque - clutch) / inertia) * h);
      shift.stallFor = w < STALL_RPM * RADS ? shift.stallFor + h : 0;
      if (shift.stallFor >= STALL_AFTER - 1e-9) {
        player.stalled = true;
        player.engineOn = false;
        shift.stallFor = shift.startFor = 0;
        w = 0;
      }
    }
    const drive = (clutch * ratio * vehicle.efficiency) / vehicle.wheelRadius;
    player.speed = nextSpeed(vehicle, before, drive, brake, conditions.slope, h);
    distance += ((before + player.speed) / 2) * h;
  }
  player.rpm = w / RADS;
  stepLabour(player, vehicle, dt);
  return distance;
}
