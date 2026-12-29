/**
 * Gear controls. Step seconds and car shift speeds are our own (E).
 * The gates are picture data.
 */
import type { GearControl, ShiftStep } from '../../types.ts';

/** Lift and clutch together, lever, half clutch, clutch out with the accelerator. */
const change: ShiftStep[] = [
  { part: 'accelerator', to: 0, seconds: 0, text: 'gears.clutchIn' },
  { part: 'clutch', to: 1, seconds: 0.4, text: 'gears.clutchIn' },
  { part: 'gear', to: 1, seconds: 0.5, text: 'gears.gear' },
  { part: 'clutch', to: 0.5, seconds: 0.5, text: 'gears.halfClutch' },
  { part: 'clutch', to: 0, seconds: 0, text: 'gears.accelerator' },
  { part: 'accelerator', to: 1, seconds: 0.2, text: 'gears.accelerator' },
];
/** Clutch down and wait for the car to stand, then neutral. */
const stop: ShiftStep[] = [
  { part: 'accelerator', to: 0, seconds: 0, text: 'gears.clutchIn' },
  { part: 'brake', to: 1, seconds: 0, text: 'gears.clutchIn' },
  { part: 'clutch', to: 1, seconds: 0.4, text: 'gears.clutchIn' },
  { part: 'gear', to: 1, seconds: 0.5, text: 'gears.neutral' },
  { part: 'clutch', to: 0, seconds: 0.2, text: 'gears.clutchOut' },
];

const scripts: GearControl['scripts'] = {
  moveOff: { steps: change },
  up: { steps: change },
  down: { steps: change },
  reverse: { steps: change },
  stop: { steps: stop },
};

export const CAR_CONTROL: GearControl = {
  layout: 'hGate',
  clutch: 'leftFoot',
  gate: { [-1]: [2, 2], 0: [1, 1], 1: [0, 0], 2: [0, 2], 3: [1, 0], 4: [1, 2], 5: [2, 0] },
  scripts,
  up: [18, 30, 43, 55], // E file 10 3.4
  down: [11, 20, 32, 44], // E file 10 3.4
};

/** No gears to change and no clutch. */
export const STEPLESS: GearControl = { layout: 'none', clutch: 'none', scripts: {}, up: [], down: [] };

/** All down, neutral at the top (M two-wheelers H1, B1). Hand clutch. */
export const MOTORCYCLE_CONTROL: GearControl = {
  layout: 'footAllDown',
  clutch: 'leftHand',
  scripts,
  up: [17, 27, 37], // E inside the M speeds of two-wheelers H2
  down: [14, 21, 27], // E two-wheelers B1
};

/** The left hand squeezes and twists (M three-wheelers S18). */
function gripControl(up: number[], down: number[]): GearControl {
  return { layout: 'gripTwist', clutch: 'leftHand', scripts, up, down };
}

export const AUTO_CONTROL = gripControl([10, 20, 31], [7, 15, 24]); // G under each gear's top at 3400 rpm
export const GOODS_AUTO_CONTROL = gripControl([9, 16, 25, 36], [6, 12, 20, 29]); // G under each gear's top at 3600 rpm

function hGate(up: number[], down: number[], gate: GearControl['gate']): GearControl {
  return { layout: 'hGate', clutch: 'leftFoot', gate, scripts, up, down };
}

const six: GearControl['gate'] = { [-1]: [3, 2], 0: [1, 1], 1: [0, 0], 2: [0, 2], 3: [1, 0], 4: [1, 2], 5: [2, 0], 6: [2, 2] };
const five = CAR_CONTROL.gate;
const four: GearControl['gate'] = { [-1]: [2, 2], 0: [1, 1], 1: [0, 0], 2: [0, 2], 3: [1, 0], 4: [1, 2] };

// Every speed below is G: each change comes before the governed rpm of the gear it leaves.
export const BUS_CONTROL = hGate([10, 17, 29, 45, 60], [7, 12, 22, 35, 50], six);
export const LORRY_CONTROL = hGate([8, 14, 23, 36, 52], [6, 10, 18, 28, 42], six);
export const SCHOOL_BUS_CONTROL = hGate([10, 18, 30, 45], [7, 13, 23, 35], five);
export const VAN_CONTROL = hGate([15, 28, 45, 62], [10, 20, 35, 52], five);
export const CARRIER_CONTROL = hGate([14, 27, 42], [9, 19, 32], four);
