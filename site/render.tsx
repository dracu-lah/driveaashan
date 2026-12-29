/** Turns a page into HTML at build time. Nothing here runs in the browser. */
import { renderToString, type JSX } from '@solidjs/web';
import type { Lang, Lines } from '../src/app/i18n.ts';
import { GuideHub } from './guides/GuideHub.tsx';
import { GuidePage } from './guides/GuidePage.tsx';
import { GUIDE_IDS, type GuideId } from './guides/guides.ts';
import type { PageId } from './pages.ts';
import { Before } from './ui/Before.tsx';
import { Chooser } from './ui/Chooser.tsx';
import type { PageContext } from './ui/context.ts';
import { Corrections } from './ui/Corrections.tsx';
import { Credits } from './ui/Credits.tsx';
import { Frame } from './ui/Frame.tsx';
import { Home } from './ui/Home.tsx';
import { Missing } from './ui/Missing.tsx';
import { Plain } from './ui/Plain.tsx';

const BODIES: Record<PageId, (site: PageContext) => JSX.Element> = {
  home: (site) => <Home site={site} />,
  before: (site) => <Before site={site} />,
  guides: (site) => <GuideHub site={site} />,
  ...(Object.fromEntries(GUIDE_IDS.map((id) => [id, (site: PageContext) => <GuidePage site={site} page={id} />])) as Record<
    GuideId,
    (site: PageContext) => JSX.Element
  >),
  about: (site) => <Plain site={site} page="about" sections={['who', 'is', 'checked', 'next']} />,
  corrections: (site) => <Corrections site={site} />,
  privacy: (site) => <Plain site={site} page="privacy" sections={['stored', 'offline', 'sent', 'never', 'remove']} />,
  credits: (site) => <Credits site={site} />,
};

export const renderPage = (site: PageContext): string => renderToString(() => <Frame site={site}>{BODIES[site.page](site)}</Frame>);

export const renderChooser = (site: PageContext): string => renderToString(() => <Chooser site={site} />);

export const renderMissing = (site: PageContext, words: Record<Lang, Lines>): string =>
  renderToString(() => <Missing site={site} words={words} />);
