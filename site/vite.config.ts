/** The site's own build: one small script and one style sheet. `tools/site/build.ts` writes the pages. */
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { clarityId, countToken } from '../tools/site/visitors.ts';

export default defineConfig({
  root: resolve(import.meta.dirname),
  base: './',
  publicDir: false,
  define: { VISITOR_COUNT_TOKEN: JSON.stringify(countToken()), CLARITY_ID: JSON.stringify(clarityId()) },
  build: {
    outDir: resolve(import.meta.dirname, '../dist-site'),
    emptyOutDir: true,
    manifest: true,
    rolldownOptions: { input: resolve(import.meta.dirname, 'client.ts') },
  },
});
