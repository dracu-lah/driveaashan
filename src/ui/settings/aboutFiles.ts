/** Reads the files the about screens are filled from. All ship in the build, so they open offline. */

export interface Package {
  name: string;
  version: string;
  identifier: string;
  text?: string;
}

/** Beside `LICENSE` in the build's `licences/` folder; fonts keep theirs beside them. */
export const LICENCE_TEXTS = [
  'licences/LICENSE',
  'licences/NOTICE.md',
  'licences/TRADEMARKS.md',
  'licences/LICENSES/CC-BY-NC-SA-4.0.txt',
  'licences/LICENSES/CC-BY-4.0.txt',
  'licences/LICENSES/CC-BY-3.0.txt',
  'licences/LICENSES/CC0-1.0.txt',
  'licences/LICENSES/ODbL-1.0.txt',
  'fonts/OFL.txt',
];

export async function read(path: string): Promise<string> {
  const answer = await fetch(path);
  if (!answer.ok) throw new Error(`${answer.status} ${path}`);
  return answer.text();
}

function csv(text: string): string[][] {
  const rows: string[][] = [[]];
  for (const [, quoted, plain, end] of text.matchAll(/(?:"((?:[^"]|"")*)"|([^",\r\n]*))(,|\r?\n|$)/g)) {
    rows.at(-1)!.push(quoted?.replaceAll('""', '"') ?? plain);
    if (end !== ',') rows.push([]);
  }
  return rows.filter((row) => row.length > 1);
}

/** The credit of every file whose licence asks for one. */
export function credits(table: string): string[] {
  const [head, ...rows] = csv(table);
  const licence = head.indexOf('licence');
  const credit = head.indexOf('attribution');
  const asked = rows.filter((row) => row[licence] !== 'CC0' && row[credit] !== 'Licence text');
  return [...new Set(asked.map((row) => row[credit]))];
}

/** Markdown as plain paragraphs. */
const paragraphs = (text: string): string[] =>
  text
    .split(/\n\s*\n/)
    .map((block) => block.replace(/^>\s?/gm, '').replace(/<(https?:[^>]+)>/g, '$1').replace(/\s*\n\s*/g, ' ').trim())
    .filter(Boolean);

/** The part of NOTICE.md under one heading. */
export function section(notice: string, heading: string): string[] {
  const after = notice.split(`\n## ${heading}\n`)[1];
  return paragraphs(after?.split('\n## ')[0] ?? '');
}

export const copyright = (notice: string): string | undefined => paragraphs(notice).find((line) => line.startsWith('Copyright'));
