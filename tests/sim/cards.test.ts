import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { createI18n, LANGS } from '../../src/app/i18n.ts';
import { ACT_OF_CAUSE, ACT_OF_HABIT, ACT_OF_RULE, ACTS, cardFor, CARDS, mend, type Glovebox } from '../../src/sim/cards.ts';
import type { Level } from '../../src/sim/types.ts';

const levels: Level[] = readdirSync('content/levels')
  .filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(readFileSync(`content/levels/${f}`, 'utf8')));

describe('cards', () => {
  test('every mistake in every level maps to one card', () => {
    const rules = levels.flatMap((level) => level.rules ?? []);
    expect(rules.length).toBeGreaterThan(20);
    for (const rule of rules) {
      expect(ACTS, rule.type).toContain(ACT_OF_RULE[rule.type]);
      expect(cardFor({ result: rule.then === 'rewind' ? 'rewind' : 'note' }), rule.type).toBe(rule.then === 'rewind' ? 'red' : 'yellow');
    }
    for (const habit of levels.flatMap((level) => level.stars?.careful ?? [])) expect(ACTS, habit.type).toContain(ACT_OF_HABIT[habit.type]);
    expect(cardFor({ result: 'mention' })).toBe('yellow');
    for (const act of Object.values(ACT_OF_CAUSE)) expect(ACTS).toContain(act);
  });

  test('doing it right turns yellow and red to green, and leaves the rest', () => {
    const box: Glovebox = { speed: 'red', look: 'yellow', room: 'blue' };
    expect(mend(box, ['speed', 'look', 'room', 'horn'])).toEqual(['speed', 'look']);
    expect(box).toEqual({ speed: 'green', look: 'green', room: 'blue' });
  });

  test('every card, first line and act has words in both languages', () => {
    const i18n = createI18n('en');
    const keys = [...CARDS.flatMap((c) => [`card.${c}`, ...(c === 'red' ? [] : [`card.first.${c}`])]), ...ACTS.map((a) => `card.act.${a}`), 'card.red.gentle', 'card.glovebox', 'card.them'];
    for (const lang of LANGS) {
      i18n.lang = lang;
      for (const key of keys) expect(i18n.line(key), `${lang} ${key}`).toBeDefined();
    }
  });
});
