/** Every key the code asks for is written in both languages: a missing one shows as nothing. */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LANGS } from '../../src/app/i18n.ts';
import { readTexts } from '../../tools/text/check.ts';

const { texts } = readTexts();
const keys = [...new Set(LANGS.flatMap((lang) => Object.keys(texts[lang])))];
const groups = new Set(keys.map((key) => key.split('.')[0]));

const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? sources(path) : /\.tsx?$/.test(entry.name) ? [readFileSync(path, 'utf8')] : [];
  });

/** Shaped like a key, and something else: a load, a sound, a member of an object. */
const NOT_TEXT = new Set(['hud.mirrorRect', 'level.stars.careful', 'load.passengers', 'load.full', 'load.stacked', 'load.half', 'chip.gravel']);
const LEVEL_ID = /^(2w|auto|bus|lorry|town|park)\.\d+$/;

/** Quoted words shaped like a key of a known group. A file name or a level's id is not one. */
function written(code: string): string[] {
  const literal = /(['"`])([a-z0-9]+(?:\.[A-Za-z0-9_]+)+)\1/g;
  const friend = /\bt\(i18n, '([a-z0-9_]+)'/g;
  return [
    ...[...code.matchAll(literal)].map((m) => m[2]!).filter((key) => groups.has(key.split('.')[0]) && !NOT_TEXT.has(key) && !LEVEL_ID.test(key) && !/\.(json|ts|tsx|css|ogg|svg|png)$/.test(key)),
    ...[...code.matchAll(friend)].map((m) => `friends.t_${m[1]}`),
  ];
}

describe('the keys in the code', () => {
  const used = [...new Set(sources('src').flatMap(written))];

  it('are found', () => {
    expect(used.length).toBeGreaterThan(200);
  });

  it.each(LANGS)('are all written in %s', (lang) => {
    // A key that ends in _ is the start of several.
    const there = (key: string) => (key.endsWith('_') ? Object.keys(texts[lang]).some((k) => k.startsWith(key)) : Object.hasOwn(texts[lang], key));
    expect(used.filter((key) => !there(key))).toEqual([]);
  });
});
