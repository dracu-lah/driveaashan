import { For } from 'solid-js';
import { createI18n } from '../../src/app/i18n.ts';
import type { PageContext } from './context.ts';
import { link } from './links.ts';

export function Missing(props: { site: PageContext; words: Parameters<typeof createI18n>[1] }) {
  return (
    <main class="band prose">
      <For each={props.site.langs}>
        {(lang) => {
          const i18n = createI18n(lang, props.words);
          return (
            <section lang={lang}>
              <h1>{i18n.t('missing.title')}</h1>
              <p>
                <a href={link(props.site, 'home', lang)}>{i18n.t('missing.home')}</a>
              </p>
            </section>
          );
        }}
      </For>
    </main>
  );
}
