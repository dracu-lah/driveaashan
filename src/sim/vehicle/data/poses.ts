/**
 * Where hands and feet rest and end, metres from the eye. Which limb works
 * which control follows the real vehicle. Every point is G: placed
 * by eye height and reach, until read from a manual or a photo of a real cab.
 */
import type { Vehicle } from '../../types.ts';

type Poses = Vehicle['poses'];

const bars: Poses = {
  steering: { limb: 'rightHand', rest: [0.33, -0.45, 0.45], end: [0.33, -0.45, 0.45] }, // G
  accelerator: { limb: 'rightHand', rest: [0.33, -0.45, 0.45], end: [0.33, -0.47, 0.45] }, // G
  frontBrake: { limb: 'rightHand', rest: [0.3, -0.43, 0.5], end: [0.3, -0.43, 0.46] }, // G
};

export const MOTORCYCLE_POSES: Poses = {
  ...bars,
  clutch: { limb: 'leftHand', rest: [-0.3, -0.43, 0.5], end: [-0.3, -0.43, 0.46] }, // G
  gear: { limb: 'leftFoot', rest: [-0.2, -1.15, 0.25], end: [-0.2, -1.2, 0.25] }, // G
  brake: { limb: 'rightFoot', rest: [0.2, -1.15, 0.25], end: [0.2, -1.2, 0.25] }, // G
};

/** Both brakes are hand levers. */
export const SCOOTER_POSES: Poses = {
  ...bars,
  brake: { limb: 'leftHand', rest: [-0.3, -0.43, 0.5], end: [-0.3, -0.43, 0.46] }, // G
};

/** One left hand squeezes, then twists, so the two never overlap. */
export const AUTO_POSES: Poses = {
  ...bars,
  clutch: { limb: 'leftHand', rest: [-0.33, -0.45, 0.45], end: [-0.33, -0.45, 0.41] }, // G
  gear: { limb: 'leftHand', rest: [-0.33, -0.45, 0.45], end: [-0.33, -0.48, 0.45] }, // G
  brake: { limb: 'rightFoot', rest: [0.15, -1.05, 0.55], end: [0.15, -1.1, 0.6] }, // G
};

/** Seated behind a wheel, right-hand drive, pedals on the floor. */
export const HEAVY_POSES: Poses = {
  steering: { limb: 'rightHand', rest: [0.2, -0.55, 0.45], end: [0.2, -0.55, 0.45] }, // G
  clutch: { limb: 'leftFoot', rest: [-0.15, -1.2, 0.55], end: [-0.15, -1.25, 0.7] }, // G
  brake: { limb: 'rightFoot', rest: [0.05, -1.2, 0.55], end: [0.05, -1.25, 0.7] }, // G
  accelerator: { limb: 'rightFoot', rest: [0.2, -1.2, 0.55], end: [0.2, -1.25, 0.65] }, // G
  gear: { limb: 'leftHand', rest: [-0.45, -0.8, 0.25], end: [-0.45, -0.8, 0.4] }, // G
  parkingBrake: { limb: 'leftHand', rest: [-0.45, -0.85, 0.05], end: [-0.45, -0.7, -0.05] }, // G
};

/** Bars, with a foot brake and nothing to change. */
export const ELECTRIC_AUTO_POSES: Poses = { ...bars, brake: AUTO_POSES.brake };
