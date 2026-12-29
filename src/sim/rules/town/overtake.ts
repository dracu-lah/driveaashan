/**
 * `overtookWrong`, `passSignal` and `spedUpWhilePassed`, and where being right of centre
 * is a pass rather than a mistake. All distances and speeds are our own choice.
 */
import { pathU } from '../../path.ts';
import { held, type RuleActor, type RuleContext } from '../base.ts';
import type { RuleStep } from '../family.ts';

/** A tyre this far right of centre has crossed it: a wide vehicle in its lane reaches just over. */
export const OVER = 0.3;
/** The one being passed is at most this far ahead of the front. */
const AHEAD = 30;
/** Metres beyond the one passed in which to move back. */
const BACK = 30;
/** At or under this, a vehicle is slow whatever the learner's speed, m/s. */
const SLOW = 15 / 3.6;
const WALKING = 0.1;

/** One going the learner's way, no faster than them or slow: the kind a pass is of. */
function slower(context: RuleContext, actor: RuleActor): boolean {
  if (!actor.present || actor.seenAt < 0 || actor.heading !== 'same' || actor.type === 'walker' || actor.type === 'animal') return false;
  return actor.speed > WALKING && actor.speed <= Math.max(SLOW, context.speed);
}

/** A moving, slower vehicle ahead or not yet `back` metres behind. */
function slowerNear(context: RuleContext, back: number): boolean {
  for (const actor of context.actors.values()) {
    if (!slower(context, actor)) continue;
    const gap = actor.u - actor.rear - (context.u + context.front);
    if (gap <= AHEAD && actor.u + actor.front >= context.u - context.rear - back) return true;
  }
  return false;
}

/**
 * The learner's front went past a slower one's front on this step. A fast pass is
 * over before a rule that must hold has held, so it is judged as the one event.
 */
function wentPast(context: RuleContext): boolean {
  for (const actor of context.actors.values()) {
    if (!slower(context, actor)) continue;
    const lead = actor.u + actor.front - (context.u + context.front);
    if (lead < 0 && lead + context.u - context.prevU - actor.speed * context.dt >= 0) return true;
  }
  return false;
}

/** Inside the pass's `mayOvertake` stretch. */
export function inMayOvertake(context: RuleContext): boolean {
  const stretch = context.town.pass?.mayOvertake;
  if (!stretch) return false;
  const { path } = context.town;
  if (!path.pieces.some((p) => p.road.id === stretch.piece)) return false;
  return context.u >= pathU(path, stretch.piece, stretch.from) && context.u <= pathU(path, stretch.piece, stretch.to);
}

/** Right of centre here is part of a pass, not a failure to keep left. */
export function passing(context: RuleContext): boolean {
  return inMayOvertake(context) && slowerNear(context, BACK);
}

/** The speed of a vehicle out to the learner's right, beside or coming up close behind. */
function beingPassed(context: RuleContext): number | undefined {
  for (const actor of context.actors.values()) {
    if (!actor.present || actor.heading !== 'same' || actor.type === 'walker' || actor.type === 'animal') continue;
    if (actor.t - actor.halfWidth <= context.t + context.halfWidth) continue;
    if (actor.u - actor.rear <= context.u + context.front && actor.u + actor.front >= context.u - context.rear - 10) return actor.speed;
  }
  return undefined;
}

export const overtakeRules: RuleStep = (rule, state, context, _span, verdict) => {
  switch (rule.type) {
    case 'overtookWrong': {
      // The rule's `piece`, `from` and `to` mark the solid line, bend, junction or crossing.
      const out = context.rightOfCentre > (rule.distance ?? OVER) && slowerNear(context, 0);
      // With `atAll`, going past is wrong wherever on the road it is done.
      const past = (!!rule.atAll || context.rightOfCentre > (rule.distance ?? OVER)) && wentPast(context);
      verdict.broken = held(state, out, rule.hold ?? 0.3, context) || past;
      break;
    }
    case 'passSignal': {
      // `turn: right` is for moving out, `left` for coming back. `mark`: out over the centre.
      const out = context.rightOfCentre > (rule.distance ?? OVER);
      if (rule.turn === 'right') {
        verdict.broken = out && !state.mark && context.player.indicator !== 'right' && slowerNear(context, 0);
        state.mark = out ? 1 : 0;
      } else if (out) {
        if (slowerNear(context, 0)) state.mark = 1;
      } else {
        verdict.broken = state.mark === 1 && context.player.indicator !== 'left';
        state.mark = 0;
      }
      break;
    }
    case 'spedUpWhilePassed': {
      const theirs = beingPassed(context);
      if (theirs === undefined) {
        state.since = -1;
        break;
      }
      if (state.since < 0) {
        // Only one that comes past faster is overtaking.
        if (theirs <= context.speed) break;
        state.since = context.time;
        state.mark = context.speed;
      }
      verdict.broken = context.speed - state.mark > (rule.kmh ?? 3) / 3.6;
      break;
    }
  }
};
