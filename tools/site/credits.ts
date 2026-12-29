/** The rows of the asset tables, for the credits page: files that share a credit get one line. */
import { existsSync, readFileSync } from 'node:fs';
import type { Credit } from '../../site/ui/context.ts';

const TABLES = ['ASSET-LICENSES.csv', 'public/models/LICENSES.csv'];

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

export function readCredits(): Credit[] {
  const credits = TABLES.filter((table) => existsSync(table))
    .flatMap((table) => csv(readFileSync(table, 'utf8')))
    .map((row) => ({ attribution: row.attribution, licence: row.licence, licenceUrl: row.licence_url, source: row.source_url }));
  return [...new Map(credits.map((credit) => [JSON.stringify(credit), credit])).values()];
}
