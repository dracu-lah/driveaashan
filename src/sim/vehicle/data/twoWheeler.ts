/** Scooter and motorcycle. The letter marks beside the numbers are explained in `SOURCES.md`. */
import type { LookTarget, Vehicle } from '../../types.ts';
import { MOTORCYCLE_CONTROL, STEPLESS } from './controls.ts';
import { radians } from './lock.ts';
import { MOTORCYCLE_POSES, SCOOTER_POSES } from './poses.ts';

const looks: LookTarget[] = ['leftMirror', 'rightMirror', 'leftShoulder', 'rightShoulder'];

const twoWheeler = {
  family: 'twoWheeler',
  looks,
  corner: 0.25, // G
  steering: 'bars',
  trackFront: 0,
  trackRear: 0,
  deltaLock: radians(40), // E T
  ayMax: 3.5, // E: 20 degrees of lean
  brakes: 'frontRear',
  brake: 6.9, // E T: both brakes, dry
  handbrake: 0,
  rolling: 0.015, // G a small tyre rolls a little harder than a car's
  efficiency: 0.9, // G as the car
  cg: { height: 0.62, ahead: 0.55 }, // E T
  tilted: { back: 16, up: 13 }, // G
} satisfies Partial<Vehicle>;

export const scooter: Vehicle = {
  ...twoWheeler,
  id: 'scooter',
  name: 'vehicle.scooter',
  model: 'scooter',
  sound: 'singleStepless',
  length: 1.83, // R T S1
  width: 0.68, // R T S1
  height: 1.17, // R T S1
  wheelbase: 1.26, // R T S1
  frontOverhang: 0.25, // E T
  rearOverhang: 0.32, // E T
  tyreWidth: 0.09, // E
  wheelRadius: 0.22, // E T: 12 and 10 inch wheels
  eye: { right: 0, height: 1.48, ahead: 0.42 }, // E T
  mass: 171, // E T: with rider
  cdA: 0.6, // G upright rider, about the area of a small car
  auto: { fMax: 750, pMax: 4800 }, // E T
  engine: { peakNm: 9.05, peakRpm: 5500, inertia: 0.02, idleRpm: 1700 }, // R T S1 torque; E idle; G inertia
  gears: [],
  reverseGear: 0,
  finalDrive: 1, // G unused: stepless, ratios not found
  clutchNm: 16, // G about 1.8 times the torque, as the car
  gearControl: STEPLESS,
  poses: SCOOTER_POSES,
};

export const motorcycle: Vehicle = {
  ...twoWheeler,
  id: 'motorcycle',
  name: 'vehicle.motorcycle',
  model: 'motorcycle',
  sound: 'single',
  length: 2.0, // M T H1
  width: 0.72, // M T H1
  height: 1.05, // M T H1
  wheelbase: 1.236, // M T H1
  frontOverhang: 0.32, // E T
  rearOverhang: 0.44, // E T
  tyreWidth: 0.08, // M T H1
  wheelRadius: 0.3, // E T from the M tyre size
  eye: { right: 0, height: 1.5, ahead: 0.5 }, // E T
  mass: 177, // E T: M kerb weight and a 65 kg rider
  cdA: 0.65, // G
  auto: { fMax: 900, pMax: 5000 }, // E
  engine: { peakNm: 8.05, peakRpm: 6000, inertia: 0.02, idleRpm: 1400 }, // M T H1; G inertia
  gears: [3.182, 1.706, 1.238, 0.958], // M T H1
  reverseGear: 0,
  finalDrive: 11.7, // M T H1: primary 3.722 times final 3.143
  clutchNm: 15, // G about 1.8 times the torque
  gearControl: MOTORCYCLE_CONTROL,
  poses: MOTORCYCLE_POSES,
};
