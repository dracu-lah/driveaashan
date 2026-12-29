/** The rules that a level file only names and gives limits to. A type no case here knows goes to the stop, family and town rules. */
import { WHEELS_TURNED } from '../parked.ts';
import { wheelsMeet } from '../road/potholes.ts';
import { crossed, EPSILON, held, type RuleContext, type Span, type Verdict } from './base.ts';
import { FAMILY_RULES } from './family.ts';
import { stepStopRule } from './stops.ts';
import { inMayOvertake, OVER, passing } from './town/overtake.ts';
import { stepTownRule } from './town/index.ts';
import type { LookTarget, ParamRule, RuleState, Vehicle } from '../types.ts';
import { SIDE, isMirror, inZone, noneSince, sideMissed } from './looking.ts';
import { MOVED, TWO_CARS, WALKING, onFoot, inPath, secondsAway, near, inView, passingStopped, onCrossing, notInBay, laneTaken } from './others.ts';

/** A press longer than this, or this many in the window, is overuse. */
const LONG_PRESS = 1.5;
const PRESSES = 3;
const PRESS_WINDOW = 6;
export const SHORT_PRESS = 0.8;

/** Fastest a wheel should drop into a hole, km/h. Two or three wheels upset sooner. */
export const POTHOLE_KMH: Partial<Record<Vehicle['family'], number>> = { twoWheeler: 12, threeWheeler: 15 };
/** Metres short of a hole from which a move right counts as going round it. */
const ROUND_FROM = 16;
/** A two-wheeler has to choose its line sooner. */
const ROUND_FROM_TWO = 22;
const SHIFT = 0.3;
/** A two-wheeler has room to go round inside its own lane. */
const SHIFT_TWO = 0.6;

export function overused(context: RuleContext): boolean {
  const { pressedAt, releasedAt, recent } = context.horn;
  const long = releasedAt < pressedAt && context.time - pressedAt > LONG_PRESS;
  return long || (context.hornStarted && recent.filter((at) => context.time - at <= PRESS_WINDOW).length >= PRESSES);
}

export function stepParam(rule: ParamRule, state: RuleState, context: RuleContext, span: Span | undefined, verdict: Verdict): void {
  const kmh = (fallback: number): number => (rule.kmh ?? fallback) / 3.6 + EPSILON;
  const movedOff = (): boolean => crossed(context.prevMoved, context.moved, MOVED);
  const lookFrom = (): number => context.movedFrom - (rule.within ?? 6);
  // With `turn: right` the looks are for pulling out over the centre, not for moving off.
  const pullingOut = 'turn' in rule && rule.turn === 'right';
  const since = (): number => (pullingOut ? context.time - (rule.within ?? 6) : lookFrom());
  const setOff = (): boolean => {
    if (!pullingOut) return movedOff();
    const out = context.rightOfCentre > OVER;
    const now = out && !state.mark;
    state.mark = out ? 1 : 0;
    return now;
  };
  const listed = (target: LookTarget): boolean => !rule.looks || rule.looks.includes(target);
  const front = context.u + context.front;
  const prevFront = context.prevU + context.front;
  const axle = context.u + context.wheelbase;
  switch (rule.type) {
    case 'rightHalf': {
      const wide = context.roadLeft + context.roadRight >= TWO_CARS;
      const on = wide && !context.inYard && context.rightOfCentre > (rule.distance ?? 0.3) && !passingStopped(context) && !passing(context);
      verdict.broken = held(state, on, rule.hold ?? 1.5, context);
      if (verdict.broken && secondsAway(context, true) > (rule.within ?? 8)) {
        verdict.result = 'note';
        verdict.text = rule.elseText ?? rule.text;
      }
      break;
    }
    case 'noLook':
      verdict.broken = setOff() && noneSince((t) => t !== 'rear' && t !== 'roadMirror' && listed(t), since(), context);
      break;
    case 'noShoulderLook':
      verdict.broken = setOff() && noneSince((t) => (rule.looks ? rule.looks.includes(t) : t === 'rightShoulder'), since(), context);
      break;
    case 'signalBeforeLook':
      verdict.broken = context.signalled && noneSince(isMirror, rule.within ? context.time - rule.within : 0, context);
      break;
    case 'movedIntoRoadUser':
      verdict.broken = movedOff() && secondsAway(context, false) < (rule.within ?? 3);
      break;
    case 'missedStopBox': {
      if (!span) break;
      const margin = rule.distance ?? 2;
      // Stopping up to 10 m short counts as the try at the box.
      const short = context.stopped && front >= span.from - 10 && front < span.from - margin;
      // Stopped in it once, driving on out of it is no miss.
      if (context.stopped && front >= span.from - margin && front <= span.to + margin) state.mark = 1;
      verdict.broken = short || (!state.mark && crossed(prevFront, front, span.to + margin));
      break;
    }
    case 'stalled':
      verdict.broken = context.events.some((e) => e.type === 'stall');
      break;
    case 'harshBraking':
      verdict.broken = held(state, context.slowing > 5 && !inView(context), rule.hold ?? 0.3, context);
      break;
    case 'joinedInFront':
      verdict.broken = context.joined && secondsAway(context, false) < (rule.within ?? 5);
      break;
    case 'joinedWithoutLook':
      verdict.broken =
        context.joined &&
        noneSince(
          (t) => (rule.looks ? rule.looks.includes(t) : SIDE[t] === 'right'),
          context.time - (rule.within ?? 6),
          context,
        );
      break;
    case 'tooClose': {
      let close = false;
      for (const [id, actor] of context.actors) {
        if ((rule.actor && id !== rule.actor) || !actor.present || actor.heading !== 'same' || !inPath(actor, context)) continue;
        const gap = actor.u - actor.rear - front;
        close ||= gap >= 0 && context.speed > kmh(10) && gap / context.speed < (rule.within ?? 1.5);
      }
      verdict.broken = held(state, close, rule.hold ?? 2, context);
      break;
    }
    case 'humpSpeed':
      verdict.broken =
        context.speed > kmh(20) &&
        context.humps.some(
          (h) => crossed(context.prevU + context.wheelbase, axle, h.from) && (!span || (h.from >= span.from && h.from <= span.to)),
        );
      break;
    case 'brakingOnHump':
      verdict.broken =
        context.brake > (rule.brakeOver ?? 0.3) && context.speed > kmh(8) && context.humps.some((h) => axle >= h.from && axle <= h.to);
      break;
    case 'wentRoundHump': {
      const margin = rule.distance ?? 5;
      verdict.broken = context.pastEdge > 0 && context.humps.some((h) => axle >= h.from - margin && axle <= h.to + margin);
      break;
    }
    case 'potholeSpeed':
      verdict.broken =
        context.speed > kmh(POTHOLE_KMH[context.vehicle.family] ?? 20) &&
        !!context.potholes?.some(
          (h) => crossed(context.prevU + context.wheelbase, axle, h.from) && wheelsMeet(h, context.t, context.tyres),
        );
      break;
    case 'swervedRoundPothole': {
      const margin = rule.distance ?? (context.vehicle.family === 'twoWheeler' ? ROUND_FROM_TWO : ROUND_FROM);
      if (!context.potholes?.some((h) => front >= h.from - margin && context.u - context.rear <= h.to)) {
        state.since = -1;
        break;
      }
      // `mark` is where the player rode as the hole came near.
      if (state.since < 0) {
        state.since = context.time;
        state.mark = context.t;
      }
      verdict.broken = context.t - state.mark > (context.vehicle.family === 'twoWheeler' ? SHIFT_TWO : SHIFT) && laneTaken(context);
      break;
    }
    case 'zoneSpeed':
      verdict.broken = held(state, inZone(rule.zone, context) && context.speed > kmh(rule.kmh ?? 25), rule.hold ?? 0, context);
      break;
    case 'busSpeed': {
      if (context.speed <= kmh(15)) break;
      const reach = rule.distance ?? 5;
      for (const [id, actor] of context.actors) {
        if (rule.actor ? id !== rule.actor : actor.type !== 'bus') continue;
        const same = actor.heading === 'same';
        const low = actor.u - (same ? actor.rear : actor.front + reach);
        const high = actor.u + (same ? actor.front + reach : actor.rear);
        verdict.broken ||= actor.present && front >= low && context.u - context.rear <= high;
      }
      break;
    }
    case 'droveIntoNarrow': {
      if (!span || context.speed <= kmh(5) || !crossed(context.prevU, context.u, span.to)) break;
      for (const actor of context.actors.values()) {
        verdict.broken ||=
          actor.heading === 'oncoming' &&
          !onFoot(actor) &&
          actor.visible &&
          actor.u > span.to &&
          context.time - actor.seenAt >= (rule.within ?? 1.5);
      }
      break;
    }
    case 'reversedWithoutLook':
      verdict.broken = crossed(context.prevBacked, context.backed, MOVED) && sideMissed(rule.looks ?? ['rear'], lookFrom(), context);
      if (verdict.broken && verdict.result === 'rewind' && !near(context, rule.distance ?? 8)) {
        verdict.result = 'note';
        verdict.text = rule.elseText ?? rule.text;
      }
      break;
    case 'reversedTooFar':
      verdict.broken = !!span && context.backSpeed > WALKING && context.u - context.rear < span.to;
      break;
    case 'reverseSpeed':
      verdict.broken = held(state, context.backSpeed > kmh(6), rule.hold ?? 0.5, context);
      break;
    case 'reversedToward': {
      if (context.backSpeed <= WALKING) break;
      for (const actor of context.actors.values()) {
        if (!actor.present || !(onFoot(actor) || actor.type === 'scooter' || actor.type === 'cycle')) continue;
        const behind = -context.rear - actor.ahead;
        verdict.broken ||=
          behind > 0 && behind <= (rule.distance ?? 3) && Math.abs(actor.right) < context.halfWidth + actor.halfWidth + 0.5;
      }
      break;
    }
    case 'blockedPlace': {
      if (!span || !context.stopped) break;
      const overlap = Math.min(front, span.to) - Math.max(context.u - context.rear, span.from);
      if (overlap <= (rule.distance ?? 3)) break;
      for (const [id, actor] of context.actors) {
        // One who has got in (served) is out of sight but still the passenger being set down.
        verdict.broken ||= rule.actor ? id === rule.actor && (actor.visible || !!actor.served) : actor.visible && actor.heading === 'oncoming';
      }
      break;
    }
    case 'hornToPush':
      verdict.broken = inView(context) && overused(context);
      break;
    case 'notInBay':
      verdict.broken = context.parked && !!span?.bay && notInBay(span.bay, context);
      // In it, but the wrong way round.
      if (verdict.broken && rule.elseText && !notInBay({ ...span!.bay!, oneWay: false }, context)) verdict.text = rule.elseText;
      break;
    case 'rolledBack':
      verdict.broken = context.rolled > (rule.distance ?? 0.1);
      break;
    case 'wheelsWrong':
      verdict.broken = context.parked && context.player.steer * (rule.turn === 'left' ? -1 : 1) < WHEELS_TURNED;
      break;
    case 'lowGate':
      verdict.broken = !!span && crossed(prevFront, front, span.from);
      break;
    case 'walkerNotGivenWay':
      verdict.broken = !!span && crossed(prevFront, front, span.from) && onCrossing(context, span);
      break;
    case 'passedIntoOncoming': {
      if (!inMayOvertake(context)) {
        verdict.broken = context.rightOfCentre > 0 && secondsAway(context, true) < (rule.within ?? 6);
        break;
      }
      // Where passing is allowed, it is judged as the learner pulls out, on what could be seen then.
      // A safe pass can begin with a car under 6 seconds off, so the usual time is shorter here.
      const out = context.rightOfCentre > OVER;
      verdict.broken = out && !state.mark && secondsAway(context, true, true) < (rule.within ?? 5);
      state.mark = out ? 1 : 0;
      break;
    }
    case 'hornAtWalker':
      if (!context.hornStarted) break;
      for (const actor of context.actors.values()) {
        verdict.broken ||= actor.visible && onFoot(actor) && actor.heading === 'crossing' && actor.speed > 0;
      }
      break;
    default:
      stepStopRule(rule, state, context, span, verdict);
      FAMILY_RULES[context.vehicle.family](rule, state, context, span, verdict);
      stepTownRule(rule, state, context, span, verdict);
  }
}
