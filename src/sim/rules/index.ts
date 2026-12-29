/**
 * The mistake rules of chapter 1. Each is a step
 * over one `RuleState`, fed by numbers the world has worked out. Limits fire
 * just over, never just under.
 */
import { EPSILON, held, type RuleContext, type Span, type Verdict } from './base.ts';
import { passing } from './town/overtake.ts';
import type { Mistake, Rule, RuleState, RuleType } from '../types.ts';
import { inZone } from './looking.ts';
import { inView } from './others.ts';
import { overused, stepParam } from './param.ts';

export { inZone, isMirror, sideMissed } from './looking.ts';
export { POTHOLE_KMH, SHORT_PRESS, overused } from './param.ts';
export { MOVED } from './others.ts';
export { crossed, held } from './base.ts';
export type { Range, RuleActor, RuleContext, Span, Verdict } from './base.ts';

/**
 * Rules with no source. Until the level file
 * marks one `approvedBy: "instructor"` it only notes: no rewind, no lost star.
 */
export const NEEDS_APPROVAL: ReadonlySet<RuleType> = new Set<RuleType>([
  'noShoulderLook',
  'humpSpeed',
  'potholeSpeed',
  'busSpeed',
  'tooClose',
  'droveIntoNarrow',
  'blockedPlace',
  'wentFirst',
  'satInBlindSpot',
  'stopTooFar',
]);

export function createRuleState(): RuleState {
  return { timer: 0, since: -1, mark: 0, fired: false };
}

/** Rules whose `from` and `to` are the thing judged, not where the rule is active. */
const OWN_SPAN: ReadonlySet<RuleType> = new Set<RuleType>([
  'missedStopBox',
  'droveIntoNarrow',
  'reversedTooFar',
  'blockedPlace',
  'walkerNotGivenWay',
  'humpSpeed',
  'notInBay',
  'stopTooFar',
  'lowGate',
  'turnSignal',
  'stoppedOnCrossing',
]);

/** Reused each step. */
const verdict: Verdict = { broken: false, result: 'note', text: '' };

/** A mistake the first time the rule is broken in this attempt, else null. */
export function stepRule(rule: Rule, state: RuleState, context: RuleContext, span?: Span): Mistake | null {
  if (state.fired) return null;
  if (span && !OWN_SPAN.has(rule.type) && (context.u < span.from || context.u > span.to)) {
    state.timer = 0;
    state.since = -1;
    return null;
  }
  let broken = false;
  let text = rule.text;
  let result: Mistake['result'] = rule.then;
  let free: boolean | undefined;
  switch (rule.type) {
    case 'tooFast': {
      const active = context.toBend <= rule.from.toBend && !context.exitVisible;
      // "0.5 s or more", so the step that completes it counts.
      broken = held(state, active && context.speed > rule.factor * context.vSafe, rule.hold - context.dt, context);
      if (rule.ifHorn && context.horn.pressedAt >= 0) text = rule.ifHorn;
      break;
    }
    case 'speedUpAfterHorn': {
      if (context.hornStarted) {
        state.since = context.time;
        state.mark = context.speed;
      }
      const watching = state.since >= 0 && context.time - state.since <= rule.within && !context.exitVisible;
      broken = watching && context.speed - state.mark > rule.gainKmh / 3.6 + EPSILON;
      break;
    }
    case 'overCentre':
      broken = held(state, inZone(rule.zone, context) && context.rightOfCentre > rule.by && !passing(context), rule.hold, context);
      break;
    case 'offRoad':
      broken = context.pastEdge > rule.by;
      // Off the far side, the car has crossed the whole road: say that instead.
      if (rule.farText && context.rightOfCentre > context.roadRight) text = rule.farText;
      if (rule.backText && context.backSpeed > 0) text = rule.backText;
      break;
    case 'swerve': {
      const actor = context.actors.get(rule.ofSeeing);
      broken =
        !!actor &&
        actor.seenAt >= 0 &&
        context.time - actor.seenAt <= rule.within &&
        Math.abs(context.steerInput) > rule.steer &&
        context.brake < rule.brakeUnder;
      break;
    }
    case 'contact':
      broken = context.contact;
      if (context.contactRear && rule.rearText) text = rule.rearText;
      else if (context.contactSide && rule.sideText) text = rule.sideText;
      break;
    case 'wentFirst': {
      const actor = context.actors.get(rule.before);
      if (!actor) break;
      // `since` marks both stopped, `mark` the player's place and `timer` the other's.
      if (state.since < 0) {
        if (context.stopped && actor.visible && actor.speed === 0) {
          state.since = context.time;
          state.mark = context.u;
          state.timer = actor.u;
        }
        break;
      }
      broken = Math.abs(actor.u - state.timer) < 0.5 && context.u - state.mark > rule.moved;
      break;
    }
    case 'hornOveruse':
      broken = overused(context);
      break;
    case 'stoppedWithoutNeed': {
      broken = held(state, context.stopped && !inView(context) && inZone(rule.zone, context), rule.seconds, context);
      break;
    }
    case 'noShortHorn':
      // Judged once, as the bend line is reached.
      if (context.toBend <= 0) {
        broken = !context.shortHorn;
        state.fired = true;
      }
      break;
    default:
      verdict.broken = false;
      verdict.result = rule.then;
      verdict.text = rule.text;
      verdict.free = undefined;
      stepParam(rule, state, context, span, verdict);
      ({ broken, result, text, free } = verdict);
  }
  if (!broken) return null;
  state.fired = true;
  if (result === 'rewind' && NEEDS_APPROVAL.has(rule.type) && !rule.approvedBy) result = 'note';
  const mistake: Mistake = { rule: rule.type, result, text, beganAt: state.since >= 0 ? state.since : context.time };
  if (free) mistake.free = true;
  return mistake;
}

/** Going round a hump leaves the road too, and says why. */
const CAUSE_ORDER: RuleType[] = ['tooFast', 'contact', 'wentRoundHump', 'offRoad'];

/** Lower is shown first when several rewinds come together. */
export function causeRank(rule: RuleType): number {
  const rank = CAUSE_ORDER.indexOf(rule);
  return rank < 0 ? CAUSE_ORDER.length : rank;
}
