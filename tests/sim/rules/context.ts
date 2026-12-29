/** A made-up rule context and road user, for testing one rule at its limit. */
import { createRuleState, stepRule, type RuleActor, type RuleContext, type Span } from '../../../src/sim/rules/index.ts';
import type { Mistake, ParamRule, Rule } from '../../../src/sim/types.ts';
import { CARS } from '../../../src/sim/vehicle/index.ts';
import { makePlayer } from '../vehicle/drive.ts';

export const DT = 1 / 60;

export const actor = (part: Partial<RuleActor> = {}): RuleActor => ({
  seenAt: -1, visible: false, speed: 0, u: 100, type: 'car', heading: 'oncoming', t: -0.75, pace: 0, front: 3,
  rear: 0.6, halfWidth: 0.75, ahead: 50, right: 0, present: true, ...part,
});

export const actors = (...list: Partial<RuleActor>[]): Map<string, RuleActor> =>
  new Map(list.map((part, i) => [i ? `other${i}` : 'other', actor(part)]));

export function context(part: Partial<RuleContext> = {}): RuleContext {
  return {
    time: 10, dt: DT, speed: 0, vSafe: 3, exitVisible: false, u: 50, prevU: 50, toBend: 0, inBend: true,
    inYard: false, steerInput: 0, brake: 0, stopped: false, rightOfCentre: -1, pastEdge: -1, contact: false, rearPastEdge: -1, frontPastEdge: -1, roadHeading: 0,
    contactRear: false, contactSide: false, horn: { pressedAt: -1, releasedAt: -1, recent: [] }, hornStarted: false, shortHorn: true,
    actors: new Map(), looks: { last: {} }, vehicleLooks: CARS.small.looks, front: 3, rear: 0.5, halfWidth: 0.75,
    wheelbase: 2.4, t: -1, roadLeft: 2.75, roadRight: 2.75, moved: 0, prevMoved: 0, backed: 0, prevBacked: 0,
    movedFrom: 10, backSpeed: 0, signalled: false, parked: false, rolled: 0, joined: false, slowing: 0, humps: [], x: 0, z: 0,
    heading: 0, tyres: [[-0.7, 0], [0.7, 0], [-0.7, 2.4], [0.7, 2.4]], player: makePlayer(), vehicle: CARS.small, events: [], town: {} as RuleContext['town'],
    ...part,
  };
}

export const rule = (type: ParamRule['type'], part: Partial<ParamRule> = {}): Rule => ({
  type, then: 'rewind', text: 'x', ...part,
});

/** Runs a rule for `seconds` over one unchanging context; the mistake, or null. */
export function fires(of: Rule, part: Partial<RuleContext> = {}, seconds = DT, span?: Span): Mistake | null {
  const state = createRuleState();
  const now = context(part);
  for (let i = 1; i <= Math.round(seconds / DT); i++) {
    const mistake = stepRule(of, state, { ...now, time: now.time + (i - 1) * DT }, span);
    if (mistake) return mistake;
  }
  return null;
}

export const kmh = (value: number): number => value / 3.6;
/** The step on which the car has moved over half a metre. */
export const movingOff = { prevMoved: 0.49, moved: 0.51 };
export const reversingOff = { prevBacked: 0.49, backed: 0.51, backSpeed: 0.5 };
