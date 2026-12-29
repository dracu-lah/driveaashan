import { For } from 'solid-js';
import { LANGUAGE_NAMES } from '../../src/app/i18n.ts';
import type { PageContext } from './context.ts';
import { link } from './links.ts';
import './header.css';

export function Header(props: { site: PageContext }) {
  return (
    <header class="site-head eave">
      <a class="wordmark" href={link(props.site, 'home')}>
        {props.site.i18n.t('app.name')}
      </a>
      <nav aria-label="Language" class="langs">
        <For each={props.site.langs.filter((lang) => lang !== props.site.lang)}>
          {(lang) => (
            <a href={link(props.site, props.site.page, lang)} lang={lang} hreflang={lang}>
              {LANGUAGE_NAMES[lang]}
            </a>
          )}
        </For>
      </nav>
    </header>
  );
}
