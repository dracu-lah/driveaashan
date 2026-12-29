/** Rules of an auto-rickshaw: rearCut, wheelLift, and a line to be ridden. */
import type { RuleStep } from './family.ts';
import { twoWheelerRules } from './twoWheeler.ts';

/** A rear tyre this far past the firm edge, m. Our own figure. */
const CUT = 0.05;

export const threeWheelerRules: RuleStep = (rule, state, context, span, verdict) => {
  switch (rule.type) {
    // The front wheel is still on the road: the bend was cut, the road was not left.
    case 'rearCut':
      verdict.broken = context.rearPastEdge > (rule.distance ?? CUT) && context.frontPastEdge <= 0;
      break;
    case 'wheelLift':
      verdict.broken = context.events.some((e) => e.type === 'wheelLift');
      break;
    case 'outsidePath':
      twoWheelerRules(rule, state, context, span, verdict);
      break;
  }
};
