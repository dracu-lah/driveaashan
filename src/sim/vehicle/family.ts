/**
 * What a family of vehicles adds to a simulation step. `stepVehicle` calls
 * `before` and `after` around the drive step every vehicle shares.
 *
 * A family keeps its own state on the player, never in the module, so a replay
 * and a restart give the same run. A step makes no new objects.
 */
import type { DriveInput, Family, PlayerState, SimEvent, Vehicle } from '../types.ts';
import { car } from './car.ts';
import { heavy } from './heavy.ts';
import type { VehicleConditions } from './step.ts';
import { threeWheeler } from './threeWheeler.ts';
import { twoWheeler } from './twoWheeler.ts';

/** One step being made. Reused, so a family keeps no reference to it. */
export interface DriveStep {
  player: PlayerState;
  /** A copy of the player's input: what is changed here is what the drive gets. */
  input: DriveInput;
  /** The drive uses this one. A loaded copy may replace it; make that copy once. */
  vehicle: Vehicle;
  /** A copy of the conditions, fresh each step. */
  conditions: VehicleConditions;
  /** Events of this step, for what the family has to tell. */
  events: SimEvent[];
  dt: number;
}

export interface FamilyStep {
  before(step: DriveStep): void;
  after(step: DriveStep): void;
}

export const FAMILY_STEPS: Record<Family, FamilyStep> = { car, twoWheeler, threeWheeler, heavy };
