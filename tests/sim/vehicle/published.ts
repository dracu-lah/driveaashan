/**
 * Figures from outside the data, for `published.test.ts`. `from` names the
 * source group and row, and "plan" marks a figure chosen for the game (see
 * src/sim/vehicle/data/SOURCES.md). Lengths in metres, speeds in km/h.
 */

export interface Published {
  from: string;
  length: number;
  /** Outer front wheel at full lock. */
  turnRadius: number;
  /** Rear axle inside the front one on a bend of this radius: `[radius, cut]`. */
  offTracking?: [number, number];
  /** The same at full lock. */
  lockCut?: number;
  /** Rear corner swinging outward at full lock. */
  tailSwing?: number;
  /** Engine or governed speed the gear speeds are worked out at. */
  ratedRpm?: number;
  /** Road speeds each gear is used for. */
  gearRanges?: [number, number][];
  /** Speeds to change down at, from 2 to 1 upwards. */
  downRanges?: [number, number][];
  topSpeed?: number;
  /** Braking distance without reaction time: `[from km/h, metres]`. */
  braking?: [number, number][];
  /** Longest braking the rule allows: `[from km/h, metres]`. */
  law?: [number, number][];
}

const car = { braking: [[30, 5.0], [40, 8.8]], law: [[30, 13], [40, 21]] } satisfies Partial<Published>;
const twoWheeler = { braking: [[30, 5.1]], law: [[30, 21]] } satisfies Partial<Published>;
const threeWheeler = { braking: [[30, 7.7]], law: [[30, 13]] } satisfies Partial<Published>;
const air = { braking: [[30, 10.9], [40, 18.0]], law: [[30, 13], [40, 21]] } satisfies Partial<Published>;

export const PUBLISHED: Record<string, Published> = {
  small: { ...car, from: 'cars-and-licences 2.4, Alto 800 column; braking 2.5, brake row', length: 3.445, turnRadius: 4.6 },
  larger: { ...car, from: 'cars-and-licences 2.4, Swift column; braking 2.5, brake row', length: 3.86, turnRadius: 4.8 },
  scooter: { ...twoWheeler, from: 'two-wheelers 4, scooter column', length: 1.833, turnRadius: 1.96 },
  motorcycle: {
    ...twoWheeler,
    from: 'two-wheelers 4, motorcycle column and speeds row',
    length: 2.0,
    turnRadius: 1.92,
    ratedRpm: 8000,
    gearRanges: [[0, 20], [15, 30], [20, 40], [30, Infinity]],
    downRanges: [[13, 16], [18, 23], [24, 30]],
  },
  auto: {
    ...threeWheeler,
    from: 'three-wheelers 5, passenger table; rated rpm from plan 1.1',
    length: 2.635,
    turnRadius: 2.88,
    lockCut: 0.81,
    ratedRpm: 3400,
    topSpeed: 52.7,
  },
  electricAuto: { ...threeWheeler, from: 'three-wheelers 5, e-auto (Treo) row', length: 2.769, turnRadius: 2.9 },
  goodsAuto: {
    ...threeWheeler,
    from: 'three-wheelers 5, goods row; no radius given, so the passenger lock angle',
    length: 3.315,
    turnRadius: 3.02,
    ratedRpm: 3600,
    topSpeed: 53,
  },
  bus: {
    ...air,
    from: 'buses 4, stage bus column; off-tracking from plan 2',
    length: 10.7,
    turnRadius: 9.85,
    offTracking: [15, 0.98],
    lockCut: 1.75,
    tailSwing: 0.55,
    ratedRpm: 2400,
    topSpeed: 70,
  },
  schoolBus: {
    ...air,
    from: 'buses 4, school bus column',
    length: 7.19,
    turnRadius: 7.25,
    lockCut: 1.1,
    tailSwing: 0.35,
    ratedRpm: 2800,
    topSpeed: 50,
  },
  van: {
    from: 'buses 4, van column; braking from the stopping distance line',
    length: 5.585,
    turnRadius: 6.5,
    lockCut: 1.05,
    tailSwing: 0.14,
    ratedRpm: 2950,
    topSpeed: 80,
    braking: [[40, 10.3]],
    law: [[40, 21]],
  },
  lorry: {
    ...air,
    from: 'goods-and-work 4.3 and 5.1',
    length: 9.495,
    turnRadius: 10.15,
    ratedRpm: 2500,
    offTracking: [12, 1.18],
    tailSwing: 0.53,
  },
  goodsCarrier: { from: 'goods-and-work 4.2 and 5.1', length: 3.8, turnRadius: 4.3, offTracking: [12, 0.19], ratedRpm: 3600 },
  tipper: {
    from: 'goods-and-work 4.4 and 5.1',
    length: 7.1,
    turnRadius: 8.5,
    offTracking: [12, 0.64],
    ratedRpm: 2500,
    topSpeed: 89,
  },
};

/**
 * Mismatches that stay until a family step (src/sim/vehicle/) does its part.
 * The data they need is all there.
 */
export const WAITING: Record<string, string> = {
  'auto top speed': 'threeWheeler.ts does not apply topKmh',
  'goodsAuto top speed': 'threeWheeler.ts does not apply topKmh',
  'bus top speed': 'heavy.ts does not apply topKmh',
  'schoolBus top speed': 'heavy.ts does not apply topKmh',
  'van top speed': 'heavy.ts does not apply topKmh',
  'tipper top speed': 'heavy.ts does not apply topKmh',
  'bus braking from 30': 'no air brake ramp yet',
  'bus braking from 40': 'no air brake ramp yet',
  'schoolBus braking from 30': 'no air brake ramp yet',
  'schoolBus braking from 40': 'no air brake ramp yet',
  'lorry braking from 30': 'no air brake ramp yet',
  'lorry braking from 40': 'no air brake ramp yet',
  'lorry loaded braking': 'load does not reach the brakes yet',
};
