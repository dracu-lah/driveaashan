import { For, Show } from 'solid-js';
import { Consent } from './Consent.tsx';
import type { PageContext } from './context.ts';

/** About and privacy: a lead, then headed paragraphs. */
export function Plain(props: { site: PageContext; page: 'about' | 'privacy'; sections: string[] }) {
  const t = (key: string) => props.site.i18n.t(key);
  return (
    <article class="band prose">
      <h1>{t(`${props.page}.title`)}</h1>
      <p class="lead">{t(`${props.page}.lead`)}</p>
      <For each={props.sections}>
        {(name) => (
          <section>
            <h2>{t(`${props.page}.${name}_h`)}</h2>
            <p>{t(`${props.page}.${name}_p`)}</p>
          </section>
        )}
      </For>
      <Show when={props.page === 'privacy' && props.site.recording}>
        <section>
          <h2>{t('consent.title')}</h2>
          <Consent site={props.site} />
        </section>
      </Show>
      <Show when={props.page === 'about'}>
        <p class="note">{t('home.made_up')}</p>
      </Show>
    </article>
  );
}
