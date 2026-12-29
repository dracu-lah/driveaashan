/**
 * Text checks. The build runs them (vite.config.ts); `--mode release` adds the
 * approval rules. The level loader checks call `checkText` with the keys the
 * levels use.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LANGS, type Lang, type Line, type Lines } from '../../src/app/i18n.ts';

interface TextOptions {
  release?: boolean;
  /** Keys the levels and screens use. Each must exist. Release rules then apply to these only. */
  used?: Iterable<string>;
  /** Keys used as hints, on top of lines with `kind: "hint"`. */
  hints?: Iterable<string>;
}

const FIELDS = new Set(['text', 'kind', 'short', 'voice', 'mark', 'source', 'page', 'clause', 'approved']);
const MARKS = new Set([undefined, 'law', 'advice', 'unconfirmed']);

const filled = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';
const holes = (line: Line): string => [...new Set(String(line.text).match(/\{\w+\}/g))].sort().join(' ');

export function readTexts(dir = 'content/text'): { texts: Record<Lang, Lines>; problems: string[] } {
  const texts: Record<Lang, Lines> = { en: {}, ml: {} };
  const problems: string[] = [];
  for (const lang of LANGS) {
    for (const name of readdirSync(join(dir, lang)).filter((n) => n.endsWith('.json'))) {
      const file = join(dir, lang, name);
      try {
        for (const [key, line] of Object.entries(JSON.parse(readFileSync(file, 'utf8')) as Lines)) {
          if (Object.hasOwn(texts[lang], key)) problems.push(`${file}: ${key} is defined twice`);
          texts[lang][key] = line;
        }
      } catch (error) {
        problems.push(`${file}: ${(error as Error).message}`);
      }
    }
  }
  return { texts, problems };
}

/** Returns one message per problem; an empty list means the text is good. */
export function checkText(texts: Record<Lang, Lines>, options: TextOptions = {}): string[] {
  const problems: string[] = [];
  const used = options.used && new Set(options.used);
  const hints = new Set(options.hints);
  const keys = new Set([...LANGS.flatMap((lang) => Object.keys(texts[lang])), ...(used ?? []), ...hints]);

  for (const key of keys) {
    for (const lang of LANGS) {
      const bad = (what: string) => problems.push(`${lang} ${key}: ${what}`);
      const line = Object.hasOwn(texts[lang], key) ? texts[lang][key] : undefined;
      if (typeof line !== 'object' || line === null) {
        bad('missing');
        continue;
      }
      for (const field of Object.keys(line)) if (!FIELDS.has(field)) bad(`unknown field ${field}`);
      if (!filled(line.text)) bad('no text');
      if (line.kind !== undefined && line.kind !== 'hint') bad(`unknown kind ${line.kind}`);
      if (!MARKS.has(line.mark)) bad(`unknown mark ${line.mark}`);
      if (typeof line.approved !== 'boolean') bad('approved must be true or false');
      if (line.kind === 'hint' || hints.has(key)) {
        if (!filled(line.short)) bad('hint without a short form');
        else if (line.short.trim().split(/\s+/).length > 3) bad('short form is over 3 words');
      }
      if (!options.release || (used && !used.has(key))) continue;
      if (line.approved !== true) bad('not approved');
      if (line.mark === 'unconfirmed') bad('unconfirmed');
      if (line.mark === 'law') {
        if (!filled(line.source) || !filled(line.clause) || !(Number.isInteger(line.page) && line.page! > 0)) {
          bad('law line without gazette, page and clause');
        }
      }
    }
    const en = texts.en[key];
    const ml = texts.ml[key];
    if (!en || !ml) continue;
    if (holes(en) !== holes(ml)) problems.push(`${key}: placeholders differ between en and ml`);
    if (options.release && (!used || used.has(key)) && en.mark !== ml.mark) {
      problems.push(`${key}: mark differs between en and ml`);
    }
  }
  return problems;
}
