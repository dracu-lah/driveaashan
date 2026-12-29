/** `highBeamAtOthers`: high beam with an oncoming vehicle in view, or close behind another. */
import { held } from '../base.ts';
import type { RuleStep } from '../family.ts';

/** "Close behind", metres, and how long is in good time. Both ours: the law gives no number. */
const CLOSE = 30;
const GRACE = 2;

export const lightRules: RuleStep = (rule, state, context, _span, verdict) => {
  if (rule.type !== 'highBeamAtOthers') return;
  const on = context.town?.world.light === 'night' && context.player.beam === 'high' &&
    [...context.actors.values()].some((other) =>
      other.visible && other.present && other.ahead > 0 && other.type !== 'walker' && other.type !== 'animal' && other.type !== 'train' &&
      (other.heading === 'oncoming' || (other.heading === 'same' && other.ahead <= CLOSE && Math.abs(other.right) < 3)));
  verdict.broken = held(state, on, rule.hold ?? GRACE, context);
};
