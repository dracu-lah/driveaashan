/** Rules that depend on the kind of vehicle, one file for each family. */
import type { RuleContext, Span, Verdict } from './base.ts';
import type { Family, ParamRule, RuleState } from '../types.ts';
import { heavyRules } from './heavy.ts';
import { threeWheelerRules } from './threeWheeler.ts';
import { twoWheelerRules } from './twoWheeler.ts';

/** Sets `verdict` for a rule type the family knows; leaves it alone for any other. */
export type RuleStep = (
  rule: ParamRule,
  state: RuleState,
  context: RuleContext,
  span: Span | undefined,
  verdict: Verdict,
) => void;

export const FAMILY_RULES: Record<Family, RuleStep> = {
  // Every rule of cars is shared with other families.
  car: () => {},
  twoWheeler: twoWheelerRules,
  threeWheeler: threeWheelerRules,
  heavy: heavyRules,
};
