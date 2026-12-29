/** Rules of a scooter or motorcycle: gripLost, footDown, outsidePath, satInBlindSpot. */
import { held, type RuleContext } from './base.ts';
import type { ParamRule } from '../types.ts';
import type { RuleStep } from './family.ts';

/** Half the width of the course lane, m. Our own figure, not a test ground's. */
const LANE = 1;
/** Beside a bus or lorry within this, m, a rider may not be seen by its driver. G */
const BESIDE = 2;
/** The same behind its back end and ahead of its front, m. G */
const BEHIND = 3;
const AHEAD = 1.5;
const SAT = 3;

const happened = (context: RuleContext, type: 'gripLost' | 'footDown'): boolean => context.events.some((e) => e.type === type);

function besideLarge(rule: ParamRule, context: RuleContext): boolean {
  for (const [id, actor] of context.actors) {
    if (rule.actor ? id !== rule.actor : actor.type !== 'bus' && actor.type !== 'lorry') continue;
    if (!actor.present || actor.heading !== 'same') continue;
    const side = Math.abs(actor.t - context.t) - actor.halfWidth - context.halfWidth;
    const front = context.u + context.front;
    const back = context.u - context.rear;
    if (side <= (rule.distance ?? BESIDE) && front >= actor.u - actor.rear - BEHIND && back <= actor.u + actor.front + AHEAD) return true;
  }
  return false;
}

export const twoWheelerRules: RuleStep = (rule, state, context, _span, verdict) => {
  const course = context.course;
  switch (rule.type) {
    case 'gripLost':
      verdict.broken = happened(context, 'gripLost');
      break;
    case 'footDown':
      // With a course, only on it: a rider stands before and after it.
      verdict.broken =
        happened(context, 'footDown') &&
        (!course || (!course.done && course.along > 0.5 && course.off <= (rule.distance ?? LANE)));
      break;
    case 'outsidePath':
      verdict.broken = !!course && !course.done && course.off > (rule.distance ?? LANE);
      break;
    case 'satInBlindSpot':
      verdict.broken = held(state, besideLarge(rule, context), rule.hold ?? SAT, context);
      break;
  }
};
