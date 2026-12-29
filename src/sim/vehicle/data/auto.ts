/** Auto-rickshaws: diesel passenger, electric and goods. The letter marks beside the numbers are explained in `SOURCES.md`. */
import type { LookTarget, Vehicle } from '../../types.ts';
import { AUTO_CONTROL, GOODS_AUTO_CONTROL, STEPLESS } from './controls.ts';
import { lockFor, radians } from './lock.ts';
import { AUTO_POSES, ELECTRIC_AUTO_POSES } from './poses.ts';

const looks: LookTarget[] = ['leftMirror', 'rightMirror', 'leftShoulder', 'rightShoulder', 'rear'];

const threeWheeler = {
  family: 'threeWheeler',
  looks,
  corner: 0.25, // G
  steering: 'bars',
  trackFront: 0,
  ayMax: 5, // E
  brakes: 'one',
  brake: 4.5, // E: inside rule 96, W S24
  handbrake: 2, // G
  rolling: 0.015, // G
  efficiency: 0.85, // G
  eye: { right: 0, height: 1.35, ahead: 1.2 }, // E W height and centre seat; G ahead
} satisfies Partial<Vehicle>;

export const auto: Vehicle = {
  ...threeWheeler,
  id: 'auto',
  name: 'vehicle.auto',
  model: 'auto',
  sound: 'singleDiesel',
  length: 2.64, // R W S15
  width: 1.3, // R W S15
  height: 1.7, // R W S15
  wheelbase: 2.0, // R W S15, S16
  frontOverhang: 0.25, // E W
  rearOverhang: 0.39, // E W
  trackRear: 1.15, // E W
  tyreWidth: 0.1, // R W S15: 4.00-8
  wheelRadius: 0.2, // E
  deltaLock: lockFor(2.88, 2.0, 0), // M W S17 radius
  mass: 465, // R W S15 kerb; E driver
  loads: [{ id: 'passengers', name: 'load.passengers', mass: 225, cgHeight: 0.75, cgAhead: 0.5 }], // E
  cg: { height: 0.65, ahead: 0.6 }, // E W
  cdA: 1.2, // G flat front, open sides
  auto: { fMax: 2000, pMax: 5300 }, // E
  engine: { peakNm: 23.8, peakRpm: 1800, inertia: 0.05, idleRpm: 900 }, // M W S18; G inertia and idle
  gears: [7.4, 4.1, 2.7, 1.8], // R W S23: a petrol study, shape only
  reverseGear: 7.4, // G as first
  finalDrive: 2.7, // E: 52.7 km/h at 3400 rpm
  clutchNm: 45, // G about 1.8 times the torque
  topKmh: 52.7, // R W S15
  gearControl: AUTO_CONTROL,
  tilted: { back: 18, up: 15 }, // G
  poses: AUTO_POSES,
};

export const electricAuto: Vehicle = {
  ...auto,
  id: 'electricAuto',
  name: 'vehicle.electricAuto',
  model: 'electricAuto',
  sound: 'electric',
  length: 2.77, // R W S20
  width: 1.35, // R W S20
  height: 1.75, // R W S20
  wheelbase: 2.073, // R W S20
  frontOverhang: 0.26, // E split of the rest, as the diesel
  rearOverhang: 0.44, // E
  trackRear: 1.2, // E width less the diesel's margin
  deltaLock: lockFor(2.9, 2.073, 0), // R W S20 radius
  mass: 442, // R W S20 kerb; E driver
  auto: { fMax: 2000, pMax: 6800 }, // E the diesel's share of the R 8 kW motor
  engine: { peakNm: 42, peakRpm: 2500, inertia: 0.02, idleRpm: 0 }, // R W S20 torque; G the rest
  gears: [],
  reverseGear: 0,
  finalDrive: 1, // G unused: stepless
  clutchNm: 0,
  topKmh: undefined, // not found: not the diesel's
  gearControl: STEPLESS,
  poses: ELECTRIC_AUTO_POSES,
};

export const goodsAuto: Vehicle = {
  ...auto,
  id: 'goodsAuto',
  name: 'vehicle.goodsAuto',
  model: 'goodsAuto',
  looks: ['leftMirror', 'rightMirror', 'leftShoulder', 'rightShoulder'], // G the deck blocks the rear
  length: 3.315, // M W S22
  width: 1.49, // M W S22
  height: 1.77, // M W S22
  wheelbase: 2.1, // M W S22
  frontOverhang: 0.25, // E as the passenger auto
  rearOverhang: 0.965, // E the rest of the length
  trackRear: 1.3, // E
  tyreWidth: 0.115, // M W S22: 4.50-10
  wheelRadius: 0.23, // E from the tyre size
  deltaLock: radians(44), // E as the passenger auto: radius not found
  mass: 554, // M W S22 kerb; E driver
  loads: [
    { id: 'full', name: 'load.full', mass: 421, cgHeight: 0.75, cgAhead: 0.5 }, // M W S22 gross; E balance
    { id: 'stacked', name: 'load.stacked', mass: 421, cgHeight: 0.9, cgAhead: 0.5 }, // E
  ],
  brakeForce: 3900, // G about 4 m/s^2 when full
  cdA: 1.4, // G
  auto: { fMax: 2200, pMax: 6000 }, // E the passenger auto's share of 7.4 kW
  engine: { peakNm: 23.5, peakRpm: 2200, inertia: 0.05, idleRpm: 900 }, // M W S22; G inertia and idle
  gears: [7.4, 4.1, 2.7, 1.8, 1.35], // G five as M W S22, the four of the auto and one higher
  finalDrive: 4.36, // E 53 km/h (M W S22) at 3600 rpm
  gearControl: GOODS_AUTO_CONTROL,
  topKmh: 53, // M W S22
};
