import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'vite';
import { describe, expect, it } from 'vitest';

const FOLDER = 'sounds-private';
const DUMMY = join(FOLDER, 'zz-build-test.mp3');
const MARK = 'PRIVATE-CLIP-MARKER';

const files = (dir: string) =>
  readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));

/**
 * `build:release` is the same two configurations. The website and its recording
 * script take the game from the first build's folder and nothing else.
 */
describe('private sounds', () => {
  it('are in neither the game build nor the website build', async () => {
    const made = !existsSync(FOLDER);
    mkdirSync(FOLDER, { recursive: true });
    writeFileSync(DUMMY, MARK);
    const out = mkdtempSync(join(tmpdir(), 'vd-build-'));
    // Vitest sets `test`, which would make these development builds.
    const before = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      for (const [name, configFile] of [['game', 'vite.config.ts'], ['site', 'site/vite.config.ts']]) {
        const outDir = join(out, name);
        await build({ configFile, mode: 'production', logLevel: 'silent', build: { outDir, emptyOutDir: true } });
        const built = files(outDir);
        expect(built.length).toBeGreaterThan(0);
        expect(built.filter((file) => /zz-build-test|sounds-private/.test(file))).toEqual([]);
        const holding = built.filter((file) => {
          const text = readFileSync(file, 'utf8');
          return text.includes(MARK) || text.includes('sounds-private/');
        });
        expect(holding).toEqual([]);
      }
      expect(readFileSync('.gitignore', 'utf8')).toMatch(/^sounds-private\/\*$/m);
      for (const script of ['tools/site/build.ts', 'tools/site/record.ts']) {
        expect(readFileSync(script, 'utf8')).not.toContain(FOLDER);
      }
    } finally {
      process.env.NODE_ENV = before;
      rmSync(DUMMY);
      if (made) rmdirSync(FOLDER);
      rmSync(out, { recursive: true, force: true });
    }
  }, 120_000);
});
