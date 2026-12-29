import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Question } from '../../src/friends/questions.ts';
import { vSafeFor } from '../../src/sim/sight.ts';
import type { Level } from '../../src/sim/types.ts';
import { checkQuestions, type QuestionData, readQuestionData } from '../../tools/content/questions.ts';
import { quizSheet } from '../../tools/content/quizSheet.ts';
import config from '../../vite.config.ts';

const data = readQuestionData();
/** A copy of the shipped data with one question changed. */
function changed(n: number, change: (question: Question, copy: QuestionData) => void): QuestionData {
  const copy = structuredClone(data);
  change(copy.questions.find((q) => q.n === n)!, copy);
  return copy;
}
const law = data.questions.find((q) => q.basis === 'law' && !q.unverified)!.n;

describe('shipped questions', () => {
  it('pass the normal check', () => {
    expect(checkQuestions(data)).toEqual([]);
  });

  it('are all unapproved, so a release refuses every one', () => {
    const found = checkQuestions(data, { release: true });
    expect(data.questions.length).toBeGreaterThanOrEqual(60);
    for (const question of data.questions) {
      expect(question.approved, `question ${question.n}`).toBe(false);
      expect(question.reviewed).toBeNull();
      expect(found).toContain(`question ${question.n}: not approved`);
      if (question.unverified) expect(found).toContain(`question ${question.n}: not verified`);
    }
  });

  it('do not always put the right answer in the same place', () => {
    expect(new Set(data.questions.map((q) => q.answer))).toEqual(new Set([0, 1, 2]));
  });

  it('have "in this game" answers that the stopping code gives', () => {
    const games = data.questions.filter((q) => q.game);
    expect(games.length).toBeGreaterThan(0);
    for (const question of games) {
      const level = JSON.parse(readFileSync(`content/levels/${question.game!.level}.json`, 'utf8')) as Level;
      const safe = vSafeFor(question.game!.seen, level.defaults.vSafe) * 3.6;
      const speeds = ['a', 'b', 'c'].map((key) => parseInt(data.texts.en[`quiz.${question.n}.${key}`].text, 10));
      expect(speeds[question.answer]).toBe(Math.max(...speeds.filter((kmh) => kmh <= safe)));
    }
  });
});

describe('checkQuestions', () => {
  it('refuses a law question without page and clause', () => {
    const copy = changed(law, (_, c) => delete c.texts.en[`quiz.${law}.why`].page);
    expect(checkQuestions(copy)).toContain(`question ${law}: en: law answer without page and clause`);
  });

  it('refuses a missing source, unless the question says it is not verified', () => {
    const drop = (q: Question, c: QuestionData) => delete c.texts.ml[`quiz.${q.n}.why`].source;
    expect(checkQuestions(changed(law, drop))).toContain(`question ${law}: ml: source missing or not in sources.json`);
  });

  it('refuses an approval of an older rev', () => {
    const copy = changed(law, (q) => Object.assign(q, { rev: 2, reviewed: { role: 'instructor', date: '2026-12-27', rev: 1 } }));
    expect(checkQuestions(copy)).toContain(`question ${law}: approval is of rev 1, the question is rev 2`);
  });

  it('refuses a used number and a missing language', () => {
    const twice = changed(law, (q, c) => c.questions.push(q));
    expect(checkQuestions(twice)).toContain(`question ${law}: number already used`);
    const silent = changed(law, (_, c) => delete c.texts.ml[`quiz.${law}.a`]);
    expect(checkQuestions(silent)).toContain(`ml quiz.${law}.a: missing`);
  });

  it('lets a release take a question that is approved all through', () => {
    const copy = changed(law, (q, c) => {
      q.approved = true;
      q.reviewed = { role: 'instructor', date: '2026-12-27', rev: q.rev };
      for (const lines of Object.values(c.texts)) {
        for (const part of ['q', 'a', 'b', 'c', 'why']) {
          const line = lines[`quiz.${law}.${part}`];
          line.approved = true;
          line.mark = part === 'why' ? 'law' : undefined;
        }
      }
    });
    expect(checkQuestions(copy, { release: true }).filter((p) => new RegExp(`(question ${law}:|quiz\\.${law}\\.)`).test(p))).toEqual([]);
  });
});

describe('release build', () => {
  it('fails on an unapproved question', () => {
    const { plugins } = config({ mode: 'release', command: 'build' });
    const plugin = plugins!.flat().find((p) => p && 'name' in p && p.name === 'question-check') as unknown as { buildStart(): void };
    const context = {
      error(message: string) {
        throw new Error(message);
      },
    };
    expect(() => plugin.buildStart.call(context)).toThrow('question 1: not approved');
  });
});

describe('review page', () => {
  it('has every question in both languages', () => {
    const page = quizSheet(data);
    expect(page.match(/<section>/g)).toHaveLength(data.questions.length);
    expect(page.match(/lang="ml"/g)).toHaveLength(data.questions.length);
    expect(page).toContain('NOT VERIFIED');
  });
});
