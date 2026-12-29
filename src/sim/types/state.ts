/** What the world holds while a drive runs. */
import type { TextKey, PieceId, ActorId, VehicleId, Gearbox, PathHelp, Weather, Indicator, Beam, Selector, Door, LookTarget, View } from './base.ts';
import type { Road, RoadPose, Outline } from './road.ts';
import type { AfterAction, Cue, ActorType, LampNow, Level } from './level.ts';
import type { RuleResult, RuleType } from './rules.ts';
import type { ShiftState, Vehicle } from './vehicle.ts';
import type { SimEvent } from './events.ts';

export interface SceneConfig {
  levelId: string;
  pass: string;
  variant: string;
  seed: number;
  vehicle: VehicleId;
  gearbox: Gearbox;
  pathHelp: PathHelp;
  /** "Drive it with help": accelerator limited to a safe speed, never brakes. */
  assisted: boolean;
}

export interface PlayerState extends RoadPose {
  x: number;
  y: number;
  z: number;
  heading: number;
  /** Signed, negative when moving backward. */
  speed: number;
  /** Road-wheel angle. */
  steer: number;
  /** Pedals as applied this step, 0 to 1. */
  throttle: number;
  brake: number;
  clutch: number;
  handbrake: boolean;
  selector: Selector;
  /** -1 reverse, 0 neutral, then the forward gears. */
  gear: number;
  rpm: number;
  shift: ShiftState;
  engineOn: boolean;
  stalled: boolean;
  indicator: Indicator;
  horn: boolean;
  /** Angle the vehicle leans, radians, right positive. 0 for a car. */
  lean: number;
  /** Current entry of the pass path. */
  pathIndex: number;
  /** Nearest road point, so the next search can start there. */
  roadIndex: number;
  /** Air brake pressure, bar. 0 without air brakes. */
  air: number;
  /** Brake heat, 0 cold to 1. */
  heat: number;
  door: Door;
  /** Index into `vehicle.loads`, -1 empty. */
  load: number;
  /** Angle of a lifted wheel, radians. */
  lift: number;
  /** Slow balance of a two-wheeler, 0 steady. */
  sway: number;
  /** A two-wheeler's foot is on the ground. */
  footDown: boolean;
  holdSpeed: boolean;
  /** Shown and judged at night only. */
  beam: Beam;
  /** Seconds a family step has been over one of its limits, such as grip. */
  overFor: number;
  /** A second such timer, for what a family judges at low speed, such as the foot. */
  slowFor: number;
  /** Brake pedal of the last step, before the family changed it. */
  pedal: number;
  /** Visual suspension only: they never change the driving path. */
  pitch: number;
  roll: number;
  heave: number;
}

type ActorPhase = 'waiting' | 'tied' | 'free' | 'after';

export interface ActorState extends RoadPose {
  id: ActorId;
  type: ActorType;
  x: number;
  y: number;
  z: number;
  heading: number;
  speed: number;
  phase: ActorPhase;
  after: AfterAction;
  /** The player can see it now. Hidden actors are not drawn. */
  visible: boolean;
  /** `World.time` of first sight, -1 if never. */
  seenAt: number;
  horn: boolean;
  indicator: Indicator;
  /** A person at a stop holding a hand out. */
  waving: boolean;
  /** A passenger who has got on or down. */
  served?: boolean;
}

/** Includes the road cells for the sight shading: 256 rows of 8, row first. */
export interface SightState {
  /** `D`: seen distance ahead of the front of the car. */
  distance: number;
  /** Speed that can stop within what is seen. */
  vSafe: number;
  exitVisible: boolean;
  /** 1 seen, 0 hidden. Index `row * 8 + column`, column 0 is the left edge. */
  cells: Uint8Array;
  /** Distance along the pass path of row 0, and between rows. */
  from: number;
  rowLength: number;
}

export interface LookState {
  /** `World.time` of the last look at each target; absent if never. */
  last: Partial<Record<LookTarget, number>>;
}

export interface HornState {
  /** `World.time` of the current or last press, -1 if never. */
  pressedAt: number;
  releasedAt: number;
  /** Start times of recent presses, for overuse. */
  recent: number[];
}

export interface RuleState {
  timer: number;
  /** `World.time` when the condition began, -1 if not running. */
  since: number;
  /** Reference value taken at that moment, such as a speed. */
  mark: number;
  fired: boolean;
}

export interface Mistake {
  rule: RuleType;
  result: Exclude<RuleResult, 'none'>;
  text: TextKey;
  /** `World.time` at which the mistake began, for the rewind. */
  beganAt: number;
  /** Costs nothing: no rewind counted, no card, no star lost. */
  free?: boolean;
}

type ScenePhase = 'driving' | 'rewind' | 'done';

export type DoubleStopCause =
  | 'overCentreLine'
  /** Too fast to stop in the road in view. Learner only. */
  | 'tooFast'
  /** Moved sideways or backed without a look. Learner only. */
  | 'noLook'
  | 'followedTooClose'
  | 'droveAtStanding'
  /** Nothing else applies: an oncoming vehicle and no braking in time. Learner only. */
  | 'didNotSlow'
  /** The other driver was backing. */
  | 'reversed';

/**
 * The instructor's stop, for screen and voice. Read it from `World.doubleStop`
 * and watch for the `doubleStop` event.
 *
 * `stage`: 'none' until it happens; 'braking' from the event `{stage: 'brake'}`
 * while both vehicles slow (the learner's pedals do nothing); 'stopped' from the
 * event `{stage: 'stopped'}`, when both stand. It happens at most once in a sim,
 * also across `restart`; `restart` sets it back to 'none'.
 *
 * `fault` picks the ending. 'other' ("we did well"): `phase` stays 'driving', the
 * learner has the pedals back and the other vehicle moves aside and passes, so
 * stop stepping while the scene plays. 'learner' or 'both' ("we had a part"):
 * `phase` is 'rewind' at 'stopped' and `rewinds` has gone up; call `restart`.
 * No `Mistake` is added. `learner` and `other` say why, never empty for a side at fault.
 */
export interface DoubleStop {
  stage: 'none' | 'braking' | 'stopped';
  actor: ActorId;
  fault: 'other' | 'learner' | 'both';
  learner: DoubleStopCause[];
  other: DoubleStopCause[];
  /** `World.time` at which the instructor braked, -1 if never. */
  at: number;
}

/**
 * Everything `step` changes. Allocated at load; `step` creates no new objects
 * apart from rare events. The recorder is kept outside.
 */
/** Room to each line of a bay in metres (negative is over it), and how it was driven there. */
export interface Parked {
  left: number;
  right: number;
  front: number;
  back: number;
  degrees: number;
  /** Changes between going forward and backward. */
  changes: number;
  /** Furthest it rolled against the chosen direction, metres. */
  rolled: number;
}

export interface World {
  config: SceneConfig;
  /** The player's vehicle, chosen once at load. */
  vehicle: Vehicle;
  level: Level;
  roads: Record<PieceId, Road>;
  outlines: Outline[];
  phase: ScenePhase;
  /** Seconds since the attempt began. */
  time: number;
  stepCount: number;
  /** 1 on the first attempt. */
  attempt: number;
  rewinds: number;
  /** State of the seeded random generator. */
  rng: number;
  weather: Weather;
  light: 'day' | 'night';
  /** Traffic lights and gates, in pass order. */
  lamps: LampNow[];
  player: PlayerState;
  actors: ActorState[];
  sight: SightState;
  looks: LookState;
  horn: HornState;
  camera: { view: View; locked: boolean };
  cue: Cue;
  doubleStop: DoubleStop;
  /** The quiet-zone edge has held the car in this attempt ("Help used"). */
  edgeHeld: boolean;
  /** Indexed like `level.stars.careful`: false once a habit is broken or not yet shown. */
  habits: boolean[];
  /** How the pass's bay was left, measured each time the handbrake holds the vehicle in place. */
  parked: Parked | null;
  /** Indexed like the pass beats: each fires once per attempt. */
  beatsFired: boolean[];
  /** Indexed like the rules active in this pass, the built-in one last. */
  ruleStates: RuleState[];
  /** Notes and mentions wait for the next rest point. */
  mistakes: Mistake[];
  /** Cleared at the start of every step. */
  events: SimEvent[];
}
