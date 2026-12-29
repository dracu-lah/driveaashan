/** The rules of the town chapter, one file for each subject. */
import type { RuleStep } from '../family.ts';
import { giveWayRules } from './giveWay.ts';
import { laneRules } from './lanes.ts';
import { lightRules } from './light.ts';
import { lineRules } from './lines.ts';
import { overtakeRules } from './overtake.ts';
import { wrongArmRules } from './wrongArm.ts';

const STEPS: RuleStep[] = [giveWayRules, lineRules, laneRules, overtakeRules, lightRules, wrongArmRules];

export const stepTownRule: RuleStep = (rule, state, context, span, verdict) => {
  for (const step of STEPS) step(rule, state, context, span, verdict);
};
