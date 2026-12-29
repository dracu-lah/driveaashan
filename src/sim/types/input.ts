/** What the player does in one step. */
import type { Indicator, Beam, GearRequest, Door, LookTarget } from './base.ts';

/** One simulation step of input. Touch and keyboard both produce this. */
export interface DriveInput {
  /** -1 full left to 1 full right, before the response curve. */
  steer: number;
  /** 0 to 1. */
  throttle: number;
  /** 0 to 1. The foot brake, or the service brake. */
  brake: number;
  /** 0 to 1. A separate front brake. Always 0 for a car. */
  frontBrake: number;
  /** 0 to 1, 1 is fully down. Always 0 with an automatic. */
  clutch: number;
  /** True while the handbrake is on. */
  handbrake: boolean;
  /** One-shot: set for exactly one step, then null. */
  gear: GearRequest | null;
  /** One-shot: set for exactly one step, then null. Taps are queued. */
  look: LookTarget | null;
  /** True while the horn is pressed, for at least one step per tap. */
  horn: boolean;
  /** One-shot request for a new indicator setting, else null. */
  indicator: Indicator | null;
  /** True while "hold speed" is on: a lower gear and the exhaust brake. */
  holdSpeed: boolean;
  /** One-shot request to open or close the door, else null. */
  door: Door | null;
  /** One-shot request for dipped or high beam. Absent or null: no change. */
  beam?: Beam | null;
}
