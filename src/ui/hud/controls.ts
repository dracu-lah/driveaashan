/** The controls each kind of vehicle puts on screen. A new vehicle or gearbox is a new list. */
import type { GearRequest } from '../../sim/types.ts';

export type ControlId =
  | 'leftMirror'
  | 'insideMirror'
  | 'rightMirror'
  | 'roadMirror'
  | 'signalLeft'
  | 'signalRight'
  | 'lookLeft'
  | 'lookRight'
  | 'steer'
  | 'brake'
  | 'accelerator'
  | 'horn'
  | 'beam'
  | 'view'
  | 'handbrake'
  | 'gear'
  | 'clutch'
  | 'gearKnob'
  | 'rearBrake'
  | 'rearLever'
  | 'frontBrake'
  | 'holdSpeed'
  | 'door'
  | 'pause';

export const CAR_AUTOMATIC: readonly ControlId[] = [
  'leftMirror',
  'insideMirror',
  'rightMirror',
  'roadMirror',
  'signalLeft',
  'lookLeft',
  'lookRight',
  'signalRight',
  'steer',
  'brake',
  'accelerator',
  'horn',
  'view',
  'handbrake',
  'gear',
  'pause',
];

/** The automatic with the player picking forward gears on the knob. D and R stay. */
export const CAR_CHOOSE: readonly ControlId[] = [...CAR_AUTOMATIC, 'gearKnob'];

/** A manual car: a clutch above steering, and the knob has every gear. */
export const CAR_MANUAL: readonly ControlId[] = [...CAR_AUTOMATIC.filter((id) => id !== 'gear'), 'clutch', 'gearKnob'];

/** Sayippu drives: only the brake is the learner's. */
export const BRAKE_ONLY: readonly ControlId[] = ['brake', 'view', 'pause'];

/** A clutch drill: a manual car on a straight road, with no signals. */
export const CLUTCH_DRILL: readonly ControlId[] = [
  'leftMirror', 'insideMirror', 'rightMirror', 'lookLeft', 'lookRight', 'steer', 'brake', 'accelerator', 'horn', 'view',
  'handbrake', 'clutch', 'gearKnob', 'pause',
];

/** Whether the knob has R below N: a car, bus or lorry with a clutch. An auto keeps its lever. */
export const knobReverses = (controls: readonly ControlId[], ride: string | undefined): boolean =>
  controls.includes('clutch') && ride !== 'auto' && ride !== 'motorcycle';

/** What a flick of the knob asks for, `gear` being the letter it shows. Null where it asks nothing. */
export function knobRequest(upward: boolean, gear: string, reverses: boolean): GearRequest | null {
  if (reverses && !upward && gear === 'N') return 'R';
  if (gear === 'R' && !upward) return null;
  return upward ? 'up' : 'down';
}

/** What `?ride=` accepts. The website lists these as drivable. */
export const RIDES = ['scooter', 'motorcycle', 'auto', 'bus', 'lorry'] as const;
export type RideId = (typeof RIDES)[number];

export const isHeavyRide = (ride: RideId | undefined): boolean => ride === 'bus' || ride === 'lorry';

/**
 * A bus or a lorry: two side mirrors and a look out on the right. "Hold speed"
 * takes the place of the D and R button once moving; the knob has R with gears.
 */
function heavyControls(clutch: boolean, door: boolean): readonly ControlId[] {
  return [
    'leftMirror', 'rightMirror', 'roadMirror', 'signalLeft', 'lookRight', 'signalRight', 'steer',
    'brake', 'accelerator', 'horn', 'view', 'handbrake', 'holdSpeed', ...(door ? (['door'] as const) : []), 'pause',
    ...(clutch ? (['clutch', 'gearKnob'] as const) : (['gear'] as const)),
  ];
}

/**
 * An auto-rickshaw: one foot brake, a parking brake by hand and a reverse lever
 * (`gear`). With gears, the left hand has a clutch lever and a twist grip.
 */
function autoControls(clutch: boolean): readonly ControlId[] {
  return [
    'leftMirror', 'rightMirror', 'roadMirror', 'signalLeft', 'lookLeft', 'lookRight', 'signalRight', 'steer',
    'brake', 'accelerator', 'horn', 'view', 'handbrake', 'gear', 'pause',
    ...(clutch ? (['clutch', 'gearKnob'] as const) : []),
  ];
}

/**
 * A two-wheeler. Both brake layouts are listed and the HUD shows one of them. The
 * rear brake is a lever on a scooter and a pedal beside GO on a motorcycle.
 */
export function rideControls(ride: RideId, clutch: boolean): readonly ControlId[] {
  if (ride === 'auto') return autoControls(clutch);
  if (isHeavyRide(ride)) return heavyControls(clutch, ride === 'bus');
  const rear: ControlId = ride === 'scooter' ? 'rearLever' : 'rearBrake';
  return [
    'leftMirror', 'rightMirror', 'roadMirror', 'signalLeft', 'lookLeft', 'lookRight', 'signalRight', 'steer',
    rear, 'brake', 'frontBrake', 'accelerator', 'horn', 'view', 'pause',
    ...(clutch ? (['clutch', 'gearKnob'] as const) : []),
  ];
}
