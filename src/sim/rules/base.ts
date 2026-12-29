/** What every rule reads and returns. It imports no rule, so the rule files can all share it. */
import type { CoursePlace } from '../course.ts';
import type { PlacedBay } from '../bay.ts';
import type { Hole } from '../road/potholes.ts';
import type { Town } from '../town/town.ts';
import type {
	ActorHeading,
	ActorId,
	ActorType,
	HornState,
	LookState,
	LookTarget,
	Mistake,
	PlayerState,
	RuleState,
	SimEvent,
	Vehicle,
} from '../types.ts';

/** Slack for sums of 1/60 s steps. */
export const EPSILON = 1e-9;

export interface RuleActor {
  seenAt: number;
  visible: boolean;
  /** Has got in. */
  served?: boolean;
  speed: number;
  /** Where it is, to tell whether it has moved. */
  u: number;
  type: ActorType;
  heading: ActorHeading;
  /** Metres right of centre in the player's driving direction. */
  t: number;
  /** Speed it has, or is about to have once sent, m/s. */
  pace: number;
  front: number;
  rear: number;
  halfWidth: number;
  /** Metres ahead of and right of the player's reference point, in the player's own frame. */
  ahead: number;
  right: number;
  /** On the road and not waiting to be released from its meeting point. */
  present: boolean;
}

export interface Range {
  from: number;
  to: number;
}

/** A rule's `piece`, `from`, `to` and `bay` in path and world metres. */
export interface Span extends Range {
  bay?: PlacedBay;
}

export interface RuleContext {
  time: number;
  dt: number;
  speed: number;
  vSafe: number;
  exitVisible: boolean;
  u: number;
  prevU: number;
  /** Metres to the bend line; NaN without a bend. */
  toBend: number;
  inBend: boolean;
  inYard: boolean;
  steerInput: number;
  brake: number;
  stopped: boolean;
  /** Outer tyre edge farthest right of the centre line. */
  rightOfCentre: number;
  /** Outer tyre edge farthest past the firm edge; negative on the road. */
  pastEdge: number;
  /** The same for the tyres of each axle: rear wheels that cut a corner show here. */
  rearPastEdge: number;
  frontPastEdge: number;
  /** Heading of the road beside the rear axle. */
  roadHeading: number;
  contact: boolean;
  /** The back of the player touched. */
  contactRear: boolean;
  /** The middle of a side touched. */
  contactSide: boolean;
  horn: HornState;
  /** The horn went down this step. */
  hornStarted: boolean;
  /** A press of `SHORT_PRESS` or less has ended in this attempt. */
  shortHorn: boolean;
  actors: Map<ActorId, RuleActor>;
  looks: LookState;
  /** The looks the player's vehicle has. */
  vehicleLooks: readonly LookTarget[];
  /** Reference point to the front and the back, and half the width. */
  front: number;
  rear: number;
  halfWidth: number;
  wheelbase: number;
  /** Lane position of the player, and paved half widths there. */
  t: number;
  roadLeft: number;
  roadRight: number;
  /** Metres moved forward and backward since last standing, now and a step ago. */
  moved: number;
  prevMoved: number;
  backed: number;
  prevBacked: number;
  /** `time` at which that movement began. */
  movedFrom: number;
  /** Backward speed, 0 when going forward. */
  backSpeed: number;
  /** The indicator came on this step. */
  signalled: boolean;
  /** The handbrake went on this step. */
  parked: boolean;
  /** Metres rolled against the chosen direction from the furthest point reached. */
  rolled: number;
  /** The player came from off the left edge onto the road this step. */
  joined: boolean;
  /** Slowing, m/s^2. */
  slowing: number;
  /** Humps of the path, as `u` of their ends. */
  humps: Range[];
  x: number;
  z: number;
  heading: number;
  tyres: readonly (readonly [right: number, ahead: number])[];
  potholes?: readonly Hole[];
  /** For family and stop rules: the whole player, its vehicle and the events of this step. */
  player: Readonly<PlayerState>;
  vehicle: Vehicle;
  events: readonly SimEvent[];
  /** Where the player is on the level's course, if it has one. */
  course?: CoursePlace;
  /** Junctions, tracks, lines, lamps and the road users themselves. */
  town: Town;
}

/** What a rule found: the step starts from the rule's own `then` and `text`. */
export interface Verdict {
  broken: boolean;
  result: Mistake['result'];
  text: string;
  /** See `Mistake.free`. */
  free?: boolean;
}

/** True once `on` has held for longer than `seconds`. */
export function held(state: RuleState, on: boolean, seconds: number, context: RuleContext): boolean {
  if (!on) {
    state.timer = 0;
    state.since = -1;
    return false;
  }
  if (state.since < 0) state.since = context.time - context.dt;
  state.timer += context.dt;
  return state.timer > seconds + EPSILON;
}

export function crossed(before: number, now: number, mark: number): boolean {
  return before <= mark && now > mark;
}
