/** Structured data: only what the page itself shows. */
import type { I18n } from '../../src/app/i18n.ts';
import { GUIDE_IDS } from '../../site/guides/guides.ts';
import { PAGES, type PageId } from '../../site/pages.ts';

interface DataFor {
  page: PageId;
  i18n: I18n;
  url: string;
  base: string;
  recorded: string;
  /** Length of each recording, by name. */
  seconds: Record<string, number>;
}

const breadcrumbs = (trail: string[][]) => ({
  '@type': 'BreadcrumbList',
  itemListElement: trail.map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })),
});

export function structured({ page, i18n, url, base, recorded, seconds }: DataFor): object[] {
  const t = (key: string) => i18n.t(key);
  const name = t('app.name');
  if (page === 'home') {
    return [
      { '@type': 'WebSite', name: 'DriveAashan', url: base },
      {
        '@type': ['VideoGame', 'SoftwareApplication'],
        name,
        url,
        description: t('home.desc'),
        applicationCategory: 'GameApplication',
        operatingSystem: 'Web browser',
        inLanguage: ['en', 'ml'],
        offers: { '@type': 'Offer', price: 0, priceCurrency: 'INR' },
      },
      ...[
        { file: 'bend', caption: 'home.video_caption', alt: 'home.video_alt' },
        { file: 'hill', caption: 'home.hill_caption', alt: 'home.hill_alt' },
        { file: 'town', caption: 'home.town_caption', alt: 'home.town_alt' },
      ].map(({ file, caption, alt }) => ({
        '@type': 'VideoObject',
        name: t(caption),
        description: t(alt),
        thumbnailUrl: `${base}media/${file}.webp`,
        contentUrl: `${base}media/${file}.mp4`,
        uploadDate: recorded,
        duration: `PT${seconds[file]}S`,
      })),
    ];
  }
  const home = `${base}${i18n.lang}/`;
  if (page === 'before' || page === 'guides') {
    return [breadcrumbs([[name, home], [t(`${page}.h1`), url]])];
  }
  if ((GUIDE_IDS as PageId[]).includes(page)) {
    const project = { '@type': 'Organization', name: 'DriveAashan', url: base };
    return [
      breadcrumbs([[name, home], [t('nav.guides'), `${home}${PAGES.guides.slug}`], [t(`${page}.h1`), url]]),
      {
        '@type': 'Article',
        headline: t(`${page}.h1`),
        dateModified: PAGES[page].changed,
        inLanguage: i18n.lang,
        author: project,
        publisher: project,
        mainEntityOfPage: url,
      },
    ];
  }
  if (page === 'about') return [{ '@type': 'Organization', name: 'DriveAashan', url: base }];
  return [];
}
