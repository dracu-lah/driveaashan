/** What a vehicle is and how it changes gear. */
import type { TextKey, VehicleId, LookTarget } from './base.ts';

export type ShiftKind = 'moveOff' | 'up' | 'down' | 'stop' | 'reverse';
export type ShiftPart = 'clutch' | 'gear' | 'accelerator' | 'brake' | 'air';

/**
 * One part of a change. `to` is where it ends: 1 is a clutch fully down, a
 * pressed pedal or a lever in the new gear. A step of 0 seconds moves together
 * with the step after it.
 */
export interface ShiftStep {
  part: ShiftPart;
  to: number;
  seconds: number;
  text: TextKey;
}

export interface ShiftScript {
  steps: ShiftStep[];
}

export interface GearControl {
  /** `gripTwist` has reverse on its own lever. */
  layout: 'hGate' | 'footAllDown' | 'footOneDown' | 'gripTwist' | 'none';
  clutch: 'leftFoot' | 'leftHand' | 'none';
  /** Path of the gate: gear number to [column, row], 0 is neutral, -1 reverse. Row 1 is the neutral line. */
  gate?: Record<number, [number, number]>;
  scripts: Partial<Record<ShiftKind, ShiftScript>>;
  /** km/h for each change: `up[0]` is 1 to 2, `down[0]` is 2 to 1. */
  up: number[];
  down: number[];
}

export interface ShiftState {
  kind: ShiftKind | null;
  /** 0 to 1 through the change. */
  t: number;
  from: number;
  to: number;
  /** 1 is fully down. */
  clutch: number;
  /** 1 is the accelerator fully off. */
  lift: number;
  /** Changes started. */
  count: number;
  /** Seconds since the last change ended. */
  since: number;
  /** Manual only: seconds the engine has been too slow, and seconds towards starting again. */
  stallFor: number;
  startFor: number;
  /** Manual only: seconds left to say that a gear needs the clutch. */
  refused: number;
  /** Seconds the engine has laboured in too high a gear. */
  labourFor: number;
}

export type Family = 'car' | 'twoWheeler' | 'threeWheeler' | 'heavy';
type Limb = 'leftHand' | 'rightHand' | 'leftFoot' | 'rightFoot';
type ControlPart = 'steering' | 'clutch' | 'gear' | 'accelerator' | 'brake' | 'frontBrake' | 'parkingBrake';
/** Metres from the driver's eye. */
type Vec3 = [right: number, up: number, ahead: number];

/** One vehicle: everything that differs between vehicles is here. */
export interface Vehicle {
  /** Its key in `VEHICLES`. */
  id: VehicleId;
  family: Family;
  name: TextKey;
  length: number;
  width: number;
  height: number;
  wheelbase: number;
  frontOverhang: number;
  rearOverhang: number;
  /** `trackFront` 0 is one front wheel. Both tracks 0 is a two-wheeler. */
  trackFront: number;
  trackRear: number;
  tyreWidth: number;
  /** Missing means `tyreWidth`. A twin pair counts as one wide tyre. */
  rearTyreWidth?: number;
  wheelRadius: number;
  /** Cut off each corner of the outline. */
  corner: number;
  /** Driver's eye: right of centre, height, ahead of the rear axle. */
  eye: { right: number; height: number; ahead: number };
  /** Looks this vehicle has. Look rules ask for these only. */
  looks: LookTarget[];
  /** Picture and words only, never the physics. */
  steering: 'wheel' | 'bars';
  /** Road-wheel lock, radians. */
  deltaLock: number;
  /** Sideways acceleration the steering never exceeds, m/s^2. */
  ayMax: number;
  mass: number;
  rolling: number;
  cdA: number;
  loads?: { id: string; name: TextKey; mass: number; cgHeight?: number; cgAhead?: number }[];
  /** Drives easy ride in every vehicle. */
  auto: { fMax: number; pMax: number };
  engine: { peakNm: number; peakRpm: number; inertia: number; idleRpm: number };
  /** Empty when stepless. */
  gears: number[];
  reverseGear: number;
  finalDrive: number;
  clutchNm: number;
  /**
   * Where the clutch takes: the pedal position (1 fully down) at which it starts,
   * and the travel from there to a full grip. Missing means the usual place.
   */
  bite?: { from: number; span: number };
  efficiency: number;
  gearControl: GearControl;
  /** Exhaust brake. */
  retarderNm?: number;
  /** The vehicle's own speed limit, km/h. The lower of this and the level's holds. */
  topKmh?: number;
  /** m/s^2 at full pedal. */
  brake: number;
  handbrake: number;
  brakes: 'one' | 'frontRear' | 'air';
  air?: { ramp: number; full: number; warn: number; lock: number; perPress: number; refill: number };
  /** N. Slowing is min(brake, brakeForce / total mass). */
  brakeForce?: number;
  /** Only vehicles that lean or tip. */
  cg?: { height: number; ahead: number };
  /** Outside camera. */
  tilted: { back: number; up: number };
  /** Keys of the model table and the sound set. */
  model: string;
  sound: string;
  /** Where a limb rests and where it ends, for each control. */
  poses: Partial<Record<ControlPart, { limb: Limb; rest: Vec3; end: Vec3 }>>;
}

/** Old names, for code written before the format. Use `VehicleId` and `Vehicle`. */
export type CarId = VehicleId;
export type CarParams = Vehicle;
