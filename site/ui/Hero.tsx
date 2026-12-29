import { LinkButton } from '../../src/ui/parts/LinkButton.tsx';
import type { PageContext } from './context.ts';
import { media, play } from './links.ts';
import './hero.css';

/** The game fills the screen and a sheet lies at its foot, like the game's own first screen. */
export function Hero(props: { site: PageContext }) {
  const t = (key: string) => props.site.i18n.t(key);
  return (
    <div class="hero">
      <picture>
        <source media="(min-width: 700px)" srcset={media(props.site, 'hero-wide.webp')} width="1600" height="778" />
        <img src={media(props.site, 'hero-tall.webp')} width="780" height="439" fetchpriority="high" alt={t('home.hero_alt')} />
      </picture>
      <div class="sheet">
        <h1>{t('home.h1')}</h1>
        <p>{t('home.lead')}</p>
        <LinkButton href={play(props.site)} primary class="play">
          {t('home.play')}
        </LinkButton>
        <p class="limit">{t('title.limits')}</p>
      </div>
    </div>
  );
}
