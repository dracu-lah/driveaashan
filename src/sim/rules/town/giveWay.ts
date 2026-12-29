/** `madeThemBrake`: the one give-way rule. */
import type { RuleStep } from '../family.ts';

/** Of its full braking. Our choice; giving way itself is the law. */
const HARD = 0.5;

export const giveWayRules: RuleStep = (rule, _state, context, _span, verdict) => {
  if (rule.type !== 'madeThemBrake') return;
  const town = context.town;
  verdict.broken = !!town?.actors.some(
    (actor) =>
      actor.spec.order === 'first' && (!rule.actor || actor.spec.id === rule.actor) && actor.braking > HARD * town.world.level.defaults.otherBrake,
  );
};
