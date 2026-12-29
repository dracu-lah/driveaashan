import type { DriveInput, PlayerState } from '../../../src/sim/types.ts';
import { stepAutomatic, type DriveConditions } from '../../../src/sim/vehicle/automatic.ts';
import { CARS } from '../../../src/sim/vehicle/index.ts';
import { createShift } from '../../../src/sim/vehicle/shift.ts';
import { movePose, moveSteer, steerTarget } from '../../../src/sim/vehicle/steering.ts';

export const DT = 1 / 60;
export const car = CARS.small;

export function makePlayer(kmh = 0): PlayerState {
  return {
    piece: 'test', s: 0, t: 0, x: 0, y: 0, z: 0, heading: 0, speed: kmh / 3.6, steer: 0,
    throttle: 0, brake: 0, clutch: 0, lean: 0, handbrake: false, selector: 'D', gear: 0, shift: createShift(),
    rpm: 850, engineOn: true, stalled: false, indicator: 'off', horn: false,
    pathIndex: 0, roadIndex: 0, pitch: 0, roll: 0, heave: 0,
    air: 0, heat: 0, door: 'closed', load: -1, lift: 0, sway: 0, footDown: false, holdSpeed: false, overFor: 0, slowFor: 0, pedal: 0, beam: 'dip',
  };
}

export function makeInput(part: Partial<DriveInput> = {}): DriveInput {
  return { steer: 0, throttle: 0, brake: 0, frontBrake: 0, clutch: 0, handbrake: false, gear: null, look: null, horn: false, indicator: null, holdSpeed: false, door: null, ...part };
}

export function road(grade = 0): DriveConditions {
  return { slope: Math.atan(grade), limit: Infinity, brakeScale: 1 };
}

export function step(player: PlayerState, input: DriveInput, conditions = road()): number {
  player.steer = moveSteer(player.steer, steerTarget(car, input.steer, player.speed), DT);
  const distance = stepAutomatic(player, input, car, conditions, DT);
  movePose(player, car, distance);
  return distance;
}
