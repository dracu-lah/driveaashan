import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, extname, join, posix } from 'node:path';
import { describe, expect, it } from 'vitest';

const TABLES = ['ASSET-LICENSES.csv', 'public/models/LICENSES.csv'];
const ALLOWED = ['CC0', 'CC BY 3.0', 'CC BY 4.0', 'OFL 1.1', 'MIT', 'CC BY-NC-SA 4.0',
  // Sounds made by the project's own code (NOTICE.md).
  'AGPL-3.0-or-later'];
const PACKAGE_LICENCES = ['MIT', 'ISC', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', '0BSD'];
/** Licence texts and tables, which need no row of their own. */
const LICENCE_FILES = ['LICENSES.csv', 'OFL.txt'];
const MEDIA = /^\.(png|jpe?g|webp|avif|gif|svg|ico|glb|gltf|bin|ktx2|hdr|woff2?|ttf|otf|ogg|mp3|wav|m4a|mp4|webm)$/;
const FONT = /^\.(woff2?|ttf|otf)$/;

function csv(text: string): Record<string, string>[] {
  const rows: string[][] = [[]];
  for (const [, quoted, plain, end] of text.trimEnd().matchAll(/(?:"((?:[^"]|"")*)"|([^",\r\n]*))(,|\r?\n|$)/g)) {
    rows.at(-1)!.push(quoted?.replaceAll('""', '"') ?? plain);
    if (end && end !== ',') rows.push([]);
    if (!end) break;
  }
  const [head, ...body] = rows;
  return body.map((row) => Object.fromEntries(head.map((name, i) => [name, row[i] ?? ''])));
}

function files(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).replaceAll('\\', '/'));
}

/** A table under public/ may give its paths relative to its own folder. */
const rows: Record<string, string>[] = TABLES.filter((table) => existsSync(table)).flatMap((table) =>
  csv(readFileSync(table, 'utf8')).map((row) => ({
    ...row,
    path: row.path.startsWith('public/') || row.path.startsWith('src/') ? row.path : posix.join(dirname(table), row.path),
  })),
);

const shipped = [
  ...files('public').filter((file) => !LICENCE_FILES.includes(posix.basename(file)) && !file.startsWith('public/roads-odbl/')),
  ...files('src').filter((file) => MEDIA.test(extname(file))),
];

describe('licences', () => {
  it('has a row for every shipped file', () => {
    const listed = new Set(rows.map((row) => row.path));
    expect(shipped.filter((file) => !listed.has(file))).toEqual([]);
  });

  it('lists only files that exist, with an accepted licence, author and source', () => {
    const bad = rows.filter(
      (row) => !existsSync(row.path) || !ALLOWED.includes(row.licence) || !row.author || !row.source_url || !row.attribution,
    );
    expect(bad.map((row) => `${row.path}: ${row.licence}`)).toEqual([]);
  });

  it('keeps the licence text beside every font', () => {
    const bare = shipped.filter((file) => FONT.test(extname(file)) && !existsSync(join(dirname(file), 'OFL.txt')));
    expect(bare).toEqual([]);
  });

  it('states the code licence and uses only compatible runtime packages', () => {
    const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
    expect(pkg.license).toBe('AGPL-3.0-or-later');
    for (const name of Object.keys(pkg.dependencies)) {
      const { license } = JSON.parse(readFileSync(`node_modules/${name}/package.json`, 'utf8'));
      expect(PACKAGE_LICENCES, name).toContain(license);
    }
  });

  it('has the text of every licence the notices link to', () => {
    const links = [...readFileSync('NOTICE.md', 'utf8').matchAll(/\]\((LICENSE[^)]*)\)/g)].map((match) => match[1]);
    expect(links.length).toBeGreaterThan(0);
    expect(links.filter((link) => !existsSync(link))).toEqual([]);
  });
});
