/**
 * Voice pack checks.
 *
 *   node tools/content/voicepacks.ts
 */
import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const EVENTS = ['slip', 'stall', 'wait', 'slow', 'park', 'stars', 'almost', 'return'];
const PACK_FIELDS = ['id', 'name', 'who', 'sound', 'lines'];
const LINE_FIELDS = ['event', 'file', 'maxSeconds', 'restMinutes', 'ml', 'meaning', 'en', 'approved'];
const LONGEST = 5;
const SHORTEST_REST = 5;
/** Guessed speaking rates, not measured: check them against the first recordings. */
const ML_LETTERS_PER_SECOND = 7;
const EN_WORDS_PER_SECOND = 2.5;

type Fields = Record<string, unknown>;

const segmenter = new Intl.Segmenter('ml');
const filled = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';

/** Seconds the line is expected to take when spoken. */
function spokenSeconds(lang: 'ml' | 'en', text: string): number {
  if (lang === 'en') return text.trim().split(/\s+/).length / EN_WORDS_PER_SECOND;
  return [...segmenter.segment(text.replace(/[^\p{L}\p{M}]/gu, ''))].length / ML_LETTERS_PER_SECOND;
}

/** One message per problem. `files` collects names across packs, which share one audio folder. */
export function checkPack(name: string, pack: Fields, files = new Set<string>()): string[] {
  const problems: string[] = [];
  const unknown = (where: string, value: Fields, allowed: string[]) => {
    for (const field of Object.keys(value)) if (!allowed.includes(field)) problems.push(`${where}: unknown field ${field}`);
  };
  unknown(name, pack, PACK_FIELDS);
  for (const field of ['id', 'name', 'who', 'sound']) if (!filled(pack[field])) problems.push(`${name}: no ${field}`);
  if (pack.id !== name) problems.push(`${name}: id must match the file name`);
  if (!Array.isArray(pack.lines) || pack.lines.length === 0) return [...problems, `${name}: no lines`];

  pack.lines.forEach((line: Fields, i) => {
    const where = `${name} line ${i + 1}`;
    const bad = (what: string) => problems.push(`${where}: ${what}`);
    unknown(where, line, LINE_FIELDS);
    for (const field of ['event', 'file', 'ml', 'meaning', 'en']) if (!filled(line[field])) bad(`no ${field}`);
    if (typeof line.approved !== 'boolean') bad('approved must be true or false');
    if (filled(line.event) && !EVENTS.includes(line.event)) bad(`unknown event ${line.event}`);
    if (filled(line.file)) {
      if (!line.file.startsWith(`${name}-`) || !/^[a-z0-9-]+\.ogg$/.test(line.file)) bad(`bad file name ${line.file}`);
      if (files.has(line.file)) bad(`${line.file} is used twice`);
      files.add(line.file);
    }
    if (!(typeof line.restMinutes === 'number' && line.restMinutes >= SHORTEST_REST)) {
      bad(`restMinutes must be ${SHORTEST_REST} or more`);
    }
    const max = line.maxSeconds;
    if (!(typeof max === 'number' && max > 0 && max <= LONGEST)) return bad(`maxSeconds must be above 0 and at most ${LONGEST}`);
    for (const lang of ['ml', 'en'] as const) {
      const text = line[lang];
      if (filled(text) && spokenSeconds(lang, text) > max) bad(`${lang} is too long for ${max} s`);
    }
  });
  return problems;
}

/** The other characters' drafted lines, kept for the features that will say them. */
export function checkCast(cast: Fields[]): string[] {
  return cast.flatMap(({ id, lines }) =>
    (lines as Fields[]).flatMap((line, i) => {
      const where = `${String(id)} line ${i + 1}`;
      const words = [line.ml, line.hi, line.en].some(filled);
      return [...(words ? [] : [`${where}: no words`]), ...(line.approved === false ? [] : [`${where}: approved must be false`])];
    }),
  );
}

export function checkPacks(dir = 'content/voicepacks'): string[] {
  const files = new Set<string>();
  return readdirSync(dir)
    .filter((file) => file.endsWith('.json'))
    .flatMap((file) => {
      try {
        const pack = JSON.parse(readFileSync(join(dir, file), 'utf8')) as Fields;
        return checkPack(basename(file, '.json'), pack, files);
      } catch (error) {
        return [`${file}: ${(error as Error).message}`];
      }
    });
}

if (import.meta.main) {
  const problems = [...checkPacks(), ...checkCast(JSON.parse(readFileSync('content/voicepacks/cast/lines.json', 'utf8')))];
  for (const problem of problems) console.error(problem);
  process.exitCode = problems.length ? 1 : 0;
}
