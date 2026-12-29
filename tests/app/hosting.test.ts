import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SITE } from '../../site/settings.ts';
import { headersFile, POLICY } from '../../tools/site/headers.ts';

/** Whole-line comments only, which is all the file has. */
const config = JSON.parse(readFileSync('wrangler.jsonc', 'utf8').replace(/^\s*\/\/.*$/gm, ''));

describe('hosting', () => {
  it('serves the built folder at the address the pages name', () => {
    expect(config.assets.directory).toBe('./dist-site');
    expect(config.routes).toEqual([{ pattern: new URL(SITE.url).host, custom_domain: true }]);
  });

  it('keeps to what Cloudflare reads in a _headers file', () => {
    const file = headersFile(true);
    expect(file.split('\n').filter((line) => line.startsWith('/')).length).toBeLessThanOrEqual(100);
    for (const line of file.split('\n')) expect(line.length).toBeLessThanOrEqual(2000);
    expect(POLICY).not.toContain('unsafe-eval');
  });

  it('asks search engines to stay away from a test build only', () => {
    expect(headersFile(true)).toContain('X-Robots-Tag: noindex');
    expect(headersFile(false)).not.toContain('X-Robots-Tag');
  });
});
