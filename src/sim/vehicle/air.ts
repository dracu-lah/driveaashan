/**
 * Air brakes: the applied brake follows the
 * pedal with a ramp, each press uses air and the engine puts it back. Low air
 * stops a move-off; very low air sets the parking brake.
 */
import type { DriveInput, PlayerState, SimEvent, Vehicle } from '../types.ts';
import { SELECT_SPEED } from './automatic.ts';

/** Pedal travel that counts as a press. Our choice. */
const PRESSED = 0.05;
/**
 * Seconds after a press before the air builds again, so that pumping empties the
 * tank faster than the engine fills it. Our choice.
 */
const REFILL_AFTER = 1;

export function stepAir(player: PlayerState, input: DriveInput, vehicle: Vehicle, events: SimEvent[], dt: number): void {
  const air = vehicle.air!;
  const pressing = input.brake > PRESSED;
  const before = player.air;
  if (pressing && player.pedal <= PRESSED) {
    player.air = Math.max(0, player.air - air.perPress);
    player.slowFor = 0;
  } else player.slowFor += dt;
  if (!player.stalled && !pressing && player.slowFor > REFILL_AFTER) player.air = Math.min(air.full, player.air + air.refill * dt);
  player.pedal = input.brake;
  // The brakes come on over the ramp and let go at once.
  input.brake = Math.min(input.brake, player.brake + dt / air.ramp);

  if (before >= air.warn && player.air < air.warn) events.push({ type: 'airLow' });
  if (before >= air.lock && player.air < air.lock) events.push({ type: 'airLock' });
  if (player.air < air.lock) input.handbrake = true;
  if (player.air < air.warn && Math.abs(player.speed) < SELECT_SPEED) {
    input.handbrake = true;
    input.throttle = 0;
  }
}
