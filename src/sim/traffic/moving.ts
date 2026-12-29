/** How a road user moves of its own accord, step by step. */
import { pathU, widthsOnPath } from '../path.ts';
import { SIGHT_MAX } from '../sight.ts';
import type { AfterAction, SimEvent } from '../types.ts';
import { type Actor, type Ahead, type ActorContext, widths, actorSeen, putAt, gapTo, sidesClear, clearOf, CLEAR } from './actor.ts';

const CREEP = 8 / 3.6;
const REVERSE = 5 / 3.6;
/** Sideways speed when pulling over or stepping aside, m/s. */
const SIDEWAYS = 0.6;
/** Turning straight after backing out, degrees a second. */
const SWING = 60;
/** How far a passing vehicle may put its wheels past the edge or shoulder. */
const VERGE = 0.4;
/** Room kept ahead when it must stop for the player. */
const HALT = 1.5;
/** A walker steps off the road when the player is this near. */
const STEP_ASIDE = 12;
const HORN_LASTS = 0.4;
/** `flashOnce` waits this far short of the player. */
const WAIT_GAP = 25;
/** `flashOnce` flashes after the player has stood this long. */
const FLASH_AFTER = 1;
/** Reverse lights on this long, with a look behind, and a follower backs away. */
const ROOM_AFTER = 1.5;
/** Room a follower backs away to give. */
const ROOM = 6;
/** Where `pauseSeconds` is taken, metres of backing. */
const PAUSE_AFTER = 4;
/** `hornOnceBehind` sounds after the player has stood this long. */
const HORN_AFTER = 3;

export function moveTied(actor: Actor, context: ActorContext, ahead: Ahead): void {
  const { blocking } = context;
  const nearest = ahead.u + ahead.front + actor.shape.front + 2;
  putAt(actor, context, Math.max(actor.meetU + (actor.meetU - ahead.u), ahead.seenTo + 2 + actor.shape.front, nearest));
  for (let i = 0; i < 60 && actorSeen(actor, blocking, ahead.eye); i++) putAt(actor, context, actor.u + 1);
  const wait = actor.spec.meetAt!.orStopped;
  // One who waits short of the meeting point is met there all the same.
  if (wait !== undefined && ahead.stoppedFor >= wait && ahead.u >= actor.meetU - 30) actor.state.phase = 'free';
  if (ahead.u < actor.meetU) return;
  // Release it where the sight line has just reached it.
  while (!actorSeen(actor, blocking, ahead.eye) && actor.u > nearest) putAt(actor, context, actor.u - 0.25);
  actor.state.phase = 'free';
}

/** Where it pulls over: its own left edge, in the player's `t`, using shoulder and verge. */
function ownLeftT(actor: Actor, context: ActorContext): number {
  const verge = context.defaults.verge ?? VERGE;
  widthsOnPath(context.path, actor.u, widths);
  const edge = actor.dir > 0 ? -(widths.left + widths.shoulderLeft + verge) : widths.right + widths.shoulderRight + verge;
  return edge + actor.dir * (actor.shape.width / 2);
}

function toward(value: number, target: number, step: number): number {
  return value + Math.max(-step, Math.min(step, target - value));
}

export function honk(actor: Actor, ahead: Ahead, events: SimEvent[]): void {
  actor.hornUntil = ahead.time + HORN_LASTS;
  events.push({ type: 'hornReply', actor: actor.state.id, audible: actor.spec.replyAudible ?? true });
}

/** `makeRoom` and `hornOnceBehind`: it waits behind, and backs away for a reversing player. */
function follow(actor: Actor, ahead: Ahead, events: SimEvent[], dt: number): void {
  const { state, spec } = actor;
  state.speed = 0;
  const room = gapTo(actor, ahead);
  if (spec.followGap !== undefined && ahead.reverseFor === 0 && actor.u < ahead.u && room > spec.followGap) {
    state.speed = Math.min(actor.cruise, room - spec.followGap);
    actor.u += state.speed * dt;
    return;
  }
  if (state.after === 'hornOnceBehind' && !actor.honked && actor.waited >= HORN_AFTER) {
    actor.honked = true;
    honk(actor, ahead, events);
  }
  if (ahead.reverseFor >= ROOM_AFTER && ahead.lookedBack) actor.making = true;
  if (!actor.making || gapTo(actor, ahead) >= ROOM) return;
  if (actor.backed >= PAUSE_AFTER && actor.paused < (spec.pauseSeconds ?? 0)) {
    actor.paused += dt;
    return;
  }
  state.phase = 'after';
  state.speed = -REVERSE;
  actor.u -= REVERSE * dt;
  actor.backed += REVERSE * dt;
}

/** A crossing walker goes to the other side once sent. */
function cross(actor: Actor, context: ActorContext, dt: number): void {
  widthsOnPath(context.path, actor.u, widths);
  const far = actor.across * ((actor.across > 0 ? widths.right : widths.left) + actor.shape.width / 2 + 0.6);
  const moving = actor.sent && (far - actor.t) * actor.across > 0;
  actor.state.speed = moving ? actor.cruise : 0;
  if (moving) actor.t = toward(actor.t, far, actor.cruise * dt);
}

/** Actions that leave a parked road user where it is until a beat sends it. */
const HELD: ReadonlySet<AfterAction> = new Set<AfterAction>(['passPlayer', 'moveLeftAndPass', 'walkOn', 'stopAndWait']);

/** Reverses across to `t`, as out of a gate, then swings round to face along the road. */
function backOut(actor: Actor, t: number, dt: number): void {
  if (actor.t !== t) {
    actor.t = toward(actor.t, t, REVERSE * dt);
    actor.state.speed = -REVERSE;
  } else {
    actor.angle = toward(actor.angle!, 0, SWING * dt);
    actor.state.speed = 0;
  }
}

/** A road user that yields drives on once the learner has stood this long. */
const WAVED_ON = 3;

/** On its own road: at its speed, behind the one in front, braking for a learner in its way. */
function driveTrack(actor: Actor, context: ActorContext, ahead: Ahead, dt: number): void {
  const { state, shape, spec } = actor;
  const { defaults, path } = context;
  actor.braking = 0;
  if (spec.parkedAt && !actor.sent) {
    state.speed = 0;
    return;
  }
  const full = defaults.otherBrake;
  if (spec.type === 'train') {
    state.speed = context.mayRoll?.(actor) === false ? 0 : actor.cruise;
    actor.u += state.speed * dt;
    if (actor.sent) state.phase = 'after';
    actor.gone = actor.u - shape.rear > path.length;
    return;
  }
  const front = actor.u + shape.front;
  let want = actor.cruise;
  let rate = full;
  if (!clearOf(actor, ahead) && !sidesClear(actor, ahead)) {
    const gap = gapTo(actor, ahead) - HALT;
    const along = Math.max(0, ahead.along ?? 0);
    const closing = Math.max(0, state.speed - along);
    const need = closing ** 2 / (2 * Math.max(gap, 0.3));
    if (need > full / 4 || gap < 0) {
      want = Math.min(want, along);
      rate = Math.min(full, Math.max(need * 1.15, 1));
      actor.braking = need;
    }
  }
  for (const other of context.others?.() ?? []) {
    if (other === actor || other.gone || other.spec.track !== spec.track || other.u <= actor.u) continue;
    const gap = other.u - other.shape.rear - front - HALT;
    if (gap < state.speed ** 2 / full + 2) want = Math.min(want, gap < 1 ? 0 : other.state.speed);
  }
  if (spec.order === 'yields' && spec.holdAt && ahead.coming && ahead.stoppedFor < WAVED_ON) {
    const left = pathU(path, spec.holdAt.piece, spec.holdAt.s) - front;
    if (left > -0.3) want = Math.min(want, left < 0.3 ? 0 : Math.sqrt(full * left));
  }
  const lamp = spec.lamp === undefined ? undefined : context.lampState?.(spec.lamp);
  if (lamp && lamp !== 'green' && lamp !== 'open' && spec.holdAt) {
    const left = pathU(path, spec.holdAt.piece, spec.holdAt.s) - front;
    // Too near to stop when it turned, it drives on.
    if (left > -0.3 && left >= state.speed ** 2 / (2 * full) - 0.3) want = Math.min(want, left < 0.3 ? 0 : Math.sqrt(full * left));
  }
  state.speed = toward(state.speed, want, rate * dt);
  actor.u += state.speed * dt;
  if (actor.sent) state.phase = 'after';
  actor.gone = actor.u - shape.rear > path.length;
}

export function drive(actor: Actor, context: ActorContext, ahead: Ahead, events: SimEvent[], dt: number): void {
  const { state, shape } = actor;
  const { defaults, path } = context;
  const reacted = state.seenAt >= 0 && ahead.time - state.seenAt >= defaults.otherDelay;
  const passed = clearOf(actor, ahead);
  const after: AfterAction = state.after;
  const gap = gapTo(actor, ahead);
  actor.waited = state.visible && ahead.stopped ? actor.waited + dt : 0;

  if (actor.spec.track !== undefined) {
    driveTrack(actor, context, ahead, dt);
    return;
  }
  if (actor.spec.heading === 'crossing') {
    cross(actor, context, dt);
    return;
  }
  if (actor.spec.parkedAt && !actor.sent && HELD.has(after)) {
    state.speed = 0;
    return;
  }
  const merge = actor.sent ? actor.spec.mergeT : undefined;
  if (merge !== undefined && actor.angle) {
    backOut(actor, actor.dir * merge, dt);
    return;
  }
  if (after === 'makeRoom' || after === 'hornOnceBehind') {
    follow(actor, ahead, events, dt);
    return;
  }

  if (state.type === 'walker' || state.type === 'animal') {
    // They always step clear of the player.
    widthsOnPath(path, actor.u, widths);
    if (gap < STEP_ASIDE && !passed) {
      const sign = Math.sign(actor.t) || -1;
      const clear = (sign > 0 ? widths.right : widths.left) + shape.width / 2 + 0.6;
      // One already off the road never walks back toward it: farther out, or not at all if the player is beyond.
      const beyond = Math.abs(ahead.t) > Math.abs(actor.home);
      const away = Math.abs(actor.home) > clear ? Math.abs(actor.home) + (beyond ? 0 : 1.5) : clear;
      actor.t = toward(actor.t, sign * away, SIDEWAYS * dt);
    }
    state.speed = gap < HALT && !passed && !sidesClear(actor, ahead) ? 0 : actor.cruise;
    actor.u += actor.dir * state.speed * dt;
    return;
  }

  if (after === 'reverseClear') {
    if (actor.sent || actor.waited >= 1) state.phase = 'after';
    if (state.phase !== 'after') return;
    const next = actor.u - actor.dir * REVERSE * dt;
    state.speed = !passed && gapTo(actor, ahead, next) < HALT ? 0 : -REVERSE;
    if (state.speed !== 0) actor.u = next;
    actor.gone = actor.u > path.length + shape.front;
    return;
  }

  let want = actor.cruise;
  let target = actor.t;
  if (after === 'halt') {
    want = 0;
  } else if (after === 'flashOnce' && !passed) {
    if (!actor.flashed && actor.waited >= FLASH_AFTER) {
      actor.flashed = true;
      events.push({ type: 'flash', actor: state.id });
    }
    if (reacted) target = ownLeftT(actor, context);
    if (actor.flashed) want = CREEP;
    else if (actor.spec.parkedAt || (reacted && gap < WAIT_GAP)) want = 0;
  } else if (actor.behind) {
    // Overtaking: round the player's right, then back to its own line.
    widthsOnPath(context.path, actor.u, widths);
    const beside = ahead.t + ahead.halfWidth + shape.width / 2 + CLEAR + 0.2;
    const verge = defaults.verge ?? VERGE;
    // It goes round once. A player who is off the road, as in a yard, is not in its way.
    const offRoad = ahead.t + ahead.halfWidth < -(widths.left + widths.shoulderLeft);
    actor.overtook ||= passed;
    target = actor.overtook || offRoad ? (actor.spec.t ?? -0.75) : Math.min(beside, widths.right + widths.shoulderRight + verge - shape.width / 2);
  } else if (reacted && !passed) {
    if (after === 'stopAndWait' && !actor.sent) {
      want = 0;
      target = ownLeftT(actor, context);
    } else if (after === 'passPlayer' || after === 'moveLeftAndPass') {
      target = ownLeftT(actor, context);
      if (after === 'passPlayer' && gap < 10) want = CREEP;
    }
  }
  if (merge !== undefined) target = actor.dir * merge;
  // It brakes for the player once contact is close and there is no room beside them.
  const stopIn = state.speed ** 2 / (2 * defaults.otherBrake);
  // One that has gone past and is still in front does not stop for the player behind.
  const leads = actor.overtook && actor.u > ahead.u;
  // Once sent past the player, as after the instructor's stop, it makes way like anyone.
  const pushing = actor.spec.pushes && after !== 'passPlayer';
  if (!pushing && !passed && !leads && gap < stopIn + (actor.spec.holdGap ?? HALT) && !sidesClear(actor, ahead)) want = 0;
  state.speed = toward(state.speed, want, defaults.otherBrake * dt);
  if (state.speed > 0 || want === 0) actor.t = toward(actor.t, target, SIDEWAYS * dt);
  actor.u += actor.dir * state.speed * dt;
  if (actor.sent) state.phase = 'after';
  actor.gone = actor.u < -shape.rear - 5 || actor.u > path.length + shape.front + SIGHT_MAX;
}
