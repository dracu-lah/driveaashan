import { describe, expect, test } from 'vitest';
import { causeRank, createRuleState, stepRule, type RuleActor, type RuleContext } from '../../../src/sim/rules/index.ts';
import type { Rule, RuleType } from '../../../src/sim/types.ts';
import { actor as actorOf, context as base, DT } from './context.ts';
import { level } from '../../drive/scene.ts';

const rule = (type: RuleType): Rule => level.rules.find((r) => r.type === type)!;
const actor = (part: Partial<RuleActor> = {}): RuleActor => actorOf({ u: 100, ...part });

const context = (part: Partial<RuleContext> = {}): RuleContext => base({ time: 0, toBend: 0, rightOfCentre: 0, ...part });

/** Runs one rule for `seconds` with a fixed context; the mistake, or null. */
function run(type: RuleType, part: Partial<RuleContext>, seconds: number, state = createRuleState()) {
  for (let i = 1; i <= Math.round(seconds / DT); i++) {
    const mistake = stepRule(rule(type), state, context({ ...part, time: (part.time ?? 0) + i * DT }));
    if (mistake) return mistake;
  }
  return null;
}

describe('tooFast', () => {
  const limit = 1.15 * 3;
  test('over the limit for 0.5 s rewinds, not under, not shorter', () => {
    expect(run('tooFast', { speed: limit + 0.01 }, 0.5)).toMatchObject({ result: 'rewind', text: 'bend.too_fast' });
    expect(run('tooFast', { speed: limit + 0.01 }, 0.45)).toBeNull();
    expect(run('tooFast', { speed: limit - 0.01 }, 5)).toBeNull();
  });
  test('only from 5 m before the bend line until the exit is visible', () => {
    expect(run('tooFast', { speed: 9, toBend: 5 }, 1)).not.toBeNull();
    expect(run('tooFast', { speed: 9, toBend: 5.1 }, 1)).toBeNull();
    expect(run('tooFast', { speed: 9, exitVisible: true }, 1)).toBeNull();
  });
  test('says so when the horn was used', () => {
    const horn = { pressedAt: 1, releasedAt: 1.2, recent: [1] };
    expect(run('tooFast', { speed: 9, horn }, 1)?.text).toBe('bend.horn_not_clear');
  });
});

describe('speedUpAfterHorn', () => {
  const after = (gainKmh: number, seconds: number) => {
    const state = createRuleState();
    stepRule(rule('speedUpAfterHorn'), state, context({ time: 1, speed: 3, hornStarted: true }));
    return stepRule(rule('speedUpAfterHorn'), state, context({ time: 1 + seconds, speed: 3 + gainKmh / 3.6 }));
  };
  test('more than 4 km/h within 5 s is noted', () => {
    expect(after(4.1, 4.9)?.result).toBe('note');
    expect(after(3.9, 4.9)).toBeNull();
    expect(after(4.1, 5.1)).toBeNull();
  });
});

test('overCentre: more than 0.3 m past the centre for over 0.7 s in the bend', () => {
  expect(run('overCentre', { rightOfCentre: 0.31 }, 0.75)?.result).toBe('rewind');
  expect(run('overCentre', { rightOfCentre: 0.31 }, 0.7)).toBeNull();
  expect(run('overCentre', { rightOfCentre: 0.29 }, 3)).toBeNull();
  expect(run('overCentre', { rightOfCentre: 1, inBend: false }, 3)).toBeNull();
});

test('offRoad: a tyre more than 0.2 m past the firm edge', () => {
  expect(run('offRoad', { pastEdge: 0.21 }, DT)?.result).toBe('rewind');
  expect(run('offRoad', { pastEdge: 0.19 }, 1)).toBeNull();
});

test('offRoad: off the far side names the other driver\'s space', () => {
  const far = { ...rule('offRoad'), farText: 'bend.their_space' } as Rule;
  const text = (rightOfCentre: number) =>
    stepRule(far, createRuleState(), context({ pastEdge: 0.3, roadRight: 1.9, rightOfCentre }))?.text;
  expect(text(2.2)).toBe('bend.their_space');
  expect(text(0)).toBe(rule('offRoad').text);
});

test('swerve: hard steering, light brake, within 1 s of first sight', () => {
  const actors = new Map([['other', actor({ seenAt: 10, visible: true })]]);
  const swerve = { actors, time: 10, steerInput: -0.61, brake: 0.19 };
  expect(run('swerve', swerve, DT)?.result).toBe('rewind');
  expect(run('swerve', { ...swerve, steerInput: 0.59 }, 0.5)).toBeNull();
  expect(run('swerve', { ...swerve, brake: 0.21 }, 0.5)).toBeNull();
  expect(run('swerve', { ...swerve, time: 11.01 }, 0.5)).toBeNull();
});

test('contact rewinds', () => {
  expect(run('contact', { contact: true }, DT)?.result).toBe('rewind');
  expect(run('contact', {}, 1)).toBeNull();
});

test('wentFirst: moving over 1 m first, after both stopped', () => {
  const moved = (metres: number, otherMoved = 0) => {
    const state = createRuleState();
    const actors = new Map([['other', actor({ visible: true })]]);
    stepRule(rule('wentFirst'), state, context({ actors, stopped: true, u: 10 }));
    actors.set('other', actor({ visible: true, u: 100 - otherMoved }));
    return stepRule(rule('wentFirst'), state, context({ actors, u: 10 + metres }));
  };
  expect(moved(1.05)?.result).toBe('note');
  expect(moved(0.95)).toBeNull();
  expect(moved(1.05, 2)).toBeNull();
});

test('hornOveruse: a press over 1.5 s, or three within 6 s', () => {
  const long = { horn: { pressedAt: 0, releasedAt: -1, recent: [0] } };
  expect(run('hornOveruse', { ...long, time: 1.5 }, DT)?.result).toBe('note');
  expect(run('hornOveruse', long, 1.5)).toBeNull();
  const three = (first: number) => ({ hornStarted: true, time: 10, horn: { pressedAt: 10, releasedAt: -1, recent: [first, 8, 10] } });
  expect(run('hornOveruse', three(4.1), DT)).not.toBeNull();
  expect(run('hornOveruse', three(3.9), DT)).toBeNull();
});

test('stoppedWithoutNeed: over 6 s in the bend with nothing in view', () => {
  expect(run('stoppedWithoutNeed', { stopped: true }, 6.05)?.result).toBe('note');
  expect(run('stoppedWithoutNeed', { stopped: true }, 5.95)).toBeNull();
  const actors = new Map([['other', actor({ visible: true })]]);
  expect(run('stoppedWithoutNeed', { stopped: true, actors }, 8)).toBeNull();
});

test('noShortHorn: mentioned once at the bend line, only without a short press', () => {
  expect(run('noShortHorn', { shortHorn: false, toBend: 0 }, DT)?.result).toBe('mention');
  expect(run('noShortHorn', { shortHorn: false, toBend: 0.1 }, 1)).toBeNull();
  expect(run('noShortHorn', { shortHorn: true }, 1)).toBeNull();
});

test('too fast ranks before contact, contact before off road', () => {
  expect(causeRank('tooFast')).toBeLessThan(causeRank('contact'));
  expect(causeRank('contact')).toBeLessThan(causeRank('offRoad'));
  expect(causeRank('offRoad')).toBeLessThan(causeRank('overCentre'));
});
