/** Rules of a bus, van or lorry: rearCut, roughRide, lowAir, brakesFaded, noHoldSpeed. */
import { held } from './base.ts';
import { FADE_FROM } from '../vehicle/heavy.ts';
import { holdTopGear } from '../vehicle/shift.ts';
import { sidewaysOf } from '../vehicle/lean.ts';
import type { RuleStep } from './family.ts';

/** What throws a standing passenger, m/s^2. */
const ROUGH_SIDEWAYS = 2;
const ROUGH_BRAKING = 3;
/** Seconds for getting the low gear in once "hold" is pressed. */
const CHANGE_SECONDS = 1.5;

export const heavyRules: RuleStep = (rule, state, context, _span, verdict) => {
  if (rule.type === 'rearCut') {
    // The rear tyre over the edge while the front one is still on the road.
    const cut = context.rearPastEdge > (rule.distance ?? 0) && context.frontPastEdge <= 0 && !context.stopped;
    verdict.broken = held(state, cut, rule.hold ?? 0, context);
  } else if (rule.type === 'roughRide') {
    const sideways = Math.abs(sidewaysOf(context.vehicle, context.speed, context.player.steer));
    verdict.broken = held(state, sideways > ROUGH_SIDEWAYS || context.slowing > ROUGH_BRAKING, rule.hold ?? 0.3, context);
  } else if (rule.type === 'lowAir') {
    verdict.broken = context.events.some((e) => e.type === 'airLow' || e.type === 'airLock');
  } else if (rule.type === 'brakesFaded') {
    verdict.broken = context.player.heat > FADE_FROM;
  } else if (rule.type === 'noHoldSpeed') {
    const { player, vehicle } = context;
    const fast = context.speed > (rule.kmh ?? 0) / 3.6;
    // Hold pressed in neutral or a high gear holds nothing. A change being made is given time.
    const high = !player.shift.kind && (player.gear === 0 || player.gear > holdTopGear(vehicle));
    verdict.broken = held(state, fast && (!player.holdSpeed || high), player.holdSpeed ? CHANGE_SECONDS : (rule.hold ?? 0), context);
    if (player.holdSpeed && rule.elseText) verdict.text = rule.elseText;
  }
};
