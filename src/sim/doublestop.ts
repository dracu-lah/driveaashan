/**
 * Double Stop: at the last moment that
 * still leaves room, the instructor's brake stops the learner and the other
 * driver stops too. Never for walkers, animals or quiet zones. If there is no
 * longer room to stop, nothing happens here and the ordinary rules stay in charge.
 */
import type { Actor } from './traffic.ts';
import { placeActor } from './traffic.ts';
import type { Path } from './path.ts';
import type { DoubleStop, DoubleStopCause, DriveInput, PlayerState, Vehicle } from './types.ts';

/** Room wanted between the two, over the 0.5 m asked for: bends shorten it. */
const ROOM = 0.8;
/** Share of the full brake counted on when deciding, so the real stop is shorter. */
const TRUSTED = 0.85;
/** The other driver's hard braking on a dry road, m/s^2. */
const OTHER_HARD = 6;
/** Slower than this is a nudge, not a crash, m/s. */
const MIN_CLOSING = 3;
/** Seconds the other vehicle has been in view before the instructor steps in. */
const DECIDED = 1;
/** Side overlap, over touching, that still counts as on course. */
const SIDE_SLACK = 0.1;
/** Leeway for the causes. */
const OVER_LINE = 0.15;
const OVER_SPEED = 0.5;
const SIDEWAYS_MOVE = 0.3;
const LOOKED_WITHIN = 3;
const G = 9.81;

export function createDoubleStop(): DoubleStop {
  return { stage: 'none', actor: '', fault: 'other', learner: [], other: [], at: -1 };
}

export function resetDoubleStop(out: DoubleStop): void {
  out.stage = 'none';
  out.actor = '';
  out.fault = 'other';
  out.learner.length = 0;
  out.other.length = 0;
  out.at = -1;
}

/** What the trigger needs about the learner; one object, rewritten each step. */
export interface Learner {
  u: number;
  t: number;
  front: number;
  rear: number;
  halfWidth: number;
  /** Speed along and across the pass path, right positive. */
  along: number;
  across: number;
  /** Braking it can count on, m/s^2, and the seconds before it bites. */
  decel: number;
  lag: number;
  time: number;
}

export function learnerDecel(vehicle: Vehicle, player: PlayerState, brakeScale: number, slope: number): number {
  const mass = vehicle.mass + (vehicle.loads?.[player.load]?.mass ?? 0);
  const brake = Math.min(vehicle.brake, vehicle.brakeForce ? vehicle.brakeForce / mass : Infinity);
  return Math.max(0.5, TRUSTED * brake * brakeScale + vehicle.rolling * G + G * Math.sin(slope));
}

const stopping = (speed: number, decel: number, lag: number): number => speed * lag + speed ** 2 / (2 * decel);

/**
 * True when `actor` and the learner are on course to touch and this is the last
 * moment at which braking by both still leaves the room.
 */
export function onCourse(learner: Learner, actor: Actor, brakeScale: number, dt: number): boolean {
  const { state, shape, dir } = actor;
  const type = state.type;
  if (type === 'walker' || type === 'animal' || actor.gone || state.phase === 'tied' || actor.angle) return false;
  if (!state.visible || state.seenAt < 0 || learner.time - state.seenAt < DECIDED) return false;

  const low = actor.u - (dir > 0 ? shape.rear : shape.front);
  const high = actor.u + (dir > 0 ? shape.front : shape.rear);
  // 1 if it is ahead of the learner in the path, -1 if behind.
  const side = low + high >= 2 * learner.u + learner.front - learner.rear ? 1 : -1;
  const mine = side * learner.along;
  if (mine <= 0) return false;
  const gap = side > 0 ? low - (learner.u + learner.front) : learner.u - learner.rear - high;
  // Its speed toward the learner; negative when it moves away.
  const theirs = -side * dir * state.speed;
  const closing = mine + theirs;
  if (closing < MIN_CLOSING || gap <= 0) return false;

  const t = learner.t + learner.across * (gap / closing);
  if (Math.abs(t - actor.t) >= learner.halfWidth + shape.width / 2 + SIDE_SLACK) return false;

  const otherDecel = OTHER_HARD * brakeScale;
  // One moving away is taken to brake no harder than the learner, so the gap only shrinks until both stand.
  const other = theirs > 0 ? stopping(theirs, otherDecel, 0) : -stopping(-theirs, Math.min(otherDecel, learner.decel), 0);
  const needed = stopping(mine, learner.decel, learner.lag) + other + ROOM;
  return gap >= needed && gap <= needed + 2 * closing * dt + 0.2;
}

export interface Evidence {
  speed: number;
  vSafe: number;
  /** The learner's farthest tyre right of the centre line, metres. */
  rightOfCentre: number;
  /** Learner's `World.time` of the last look at each side, and behind while reversing. */
  lookedLeft: number;
  lookedRight: number;
  lookedBack: boolean;
}

/** Fills the report at the moment the instructor brakes. */
export function report(out: DoubleStop, learner: Learner, actor: Actor, seen: Evidence): void {
  const { state, shape, dir } = actor;
  out.stage = 'braking';
  out.actor = state.id;
  out.at = learner.time;
  const mine: DoubleStopCause[] = out.learner;
  const theirs: DoubleStopCause[] = out.other;
  if (dir < 0 && seen.rightOfCentre > OVER_LINE) mine.push('overCentreLine');
  if (seen.speed > seen.vSafe + OVER_SPEED) mine.push('tooFast');
  const look = learner.across > 0 ? seen.lookedRight : seen.lookedLeft;
  const blindSide = Math.abs(learner.across) > SIDEWAYS_MOVE && (learner.time - look > LOOKED_WITHIN);
  if (blindSide || (learner.along < 0 && !seen.lookedBack)) mine.push('noLook');

  // `actor.t` is in the learner's direction, so an oncoming vehicle's own side is right of centre.
  if (dir < 0 && actor.t - shape.width / 2 < -OVER_LINE) theirs.push('overCentreLine');
  if (state.speed < 0) theirs.push('reversed');

  if (mine.length === 0 && theirs.length === 0) {
    if (state.speed === 0) mine.push('droveAtStanding');
    else mine.push(dir > 0 ? 'followedTooClose' : 'didNotSlow');
  }
  out.fault = mine.length === 0 ? 'other' : theirs.length === 0 ? 'learner' : 'both';
}

/** The learner's controls under the instructor's foot: full brake, clutch down, no accelerator. */
export function holdPedals(out: DriveInput, input: DriveInput): DriveInput {
  Object.assign(out, input);
  out.throttle = 0;
  out.brake = 1;
  out.frontBrake = 1;
  out.clutch = 1;
  out.holdSpeed = false;
  return out;
}

/** The other driver brakes hard in its own lane, from where it was before this step. */
export function haltActor(actor: Actor, path: Path, u: number, t: number, speed: number, brakeScale: number, dt: number): void {
  const slowed = Math.max(0, Math.abs(speed) - OTHER_HARD * brakeScale * dt) * Math.sign(speed);
  actor.u = u + actor.dir * slowed * dt;
  actor.t = t;
  actor.state.speed = slowed;
  placeActor(actor, path);
}
