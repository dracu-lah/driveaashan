/** The questions of this build. */
import type { Question } from '../friends/questions.ts';
import { addLines, createI18n, LANGS, type Lang, type Lines } from './i18n.ts';
import { playable } from './quiz.ts';

const files = import.meta.glob<Question[] | object>('../../content/questions/*.json', { eager: true, import: 'default' });
const all = Object.values(files).filter(Array.isArray).flat() as Question[];
const words = import.meta.glob<Lines>('../../content/text/*/quiz.json', { eager: true, import: 'default' });
for (const [path, lines] of Object.entries(words)) addLines(path.split('/').at(-2) as Lang, lines);

export function quizPool(release = import.meta.env.MODE === 'release'): Question[] {
  const i18n = createI18n('en');
  const texts = Object.fromEntries(LANGS.map((lang) => {
    i18n.lang = lang;
    return [lang, Object.fromEntries(all.flatMap((q) => ['q', 'a', 'b', 'c', 'why'].map((part) => [`quiz.${q.n}.${part}`, i18n.line(`quiz.${q.n}.${part}`)])))];
  })) as Record<(typeof LANGS)[number], Lines>;
  return playable(all, texts, release);
}

/** Whether the menus may show the way to the questions. */
export const quizAvailable = (release?: boolean): boolean => quizPool(release).length > 0;
