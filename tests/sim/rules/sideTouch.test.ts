import { expect, test } from 'vitest';
import { createRuleState, stepRule } from '../../../src/sim/rules/index.ts';
import type { Rule } from '../../../src/sim/types.ts';
import { context } from './context.ts';

const rule: Rule = { type: 'contact', then: 'rewind', text: 'front', rearText: 'back', sideText: 'side' };
const said = (part: { contactRear?: boolean; contactSide?: boolean }) =>
  stepRule(rule, createRuleState(), context({ contact: true, ...part }))?.text;

test('a touch is named after the part that touched', () => {
  expect([said({}), said({ contactSide: true }), said({ contactRear: true })]).toEqual(['front', 'side', 'back']);
});
