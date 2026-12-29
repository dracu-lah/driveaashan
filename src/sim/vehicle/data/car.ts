/** The two cars. The letter marks beside the numbers are explained in `SOURCES.md`. */
import type { LookTarget, Vehicle } from '../../types.ts';
import { CAR_CONTROL } from './controls.ts';
import { lockFor, radians } from './lock.ts';

const looks: LookTarget[] = ['insideMirror', 'leftMirror', 'rightMirror', 'leftShoulder', 'rightShoulder', 'rear'];

/** What both cars share. */
const car = {
  family: 'car',
  looks,
  corner: 0.25, // G
  steering: 'wheel',
  ayMax: 3.5, // G
  brakes: 'one',
  gearControl: CAR_CONTROL,
  tilted: { back: 24, up: 20 }, // G
  sound: 'smallPetrol',
  poses: {},
  gears: [3.55, 1.95, 1.31, 0.97, 0.78], // G C 2.5: not confirmed
  reverseGear: 3.4, // G
  finalDrive: 4.2, // G C 2.5: not confirmed
  efficiency: 0.9, // G
} satisfies Partial<Vehicle>;

export const small: Vehicle = {
  ...car,
  id: 'small',
  name: 'vehicle.small',
  model: 'small',
  length: 3.45, // R C 2.4
  width: 1.49, // M C 2.5
  height: 1.52, // M C 2.4
  wheelbase: 2.36, // R C 2.4
  frontOverhang: 0.59, // E
  rearOverhang: 0.5, // E
  trackFront: 1.3, // E C 2.5
  trackRear: 1.3, // E C 2.5
  tyreWidth: 0.145, // M C 2.4
  deltaLock: radians(35.6), // E from the 4.6 m radius, R C 2.4
  eye: { right: 0.35, height: 1.15, ahead: 1.1 }, // G
  mass: 900, // E C 2.5: laden
  brake: 7, // G C 2.5: within rule 96
  handbrake: 2.8, // G
  rolling: 0.013, // G
  cdA: 0.65, // G
  auto: { fMax: 2600, pMax: 30000 }, // G
  engine: { peakNm: 65, peakRpm: 3500, inertia: 0.18, idleRpm: 850 }, // G
  clutchNm: 120, // G
  wheelRadius: 0.27, // E C 2.5
};

export const larger: Vehicle = {
  ...car,
  id: 'larger',
  name: 'vehicle.larger',
  model: 'larger',
  length: 3.85, // M C 2.4
  width: 1.73, // M C 2.4
  height: 1.56, // G C 2.4 gives 1.52
  wheelbase: 2.45, // M C 2.4
  frontOverhang: 0.8, // E C 2.4: read off a drawing
  rearOverhang: 0.6, // E C 2.4: read off a drawing
  trackFront: 1.52, // E C 2.4: read off a drawing
  trackRear: 1.52, // E as the front
  tyreWidth: 0.165, // M C 2.4
  deltaLock: lockFor(4.8, 2.45, 1.52), // M C 2.4
  eye: { right: 0.37, height: 1.2, ahead: 1.15 }, // G
  mass: 1075, // E C 2.5: kerb and two adults
  brake: 7, // G
  handbrake: 2.8, // G
  rolling: 0.013, // G
  cdA: 0.68, // G
  auto: { fMax: 2900, pMax: 51000 }, // E C 2.4: the small car's share of 60 kW
  engine: { peakNm: 112, peakRpm: 4500, inertia: 0.2, idleRpm: 800 }, // M C 2.4 torque; G inertia and idle
  clutchNm: 150, // G
  bite: { from: 0.72, span: 0.62 }, // G: lower than the small car's, so that two cars differ
  wheelRadius: 0.29, // G
};
