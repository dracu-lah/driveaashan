/**
 * Body movement. Visual only: it writes `pitch`, `roll` and
 * `heave` and never changes the driving path.
 *
 * `pitch` is positive nose up, `roll` positive right side down, `heave` positive up.
 * `pitch` is relative to the road, so the road's own slope is not part of it.
 */
import type { Vehicle, PlayerState } from '../types.ts';

const OMEGA = 2 * Math.PI * 1.4;
const DAMPING = 0.35;
const MAX_PITCH = (2 * Math.PI) / 180;
const MAX_ROLL = (3 * Math.PI) / 180;

interface Spring {
  value: number;
  rate: number;
}

export interface Suspension {
  front: Spring;
  rear: Spring;
  pitch: Spring;
  roll: Spring;
}

/** A car at rest on a road at these axle heights. Call again after a jump in position. */
export function createSuspension(frontY = 0, rearY = 0): Suspension {
  return {
    front: { value: frontY, rate: 0 },
    rear: { value: rearY, rate: 0 },
    pitch: { value: 0, rate: 0 },
    roll: { value: 0, rate: 0 },
  };
}

function follow(spring: Spring, target: number, dt: number): number {
  spring.rate += (OMEGA * OMEGA * (target - spring.value) - 2 * DAMPING * OMEGA * spring.rate) * dt;
  spring.value += spring.rate * dt;
  return spring.value;
}

function within(value: number, max: number): number {
  return Math.max(-max, Math.min(max, value));
}

/** `frontY` and `rearY` are the road heights under the axles. `reducedMotion` keeps the body still. */
export function stepSuspension(
  suspension: Suspension,
  player: PlayerState,
  car: Vehicle,
  frontY: number,
  rearY: number,
  reducedMotion: boolean,
  dt: number,
): void {
  const front = follow(suspension.front, frontY, dt) - frontY;
  const rear = follow(suspension.rear, rearY, dt) - rearY;
  const dive = -MAX_PITCH * player.brake * Math.sign(player.speed);
  const sideways = (player.speed * player.speed * Math.tan(player.steer)) / car.wheelbase;
  const lean = -MAX_ROLL * within(sideways / car.ayMax, 1);
  const pitch = follow(suspension.pitch, dive, dt);
  const roll = follow(suspension.roll, lean, dt);
  if (reducedMotion) {
    player.pitch = 0;
    player.roll = 0;
    player.heave = 0;
    return;
  }
  player.pitch = within(pitch, MAX_PITCH) + (front - rear) / car.wheelbase;
  player.roll = within(roll, MAX_ROLL);
  player.heave = (front + rear) / 2;
}
