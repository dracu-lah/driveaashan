/** What each vehicle is doing when its level is taken. */
import { VEHICLES } from '../../../src/sim/vehicle/index.ts';
import type { VehicleId } from '../../../src/sim/types.ts';

export function driving(vehicle: VehicleId) {
  const { idleRpm: idle, peakRpm: peak } = VEHICLES[vehicle].engine;
  return {
    idle: { rpm: idle },
    pull: { rpm: (idle + peak) / 2, throttle: 0.8, speed: 2 },
    cruise: { rpm: idle + (peak - idle) * 0.5, throttle: 0.35, speed: 30 / 3.6 },
    brake: { rpm: idle + (peak - idle) * 0.2, brake: 0.5, speed: 3 },
  };
}
