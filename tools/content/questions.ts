/**
 * Question checks. The build runs them (vite.config.ts); `--mode release` adds
 * the approval rules.
 *
 *   node tools/content/questions.ts [--release]
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as v from 'valibot';
import { LANGS, type Lang, type Lines } from '../../src/app/i18n.ts';
import { type Question, textKeys, TOPICS } from '../../src/friends/questions.ts';
import { SIGN_KINDS } from '../../src/render/road/signs.ts';
import { checkText, readTexts } from '../text/check.ts';

const DIR = 'content/questions';

export interface Source {
  title: string;
  url: string;
  /** Day the source was read. */
  read: string;
  kind: string;
}

const count = v.pipe(v.number(), v.integer(), v.minValue(1));
const name = v.pipe(v.string(), v.nonEmpty());

const QuestionSchema = v.strictObject({
  n: count,
  rev: count,
  topic: v.picklist(Object.keys(TOPICS)),
  kind: v.literal('choice'),
  picture: v.nullable(v.union([v.strictObject({ sign: v.picklist(SIGN_KINDS) }), v.strictObject({ level: name })])),
  options: v.picklist([2, 3]),
  answer: v.pipe(v.number(), v.integer(), v.minValue(0)),
  basis: v.picklist(['law', 'sign', 'advice', 'game']),
  game: v.optional(v.strictObject({ level: name, seen: count })),
  unverified: v.optional(name),
  approved: v.boolean(),
  reviewed: v.nullable(v.strictObject({ role: v.literal('instructor'), date: name, rev: count })),
});

function readQuestions(dir = DIR): Question[] {
  return Object.values(TOPICS).flatMap((file) => JSON.parse(readFileSync(join(dir, `${file}.json`), 'utf8')) as Question[]);
}

function readSources(dir = DIR): Record<string, Source> {
  return JSON.parse(readFileSync(join(dir, 'sources.json'), 'utf8')) as Record<string, Source>;
}

export interface QuestionData {
  questions: Question[];
  texts: Record<Lang, Lines>;
  sources: Record<string, Source>;
}

export function readQuestionData(): QuestionData {
  return { questions: readQuestions(), texts: readTexts().texts, sources: readSources() };
}

/** One message per problem; an empty list means the questions are good. */
export function checkQuestions({ questions, texts, sources }: QuestionData, options: { release?: boolean } = {}): string[] {
  const problems: string[] = [];
  const numbers = new Set<number>();
  const keys: string[] = [];

  for (const question of questions) {
    const bad = (what: string) => problems.push(`question ${question.n}: ${what}`);
    const shape = v.safeParse(QuestionSchema, question);
    if (!shape.success) {
      for (const issue of shape.issues) bad(`${v.getDotPath(issue) ?? '(entry)'}: ${issue.message}`);
      continue;
    }
    if (numbers.has(question.n)) bad('number already used');
    numbers.add(question.n);
    if (question.answer >= question.options) bad('answer is not one of the options');
    if (question.picture && 'level' in question.picture && !existsSync(`content/levels/${question.picture.level}.json`)) {
      bad(`no level ${question.picture.level}`);
    }
    if ((question.basis === 'game') !== !!question.game) bad('basis "game" and the game numbers go together');

    const { reviewed, rev } = question;
    if (reviewed && reviewed.rev !== rev) bad(`approval is of rev ${reviewed.rev}, the question is rev ${rev}`);
    if (question.approved && !reviewed) bad('approved without a review');
    if (question.approved && question.unverified) bad('approved without a source');

    keys.push(...textKeys(question));
    for (const lang of LANGS) {
      const why = texts[lang][`quiz.${question.n}.why`];
      if (!why || question.unverified || question.basis === 'game') continue;
      if (!why.source || !Object.hasOwn(sources, why.source)) bad(`${lang}: source missing or not in sources.json`);
      if ((question.basis === 'law' || question.basis === 'sign') && !(why.clause && Number.isInteger(why.page) && why.page! > 0)) {
        bad(`${lang}: ${question.basis} answer without page and clause`);
      }
    }
    const mark = question.basis === 'law' || question.basis === 'advice' ? question.basis : undefined;
    if (texts.en[`quiz.${question.n}.why`]?.mark !== mark) bad(`en: mark of the reason must be ${mark ?? 'absent'}`);

    if (!options.release) continue;
    if (!question.approved) bad('not approved');
    if (question.unverified) bad('not verified');
  }

  const used = new Set(keys);
  for (const lang of LANGS) {
    for (const key of Object.keys(texts[lang])) {
      if (key.startsWith('quiz.') && !used.has(key)) problems.push(`${lang} ${key}: no question uses it`);
    }
  }
  return [...problems, ...checkText(texts, { used, release: options.release }).filter((p) => p.includes('quiz.'))];
}

if (import.meta.main) {
  const problems = checkQuestions(readQuestionData(), { release: process.argv.includes('--release') });
  for (const problem of problems) console.error(problem);
  console.log(problems.length ? `${problems.length} question problems` : 'questions ok');
  process.exitCode = problems.length ? 1 : 0;
}
