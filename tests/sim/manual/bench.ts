/** One car on a plain road, stepped with inputs that may change with time. */
import type { CarParams, DriveInput, PlayerState } from '../../../src/sim/types.ts';
import { CARS } from '../../../src/sim/vehicle/index.ts';
import { resetShift } from '../../../src/sim/vehicle/shift.ts';
import { stepVehicle } from '../../../src/sim/vehicle/step.ts';
import { DT, makeInput, makePlayer } from '../vehicle/drive.ts';

export interface Bench {
  player: PlayerState;
  /** Metres gone and the furthest back, and the lowest engine speed while running. */
  distance: number;
  rolledBack: number;
  lowestRpm: number;
  stalls: number;
  run(seconds: number, input: Partial<DriveInput> | ((t: number) => Partial<DriveInput>)): void;
}

export function bench(options: { grade?: number; gear?: number; vehicle?: CarParams } = {}): Bench {
  const vehicle = options.vehicle ?? CARS.small;
  const player = makePlayer();
  resetShift(player, vehicle);
  player.gear = options.gear ?? 1;
  const conditions = {
    slope: Math.atan(options.grade ?? 0), limit: Infinity, brakeScale: 1, ayMax: 3, aim: null, gearbox: 'manual' as const,
  };
  const state: Bench = {
    player, distance: 0, rolledBack: 0, lowestRpm: player.rpm, stalls: 0,
    run(seconds, input) {
      for (let i = 0; i < Math.round(seconds / DT); i++) {
        const was = player.stalled;
        stepVehicle(player, makeInput(typeof input === 'function' ? input(i * DT) : input), vehicle, conditions, DT);
        state.distance += player.speed * DT;
        state.rolledBack = Math.max(state.rolledBack, -state.distance);
        if (player.stalled && !was) state.stalls++;
        if (!player.stalled) state.lowestRpm = Math.min(state.lowestRpm, player.rpm);
      }
    },
  };
  return state;
}

/** The pedal from fully down to fully up over `seconds`. */
export const release = (seconds: number) => (t: number): number => Math.max(0, 1 - t / seconds);
