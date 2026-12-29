import { For } from 'solid-js';
import { LANGUAGE_NAMES } from '../../src/app/i18n.ts';
import { LinkButton } from '../../src/ui/parts/LinkButton.tsx';
import type { PageContext } from './context.ts';
import { link, media } from './links.ts';
import './chooser.css';

/** The address without a language: two plain links, and no guess from place or phone. */
export function Chooser(props: { site: PageContext }) {
  return (
    <main class="chooser">
      <picture>
        <source media="(min-width: 700px)" srcset={media(props.site, 'hero-wide.webp')} />
        <img src={media(props.site, 'hero-tall.webp')} width="780" height="1120" alt="" />
      </picture>
      <div class="sheet">
        <h1>{props.site.i18n.t('app.name')}</h1>
        <nav aria-label="Language">
          <For each={props.site.langs}>
            {(lang) => (
              <LinkButton href={link(props.site, 'home', lang)} primary={lang === 'en'}>
                <span lang={lang}>{LANGUAGE_NAMES[lang]}</span>
              </LinkButton>
            )}
          </For>
        </nav>
      </div>
    </main>
  );
}
