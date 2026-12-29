/** Stage bus, school bus and van. The letter marks beside the numbers are explained in `SOURCES.md`. */
import type { LookTarget, Vehicle } from '../../types.ts';
import { BUS_CONTROL, SCHOOL_BUS_CONTROL, VAN_CONTROL } from './controls.ts';
import { lockFor } from './lock.ts';
import { HEAVY_POSES } from './poses.ts';

/** Two tall side glasses, no inside one; look out on the right. */
export const HEAVY_LOOKS: LookTarget[] = ['leftMirror', 'rightMirror', 'rightShoulder'];

/** E: pumping eight times reaches the warning. G refill. */
const AIR = { ramp: 0.8, full: 8, warn: 5, lock: 3.5, perPress: 0.4, refill: 0.15 };

export const HEAVY = {
  family: 'heavy',
  looks: HEAVY_LOOKS,
  corner: 0.1, // G
  steering: 'wheel',
  ayMax: 2, // G
  brakes: 'air',
  air: AIR,
  brake: 4.5, // E B
  handbrake: 2.5, // G
  rolling: 0.008, // G large truck tyres
  efficiency: 0.85, // G
  tilted: { back: 34, up: 28 }, // G
  sound: 'bigDieselAir',
  poses: HEAVY_POSES,
} satisfies Partial<Vehicle>;

export const bus: Vehicle = {
  ...HEAVY,
  id: 'bus',
  name: 'vehicle.bus',
  model: 'bus',
  length: 10.7, // R B S17
  width: 2.55, // R B S20
  height: 3.2, // E B
  wheelbase: 5.334, // R B S17
  frontOverhang: 2.265, // R B S17
  rearOverhang: 3.1, // R B S17
  trackFront: 2.05, // E B
  trackRear: 1.85, // E B
  tyreWidth: 0.28, // E B
  rearTyreWidth: 0.58, // E: twin pair
  wheelRadius: 0.52, // E B
  deltaLock: lockFor(9.85, 5.334, 2.05), // R B S17 circle
  eye: { right: 0.75, height: 2.3, ahead: 5.6 }, // E B
  mass: 9500, // E B
  loads: [{ id: 'full', name: 'load.full', mass: 6700 }], // E B gross weight
  brakeForce: 65000, // G about 4 m/s^2 when full
  cdA: 5, // G box front
  auto: { fMax: 30000, pMax: 125000 }, // E
  engine: { peakNm: 700, peakRpm: 1500, inertia: 1.5, idleRpm: 600 }, // R B S17 torque; G inertia and idle
  gears: [6.75, 3.9, 2.35, 1.5, 1.0, 0.8], // E B
  reverseGear: 6.2, // E B
  finalDrive: 5.1, // E B
  clutchNm: 1100, // G
  topKmh: 70, // E B governed
  gearControl: BUS_CONTROL,
  retarderNm: 320, // G third gear holds a full load on a 6% hill
};

export const schoolBus: Vehicle = {
  ...HEAVY,
  id: 'schoolBus',
  name: 'vehicle.schoolBus',
  model: 'schoolBus',
  length: 7.19, // R B S18
  width: 2.34, // R B S18
  height: 2.91, // R B S18
  wheelbase: 3.6, // R B S18
  frontOverhang: 1.43, // R B S18
  rearOverhang: 2.16, // R B S18
  trackFront: 1.85, // E B
  trackRear: 1.7, // E B
  tyreWidth: 0.215, // E B
  rearTyreWidth: 0.45, // E twin pair
  wheelRadius: 0.37, // E B
  deltaLock: lockFor(7.25, 3.6, 1.85), // R B S18 circle
  eye: { right: 0.65, height: 2.0, ahead: 3.9 }, // E B
  mass: 4365, // E B kerb and driver
  loads: [{ id: 'full', name: 'load.full', mass: 2635 }], // E B gross weight
  brakeForce: 28000, // G about 4 m/s^2 when full
  cdA: 4, // G
  auto: { fMax: 14000, pMax: 62000 }, // E share of the R 73 kW engine
  engine: { peakNm: 300, peakRpm: 1800, inertia: 0.8, idleRpm: 700 }, // R B S18 torque; G inertia and idle
  gears: [6.0, 3.4, 2.0, 1.35, 1.0], // E B
  reverseGear: 5.5, // E B
  finalDrive: 4.3, // E B
  clutchNm: 500, // G
  topKmh: 50, // E B school rule
  gearControl: SCHOOL_BUS_CONTROL,
};

export const van: Vehicle = {
  ...HEAVY,
  id: 'van',
  name: 'vehicle.van',
  model: 'van',
  sound: 'smallDiesel',
  brakes: 'one',
  air: undefined,
  brake: 6, // E B: hydraulic
  handbrake: 2.8, // G as a car
  rolling: 0.012, // G
  ayMax: 3, // G between a car and a bus
  tilted: { back: 28, up: 23 }, // G
  length: 5.585, // M B S19
  width: 1.925, // M B S19
  height: 2.615, // M B S19
  wheelbase: 3.35, // M B S19
  frontOverhang: 0.95, // E B
  rearOverhang: 1.29, // E B
  trackFront: 1.65, // E B
  trackRear: 1.6, // E B
  tyreWidth: 0.215, // E B
  wheelRadius: 0.34, // E B
  deltaLock: lockFor(6.5, 3.35, 1.65), // M B S19 circle
  eye: { right: 0.45, height: 1.8, ahead: 3.3 }, // E B
  mass: 2765, // E B kerb and driver
  loads: [{ id: 'full', name: 'load.full', mass: 1215 }], // E B gross weight
  brakeForce: 20000, // G about 5 m/s^2 when full
  cdA: 2.6, // G
  auto: { fMax: 9000, pMax: 70000 }, // E share of the M 85 kW engine
  engine: { peakNm: 350, peakRpm: 1800, inertia: 0.4, idleRpm: 750 }, // M B S19 torque; G inertia and idle
  gears: [4.0, 2.2, 1.4, 1.0, 0.8], // E B
  reverseGear: 3.8, // E B
  finalDrive: 4.1, // E B
  clutchNm: 550, // G
  topKmh: 80, // E B
  gearControl: VAN_CONTROL,
};
