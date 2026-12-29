/** What every page is drawn from. */
import type { I18n, Lang } from '../../src/app/i18n.ts';
import type { PageId } from '../pages.ts';

export interface Credit {
  attribution: string;
  licence: string;
  licenceUrl: string;
  source: string;
}

export interface PageContext {
  lang: Lang;
  page: PageId;
  i18n: I18n;
  /** Languages that are being built, so no link leads to a page that is not there. */
  langs: readonly Lang[];
  /** Path from this page back to the site's root. */
  root: string;
  contact: string;
  draft: boolean;
  credits: Credit[];
  /** The build has Clarity, so the pages ask before recording. */
  recording: boolean;
}
