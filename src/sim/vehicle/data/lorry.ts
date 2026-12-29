/** Two-axle lorry, small goods carrier and tipper. The letter marks beside the numbers are explained in `SOURCES.md`. */
import type { Vehicle } from '../../types.ts';
import { HEAVY, HEAVY_LOOKS } from './bus.ts';
import { CARRIER_CONTROL, LORRY_CONTROL } from './controls.ts';
import { lockFor } from './lock.ts';

export const lorry: Vehicle = {
  ...HEAVY,
  id: 'lorry',
  name: 'vehicle.lorry',
  model: 'lorry',
  length: 9.495, // R G4 S16
  width: 2.44, // R G4 S16
  height: 3.0, // G
  wheelbase: 5.195, // R G4 S16
  frontOverhang: 1.185, // M G4 S14
  rearOverhang: 3.115, // M G4 S14
  trackFront: 1.964, // M G4 S14
  trackRear: 1.817, // M G4 S14
  tyreWidth: 0.28, // E 10 R 20
  rearTyreWidth: 0.58, // E: twin pair
  wheelRadius: 0.52, // E
  deltaLock: lockFor(10.15, 5.195, 1.964), // M G4 S14 radius
  eye: { right: 0.65, height: 2.3, ahead: 5.78 }, // G right; E G4 height and ahead
  mass: 5500, // G
  loads: [
    { id: 'half', name: 'load.half', mass: 5350 }, // E half of the full load
    { id: 'full', name: 'load.full', mass: 10700 }, // M G4 S14 gross weight
  ],
  brakeForce: 65000, // G about 4 m/s^2 when full
  cdA: 5, // G
  auto: { fMax: 28000, pMax: 86000 }, // E
  engine: { peakNm: 490, peakRpm: 1500, inertia: 1.3, idleRpm: 600 }, // M G4 S14 torque; G the rest
  gears: [6.58, 3.9, 2.35, 1.5, 1.0, 0.8], // M G4 S14 first; G the others
  reverseGear: 6.2, // G as the bus
  finalDrive: 5.86, // M G4 S14
  clutchNm: 850, // G
  gearControl: LORRY_CONTROL,
  retarderNm: 320, // G third gear holds a full load on a 6% hill
};

export const goodsCarrier: Vehicle = {
  ...HEAVY,
  id: 'goodsCarrier',
  name: 'vehicle.goodsCarrier',
  model: 'goodsCarrier',
  sound: 'smallDiesel',
  brakes: 'one',
  air: undefined,
  brake: 6, // G hydraulic, as the van
  handbrake: 2.8, // G as a car
  rolling: 0.013, // G as a car
  ayMax: 3, // G
  tilted: { back: 24, up: 20 }, // G as a car
  looks: HEAVY_LOOKS, // G the deck blocks the rear
  length: 3.8, // R G4 S12
  width: 1.5, // R G4 S12
  height: 1.845, // R G4 S12
  wheelbase: 2.1, // R G4 S12
  frontOverhang: 0.6, // G cab over the front wheels
  rearOverhang: 1.1, // G the rest of the length
  trackFront: 1.3, // G as the small car
  trackRear: 1.3, // G
  tyreWidth: 0.145, // R G4 S12
  wheelRadius: 0.26, // E 145 R12
  deltaLock: lockFor(4.3, 2.1, 1.3), // R G4 S12 radius
  eye: { right: 0.35, height: 1.7, ahead: 2.05 }, // G right and ahead; E G4 height
  mass: 825, // E gross less payload, and driver
  loads: [{ id: 'full', name: 'load.full', mass: 750 }], // R G4 S12, S13
  brakeForce: 7900, // G about 5 m/s^2 when full
  cdA: 1.6, // G
  auto: { fMax: 3000, pMax: 12500 }, // E share of the 14.7 kW engine
  engine: { peakNm: 45, peakRpm: 1900, inertia: 0.12, idleRpm: 900 }, // M G4 S13 torque; G the rest
  gears: [3.8, 2.1, 1.35, 0.9], // G four as R G4 S12
  reverseGear: 3.7, // G
  finalDrive: 4.9, // G
  clutchNm: 80, // G
  gearControl: CARRIER_CONTROL,
};

/** Three axles: the rear axle here is the middle of the rear pair. */
export const tipper: Vehicle = {
  ...lorry,
  id: 'tipper',
  name: 'vehicle.tipper',
  model: 'tipper',
  length: 7.1, // M G4 S17
  width: 2.59, // M G4 S17
  height: 3.205, // M G4 S17
  wheelbase: 3.88, // M G4 S17
  frontOverhang: 1.45, // G
  rearOverhang: 1.77, // G the rest of the length
  trackFront: 2.05, // G as the bus
  trackRear: 1.85, // G
  tyreWidth: 0.3, // E 11-20
  rearTyreWidth: 0.62, // E twin pair
  wheelRadius: 0.55, // E 11-20
  deltaLock: lockFor(8.5, 3.88, 2.05), // M G4 S17 radius
  eye: { right: 0.65, height: 2.5, ahead: 4.73 }, // G
  mass: 11325, // M G4 S17 kerb; E driver
  loads: [{ id: 'full', name: 'load.full', mass: 16675 }], // M G4 S17 gross weight
  brakeForce: 112000, // G about 4 m/s^2 when full
  cdA: 5.5, // G
  auto: { fMax: 45000, pMax: 140000 }, // E share of the R 220 hp engine
  engine: { peakNm: 850, peakRpm: 1500, inertia: 1.8, idleRpm: 600 }, // R G4 S18 torque; G the rest
  finalDrive: 5.9, // G
  clutchNm: 1400, // G
  retarderNm: 550, // G as the lorry, for its weight
  topKmh: 89, // M G4 S17
};
