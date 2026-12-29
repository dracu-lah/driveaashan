/**
 * The page an instructor fills in. On the computer only.
 *
 *   node tools/content/quizSheet.ts [file]      (default test-results/quiz-sheet.html)
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { LANGS } from '../../src/app/i18n.ts';
import { OPTION_KEYS, type Question } from '../../src/friends/questions.ts';
import { type QuestionData, readQuestionData } from './questions.ts';
import { escape } from '../site/head.ts';

function entry(question: Question, { texts, sources }: QuestionData): string {
  const words = LANGS.map((lang) => {
    const text = (part: string) => escape(texts[lang][`quiz.${question.n}.${part}`].text);
    const options = OPTION_KEYS.slice(0, question.options)
      .map((key, i) => `<li>${i === question.answer ? `<strong>${text(key)}</strong> (right)` : text(key)}</li>`)
      .join('');
    return `<div lang="${lang}"><p>${text('q')}</p><ol type="a">${options}</ol><p>${text('why')}</p></div>`;
  }).join('');
  const why = texts.en[`quiz.${question.n}.why`];
  const source = why.source ? sources[why.source] : undefined;
  const basis = question.unverified
    ? `NOT VERIFIED: ${question.unverified}`
    : [why.source, why.page && `page ${why.page}`, why.clause, source?.url].filter(Boolean).join(', ');
  const picture = question.picture ? Object.entries(question.picture)[0].join(' ') : 'none';
  return `<section><h2>${question.n} (rev ${question.rev}): ${question.topic}</h2>
<p class="meta">Picture: ${escape(picture)}. Basis: ${question.basis}. ${escape(basis)}</p>
<div class="words">${words}</div>
<p class="boxes">&#9744; Right &#9744; Wrong &#9744; Change. Remarks:</p></section>`;
}

export function quizSheet(data: QuestionData): string {
  return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<title>Road sense questions for review</title>
<style>
  body { font: 11pt/1.4 system-ui, sans-serif; max-width: 60rem; margin: auto; padding: 1rem; }
  section { break-inside: avoid; border-top: 1px solid; padding-block: 0.5rem 2.5rem; }
  h2 { font-size: 1rem; margin: 0; }
  .meta { font-size: 0.85em; overflow-wrap: anywhere; }
  .words { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
</style>
<h1>Road sense questions for review</h1>
<p>Instructor (role only is stored): tick one box for each question. Date:</p>
${data.questions.map((question) => entry(question, data)).join('\n')}
</html>
`;
}

if (import.meta.main) {
  const file = process.argv[2] ?? 'test-results/quiz-sheet.html';
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, quizSheet(readQuestionData()));
  console.log(file);
}
