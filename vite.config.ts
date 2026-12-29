import { existsSync, readdirSync, readFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import solid from '@solidjs/vite-plugin';
import { defineConfig } from 'vitest/config';
import { hasRecordings } from './tools/audio/recordings.ts';
import { checkLevels } from './tools/content/check.ts';
import { checkQuestions, readQuestionData } from './tools/content/questions.ts';
import { pwa } from './tools/pwa/plugin.ts';
import { clarityId, countToken } from './tools/site/visitors.ts';
import { checkText, readTexts } from './tools/text/check.ts';

/** Fails the build on bad text; `--mode release` also refuses unapproved lines. */
function textCheck(release: boolean): Plugin {
  return {
    name: 'text-check',
    apply: 'build',
    buildStart() {
      const { texts, problems } = readTexts();
      problems.push(...checkText(texts, { release }));
      if (problems.length) this.error(`${problems.length} text problems:\n${problems.join('\n')}`);
    },
  };
}

/** Fails the build on a bad question; `--mode release` also refuses unapproved and unverified ones. */
function questionCheck(release: boolean): Plugin {
  return {
    name: 'question-check',
    apply: 'build',
    buildStart() {
      const problems = checkQuestions(readQuestionData(), { release });
      if (problems.length) this.error(`${problems.length} question problems:\n${problems.join('\n')}`);
    },
  };
}

/** Fails the build on a level file that the game could not run as written. */
function levelCheck(): Plugin {
  return {
    name: 'level-check',
    apply: 'build',
    buildStart() {
      const problems = checkLevels();
      if (problems.length) this.error(`${problems.length} level problems:\n${problems.join('\n')}`);
    },
  };
}

/**
 * Puts our terms and the asset credits beside the package list that `build.license` writes,
 * all under `licences/`, for the about screens. The dev server answers from the same files.
 */
function notices(): Plugin {
  const files = ['LICENSE', 'NOTICE.md', 'TRADEMARKS.md', 'ASSET-LICENSES.csv'];
  const all = () => [...files, ...readdirSync('LICENSES').map((name) => `LICENSES/${name}`)];
  return {
    name: 'notices',
    configureServer(server) {
      server.middlewares.use('/licences', (request, response, next) => {
        const file = request.url!.slice(1).split('?')[0];
        if (!all().includes(file)) return next();
        response.end(readFileSync(file));
      });
    },
    generateBundle() {
      for (const file of all()) {
        this.emitFile({ type: 'asset', fileName: `licences/${file}`, source: readFileSync(file) });
      }
    },
  };
}

/** Lists the owner's clips in `sounds-private/`. The dev server only: no build and no preview. */
function privateSounds(): Plugin {
  return {
    name: 'private-sounds',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/sounds-private/index.json', (_request, response) => {
        const folder = `${server.config.root}/sounds-private`;
        response.setHeader('Content-Type', 'application/json');
        response.end(JSON.stringify(existsSync(folder) ? readdirSync(folder) : []));
      });
    },
  };
}

export default defineConfig(({ mode }) => ({
  // The website serves the game from a folder of its own (play/).
  base: './',
  define: {
    VOICE_RECORDED: JSON.stringify(hasRecordings()),
    VISITOR_COUNT_TOKEN: JSON.stringify(countToken()),
    CLARITY_ID: JSON.stringify(clarityId()),
  },
  plugins: [solid(), textCheck(mode === 'release'), questionCheck(mode === 'release'), levelCheck(), notices(), privateSounds(), pwa()],
  build: { license: { fileName: 'licences/packages.json' } },
  test: {
    environment: 'node',
    // Drives are simulated step by step, so a busy computer needs far more than the default 5 s.
    testTimeout: 120_000,
    // Several worktrees test at the same time on one computer.
    maxWorkers: 5,
    include: ['tests/**/*.test.ts'],
  },
}));
