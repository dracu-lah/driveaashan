/** `outOfLane` and `turnSignal`. Both are limited by the rule's `piece`, `from` and `to`. */
import { crossed, held } from '../base.ts';
import type { RuleStep } from '../family.ts';

export const laneRules: RuleStep = (rule, state, context, span, verdict) => {
  switch (rule.type) {
    case 'outOfLane': {
      if (!rule.band) break;
      const [left, right] = rule.band;
      verdict.broken = held(state, context.t < left || context.t > right, rule.hold ?? 0, context);
      break;
    }
    case 'turnSignal':
      // `from` is the edge of the box: by default the start of the turn piece.
      verdict.broken =
        !!span &&
        !!rule.turn &&
        crossed(context.prevU + context.front, context.u + context.front, span.from) &&
        context.player.indicator !== rule.turn;
      break;
  }
};
