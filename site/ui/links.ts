import type { Lang } from '../../src/app/i18n.ts';
import { PAGES, type PageId } from '../pages.ts';
import type { PageContext } from './context.ts';

export const link = (site: PageContext, page: PageId, lang: Lang = site.lang) => `${site.root}${lang}/${PAGES[page].slug}`;
export const play = (site: PageContext) => `${site.root}play/`;
export const media = (site: PageContext, file: string) => `${site.root}media/${file}`;
