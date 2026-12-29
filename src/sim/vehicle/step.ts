/** One step of the player's vehicle: steering, then drive, then movement, with what its family adds. */
import type { DriveInput, Ground, PlayerState, SimEvent, Vehicle } from '../types.ts';
import { stepAutomatic, type DriveConditions } from './automatic.ts';
import { stepManual } from './clutch.ts';
import { FAMILY_STEPS, type DriveStep } from './family.ts';
import { controlOf, stepShift } from './shift.ts';
import { aimSteer, movePose, moveSteer, steerTarget } from './steering.ts';

export interface VehicleConditions extends DriveConditions {
  /** Sideways acceleration the steering never exceeds, m/s^2. */
  ayMax: number;
  /** Path help: steer at a point this far off the heading and away. Null steers by input. */
  /** `share` is how much of the steering it has; the input has the rest. */
  aim: { alpha: number; lookahead: number; share?: number } | null;
  /**
   * What each axle stands on, for a family that works out grip. The drive itself
   * reads only `brakeScale`, which already counts rain. Missing means paved.
   */
  ground?: Readonly<{ front: Ground; rear: Ground }>;
  /** The rider has lately looked over the shoulder on the side the road turns to. */
  looksToExit?: boolean;
}

const PAVED = { front: 'paved', rear: 'paved' } as const;

/** Takes the events of a caller that listens to none. */
const unheard: SimEvent[] = [];
/** Reused each step: the input and conditions a family may change. */
const own = {} as DriveInput;
const around = {} as VehicleConditions;
const current = { input: own, conditions: around } as DriveStep;

export function stepVehicle(
  player: PlayerState,
  input: DriveInput,
  vehicle: Vehicle,
  conditions: VehicleConditions,
  dt: number,
  events: SimEvent[] = unheard,
): void {
  unheard.length = 0;
  current.player = player;
  Object.assign(own, input);
  current.vehicle = vehicle;
  Object.assign(around, conditions);
  // Optional, so a caller without one must not inherit the last caller's.
  around.gearbox = conditions.gearbox;
  around.ground = conditions.ground ?? PAVED;
  around.looksToExit = conditions.looksToExit ?? false;
  if (input.door !== null) player.door = input.door;
  current.events = events;
  current.dt = dt;
  const family = FAMILY_STEPS[vehicle.family];
  family.before(current);
  const driven = current.vehicle;
  const { aim } = around;
  const share = aim ? aim.share ?? 1 : 0;
  let target = share < 1 ? steerTarget(driven, own.steer, player.speed, around.ayMax) : 0;
  if (aim) {
    const aimed = Math.max(-driven.deltaLock, Math.min(driven.deltaLock, aimSteer(driven, aim.alpha, aim.lookahead)));
    target += share * (aimed - target);
  }
  player.steer = moveSteer(player.steer, target, dt);
  // A vehicle without a clutch drives itself whatever the player asked for.
  const manual = around.gearbox === 'manual' && controlOf(driven).clutch !== 'none';
  const distance = manual
    ? stepManual(player, own, driven, around, dt)
    : stepAutomatic(player, own, driven, around, dt);
  if (!manual) stepShift(player, own, driven, around.gearbox === 'choose', dt);
  movePose(player, driven, distance);
  family.after(current);
}
