/** Title, description, language links, share tags and structured data of one page. */
import type { Lang } from '../../src/app/i18n.ts';

export const escape = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');

export interface Head {
  title: string;
  description: string;
  /** Absent for a page that should not be listed. */
  url?: string;
  /** Set on a test build: the page keeps its address but asks not to be listed. */
  noindex?: boolean;
  /** Language, or `x-default`, to the address of this page in it. */
  alternates?: [string, string][];
  share?: { lang: Lang; image: string; alt: string; site: string };
  data?: object[];
}

export function headTags(head: Head): string {
  const tags = [`<title>${escape(head.title)}</title>`, `<meta name="description" content="${escape(head.description)}">`];
  if (!head.url || head.noindex) tags.push('<meta name="robots" content="noindex">');
  if (head.url) tags.push(`<link rel="canonical" href="${head.url}">`);
  for (const [lang, url] of head.alternates ?? []) tags.push(`<link rel="alternate" hreflang="${lang}" href="${url}">`);
  if (head.share && head.url) {
    const { share } = head;
    const og: [string, string][] = [
      ['og:type', 'website'],
      ['og:site_name', share.site],
      ['og:title', head.title],
      ['og:description', head.description],
      ['og:url', head.url],
      ['og:locale', `${share.lang}_IN`],
      ['og:image', share.image],
      ['og:image:width', '1200'],
      ['og:image:height', '630'],
      ['og:image:alt', share.alt],
    ];
    tags.push(...og.map(([name, value]) => `<meta property="${name}" content="${escape(value)}">`));
    tags.push('<meta name="twitter:card" content="summary_large_image">');
  }
  if (head.data?.length) {
    const graph = JSON.stringify({ '@context': 'https://schema.org', '@graph': head.data }).replaceAll('<', '\\u003c');
    tags.push(`<script type="application/ld+json">${graph}</script>`);
  }
  return tags.join('\n');
}
