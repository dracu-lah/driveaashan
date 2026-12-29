/**
 * Writes the website to dist-site/, with the built game under play/.
 *
 *   npm run build            game, then site
 *   ... build.ts --release   leaves out a language whose words are not approved
 *   ... build.ts --beta      says on every page that it is an unchecked test version, and noindex
 *
 * SITE_URL sets the public address (site/settings.ts). VISITOR_COUNT_TOKEN turns the visitor
 * count on, CLARITY_ID the recording a visitor may say yes to.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { build, createServer } from 'vite';
import { createI18n, LANGS, type Lang } from '../../src/app/i18n.ts';
import { PAGE_IDS, PAGES, type PageId } from '../../site/pages.ts';
import { SITE } from '../../site/settings.ts';
import type { PageContext } from '../../site/ui/context.ts';
import { readTexts } from '../text/check.ts';
import { readCredits } from './credits.ts';
import { structured } from './data.ts';
import { escape, headTags, type Head } from './head.ts';
import { headersFile } from './headers.ts';
import { siteLines } from './text.ts';
import { clarityId, countToken } from './visitors.ts';

const root = resolve(import.meta.dirname, '../..');
process.chdir(root);
const out = join(root, 'dist-site');
const release = process.argv.includes('--release');
const beta = process.argv.includes('--beta');
const base = new URL(SITE.url.endsWith('/') ? SITE.url : `${SITE.url}/`).href;

if (!existsSync('dist/index.html')) throw new Error('Build the game first: npm run build');

const counting = countToken() !== '';
const recording = clarityId() !== '';
const words = siteLines(counting, recording);
const approved = (lang: Lang) => Object.values(readTexts('site/text').texts[lang]).every((line) => line.approved);
// English may go out first; Malayalam that nobody approved is not published.
const langs = release ? LANGS.filter((lang) => lang === 'en' || approved(lang)) : LANGS;
const media = JSON.parse(readFileSync('site/media/media.json', 'utf8')) as { recorded: string; seconds: Record<string, number> };
const credits = readCredits();

await build({ configFile: 'site/vite.config.ts', logLevel: 'error' });
const manifest = JSON.parse(readFileSync(join(out, '.vite/manifest.json'), 'utf8')) as Record<string, { file: string; css?: string[] }>;
const entry = manifest['client.ts'];
const styles = (entry.css ?? []).map((file) => readFileSync(join(out, file), 'utf8')).join('');

const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'warn' });
const { renderPage, renderChooser, renderMissing } = (await server.ssrLoadModule('/site/render.tsx')) as typeof import('../../site/render.tsx');

function context(lang: Lang, page: PageId, up: string): PageContext {
  return {
    lang,
    page,
    i18n: createI18n(lang, words),
    langs,
    root: up,
    contact: SITE.contact,
    draft: lang === 'ml' && !approved(lang),
    credits,
    recording,
  };
}

function write(path: string, text: string): void {
  mkdirSync(dirname(join(out, path)), { recursive: true });
  writeFileSync(join(out, path), text);
}

const betaNote = beta
  ? `<div class="beta-note" role="note">${LANGS.map((lang) => `<p lang="${lang}">${escape(createI18n(lang, words).t('beta.notice'))}</p>`).join('')}</div>\n`
  : '';

/** Styles go inside the page, so the first view waits for one file and the fonts. */
function document(path: string, lang: Lang, up: string, head: Head, body: string): void {
  const fonts = lang === 'ml' ? ['baloo-latin', 'baloo-malayalam'] : ['baloo-latin'];
  write(
    path,
    `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#fff9ec">
<link rel="icon" href="data:,">
${headTags(beta ? { ...head, noindex: true } : head)}
${fonts.map((name) => `<link rel="preload" href="${up}fonts/${name}.woff2" as="font" type="font/woff2" crossorigin>`).join('\n')}
<style>${styles.replace(/url\((["']?)\/fonts\//g, `url($1${up}fonts/`)}</style>
<script type="module" src="${up}${entry.file}"></script>
</head>
<body class="vd-ui">
${betaNote}${body}
</body>
</html>
`,
  );
}

const address = (lang: Lang, page: PageId) => `${base}${lang}/${PAGES[page].slug}`;

for (const lang of langs) {
  for (const page of PAGE_IDS) {
    const slug = PAGES[page].slug;
    const up = '../'.repeat(slug.split('/').length);
    const site = context(lang, page, up);
    const t = (key: string) => site.i18n.t(key);
    const url = address(lang, page);
    const alternates: [string, string][] = [
      ...langs.map((other): [string, string] => [other, address(other, page)]),
      ['x-default', page === 'home' ? base : address('en', page)],
    ];
    document(
      `${lang}/${slug}index.html`,
      lang,
      up,
      {
        title: t(`${PAGES[page].key}.title`),
        description: t(`${PAGES[page].key}.desc`),
        url,
        alternates,
        share: { lang, image: `${base}media/share-${lang}.jpg`, alt: t('home.hero_alt'), site: t('app.name') },
        data: structured({ page, i18n: site.i18n, url, base, ...media }),
      },
      renderPage(site),
    );
  }
}

const chooser = context('en', 'home', './');
document(
  'index.html',
  'en',
  './',
  {
    title: chooser.i18n.t('choose.title'),
    description: chooser.i18n.t('choose.desc'),
    url: base,
    alternates: [...langs.map((l): [string, string] => [l, address(l, 'home')]), ['x-default', base]],
    share: { lang: 'en', image: `${base}media/share-en.jpg`, alt: chooser.i18n.t('home.hero_alt'), site: chooser.i18n.t('app.name') },
    data: [{ '@type': 'WebSite', name: 'DriveAashan', url: base }],
  },
  renderChooser(chooser),
);

// A missing page can be served at any depth, so its links start at the site's root.
const top = new URL(base).pathname;
const missing = context('en', 'home', top);
document('404.html', 'en', top, { title: missing.i18n.t('missing.title'), description: missing.i18n.t('missing.title') }, renderMissing(missing, words));
await server.close();

const listed = [
  { url: base, changed: PAGES.home.changed },
  ...langs.flatMap((lang) => PAGE_IDS.map((page) => ({ url: address(lang, page), changed: PAGES[page].changed }))),
];
write(
  'sitemap.xml',
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${listed.map((p) => `<url><loc>${p.url}</loc><lastmod>${p.changed}</lastmod></url>`).join('\n')}
</urlset>
`,
);
write('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${base}sitemap.xml\n`);
const english = createI18n('en', words);
write(
  'llms.txt',
  `# DriveAashan

${english.t('footer.independent')} https://mvd.kerala.gov.in/

${PAGE_IDS.map((page) => `- [${english.t(`${PAGES[page].key}.title`)}](${address('en', page)})`).join('\n')}
`,
);
write('_headers', headersFile(beta, counting, recording));

// The styles are inside the pages, so their file is not served.
for (const file of entry.css ?? []) rmSync(join(out, file));
rmSync(join(out, '.vite'), { recursive: true });
cpSync('public/fonts', join(out, 'fonts'), { recursive: true });
cpSync('site/media', join(out, 'media'), { recursive: true, filter: (path) => !path.endsWith('media.json') });
cpSync('dist', join(out, 'play'), { recursive: true });
