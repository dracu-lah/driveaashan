/**
 * Privacy check: a build must not ship a location.
 *
 *   npm run privacy                  build, then the release check
 *   node tools/privacy/check.ts      dev check, warns if there is no word list
 *
 * The banned-word list is private. It is read from the file named by
 * PRIVACY_WORDS, else from tools/privacy/words.private.txt (gitignored).
 * See words.example.txt. A release check fails without it.
 */
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { hasExifGps, inner } from './media.ts';
import { textHits, unescapeText, wordPattern, type Rule, type Word } from './rules.ts';

const TARGETS = ['dist', 'dist-site', 'site', 'roads', 'content', 'public', 'src', 'index.html'];
export const DEFAULT_LIST = 'tools/privacy/words.private.txt';

interface Finding {
  file: string;
  /** 0 when the position is inside packed or binary data. */
  line: number;
  rule: Rule | 'unreadable';
  detail: string;
}

export function parseWords(list: string): Word[] {
  // UTF-16 or binary data would give words that silently match nothing.
  if (/[\0\uFFFD]/.test(list)) throw new Error('the private word list is not UTF-8 text');
  return list.split(/\r?\n/).flatMap((raw, i) => {
    const word = raw.split('#')[0].trim();
    if (!word.replace(/[\s_-]/g, '')) return [];
    return [{ line: i + 1, pattern: wordPattern(word) }];
  });
}

function files(path: string, seen: Set<string>): string[] {
  const stat = statSync(path);
  if (!stat.isDirectory()) return [path];
  const real = realpathSync(path);
  if (seen.has(real)) return [];
  seen.add(real);
  return readdirSync(path).flatMap((name) => files(join(path, name), seen));
}

function scanData(file: string, name: string, data: Buffer, words: Word[], depth: number): Finding[] {
  const found: Finding[] = [];
  const add = (rule: Finding['rule'], detail: string, line = 0) => found.push({ file, line, rule, detail });

  const utf16 = data[0] === 0xff && data[1] === 0xfe;
  let text = data.toString(utf16 ? 'utf16le' : 'utf8');
  const binary = !utf16 && data.subarray(0, 8000).includes(0);
  // In binary files only readable stretches count.
  if (binary) text = (text.match(/[^\p{Cc}\uFFFD]{4,}/gu) ?? []).join('\n');
  text = unescapeText(text);

  for (const hit of textHits(text, words)) {
    add(hit.rule, hit.detail, binary || depth ? 0 : text.slice(0, hit.index).split('\n').length);
  }
  if (hasExifGps(data)) add('photo-location', 'EXIF GPS position');

  try {
    if (depth < 3) {
      for (const part of inner(name, data)) {
        found.push(...scanData(file, name.replace(/\.(gz|br)$/i, ''), part, words, depth + 1));
      }
    }
  } catch (error) {
    add('unreadable', (error as Error).message);
  }
  return found;
}

/** Scans the targets under `root`. Each rule is reported once per file and line. */
export function scan(root: string, words: Word[], targets = TARGETS): Finding[] {
  const found: Finding[] = [];
  const seen = new Set<string>();
  for (const target of targets) {
    const start = join(root, target);
    if (!existsSync(start)) continue;
    let list: string[];
    try {
      list = files(start, seen);
    } catch {
      found.push({ file: target, line: 0, rule: 'unreadable', detail: 'broken link or no access' });
      continue;
    }
    for (const path of list) {
      let file = relative(root, path);
      const name = unescapeText(file);
      const inName = textHits(name, words).map((h): Finding => ({ file, line: 0, rule: h.rule, detail: `${h.detail}, in the file name` }));
      const own = [...inName, ...scanData(file, file, readFileSync(path), words, 0)];
      // Nothing found in a file name may reach the report.
      if (inName.length) {
        file = words.reduce((shown, word) => shown.replace(word.pattern, '***'), name);
        if (inName.some((f) => f.rule !== 'banned-word')) file = file.replace(/\d+/g, '*');
      }
      found.push(...own.map((f) => ({ ...f, file })));
    }
  }
  return [...new Map(found.map((f) => [`${f.file}:${f.line}:${f.rule}`, f])).values()];
}

export function run(root: string, release: boolean, listPath?: string): { code: number; output: string } {
  const list = resolve(root, listPath || DEFAULT_LIST);
  const output: string[] = [`privacy: ${release ? 'release' : 'dev'} check, private word list: ${list}`];
  const problems: string[] = [];
  let words: Word[] = [];
  try {
    if (existsSync(list)) words = parseWords(readFileSync(list, 'utf8'));
  } catch (error) {
    problems.push((error as Error).message);
  }

  if (!words.length) {
    const message = `the private word list is ${existsSync(list) ? 'empty' : 'MISSING'}: banned words were NOT checked`;
    if (release) problems.push(`${message}. Create ${list} or set PRIVACY_WORDS (see tools/privacy/words.example.txt)`);
    else output.push(`WARNING: ${message}`);
  }
  const dist = join(root, 'dist');
  if (release && (!existsSync(dist) || !readdirSync(dist).length)) problems.push('there is no build in dist/');

  const findings = scan(root, words);
  for (const f of findings) problems.push(`${f.file}${f.line ? `:${f.line}` : ''} ${f.rule} (${f.detail})`);
  output.push(...problems.map((p) => `FAIL ${p}`));
  output.push(problems.length ? `privacy: FAILED, ${problems.length} problem(s)` : 'privacy: passed');
  return { code: problems.length ? 1 : 0, output: output.join('\n') };
}

if (import.meta.main) {
  const root = resolve(import.meta.dirname, '../..');
  const { code, output } = run(root, process.argv.includes('--release'), process.env.PRIVACY_WORDS);
  console.log(output);
  process.exitCode = code;
}
