/** rearCut and roughRide, fed by hand. */
import { describe, expect, it } from 'vitest';
import { createRuleState, stepRule, type RuleContext } from '../../../src/sim/rules/index.ts';
import type { Rule } from '../../../src/sim/types.ts';
import { VEHICLES } from '../../../src/sim/vehicle/index.ts';

const { bus } = VEHICLES;

function judge(type: 'rearCut' | 'roughRide', part: Partial<RuleContext>, steps = 60): boolean {
  const context = {
    time: 1, dt: 1 / 60, u: 0, speed: 0, slowing: 0, stopped: false, rearPastEdge: -1, frontPastEdge: -1,
    vehicle: bus, player: { steer: 0 }, ...part,
  } as RuleContext;
  const rule = { type, then: 'note', text: 'x' } as Rule;
  const state = createRuleState();
  for (let i = 0; i < steps; i++) if (stepRule(rule, state, context)) return true;
  return false;
}

describe('rear wheels', () => {
  it('are noted when they alone leave the road', () => {
    expect(judge('rearCut', { rearPastEdge: 0.1 })).toBe(true);
    expect(judge('rearCut', { rearPastEdge: 0.1, frontPastEdge: 0.1 })).toBe(false);
    expect(judge('rearCut', {})).toBe(false);
    expect(judge('rearCut', { rearPastEdge: 0.1, stopped: true })).toBe(false);
  });
});

describe('standing passengers', () => {
  it('notes braking over 3 m/s^2', () => {
    expect(judge('roughRide', { slowing: 3.1 })).toBe(true);
    expect(judge('roughRide', { slowing: 2.9 })).toBe(false);
  });

  it('notes over 2 m/s^2 sideways', () => {
    const steer = (sideways: number) => Math.atan((sideways * bus.wheelbase) / 25);
    expect(judge('roughRide', { speed: 5, player: { steer: steer(2.1) } as RuleContext['player'] })).toBe(true);
    expect(judge('roughRide', { speed: 5, player: { steer: -steer(1.9) } as RuleContext['player'] })).toBe(false);
  });
});
