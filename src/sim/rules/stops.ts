/** Rules of stops and doors, for every family: doorOpenMoving, stopTooFar. */
import { held } from './base.ts';
import type { RuleStep } from './family.ts';

/** Above this with the door open, km/h. */
const MOVING = 1;
/** Farthest the left side may stand from the edge of the road, m. Our own figure. */
const CLOSE = 0.5;

export const stepStopRule: RuleStep = (rule, state, context, span, verdict) => {
  if (rule.type === 'doorOpenMoving') {
    const moving = context.speed > (rule.kmh ?? MOVING) / 3.6 + 1e-9;
    verdict.broken = held(state, context.player.door === 'open' && moving, rule.hold ?? 0, context);
  } else if (rule.type === 'stopTooFar') {
    // At a stop given as a stretch, else wherever the door is opened.
    const there = span
      ? context.u + context.front >= span.from && context.u - context.rear <= span.to
      : context.player.door === 'open';
    // The front axle may stand farther out than the rear one.
    const out = Math.max(0, context.wheelbase * Math.sin(context.heading - context.roadHeading));
    const gap = context.t + out - context.halfWidth + context.roadLeft;
    verdict.broken = context.stopped && there && gap > (rule.distance ?? CLOSE) + 1e-9;
  }
};
