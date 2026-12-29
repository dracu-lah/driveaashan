/** Writes sw.js into a built game: every file there, with a hash of each. */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const hash = (data: string | Buffer): string => createHash('sha256').update(data).digest('hex').slice(0, 12);

export function writeWorker(dir: string): void {
  const files: Record<string, string> = {};
  const paths = readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)).replaceAll('\\', '/'))
    .filter((path) => path !== 'sw.js')
    .sort();
  // The page is kept under the folder's address: some hosts redirect index.html there.
  for (const path of paths) files[path === 'index.html' ? './' : path] = hash(readFileSync(join(dir, path)));
  const list = JSON.stringify(files);
  const source = readFileSync(join(import.meta.dirname, 'sw.js'), 'utf8');
  writeFileSync(join(dir, 'sw.js'), source.replace('__FILES__', () => list).replace('__VERSION__', hash(list)));
}
