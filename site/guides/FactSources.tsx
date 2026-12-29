import { For, Show } from 'solid-js';
import type { PageContext } from '../ui/context.ts';
import type { Fact } from './guides.ts';
import { SOURCES } from './sources.ts';

/** Under a fact: whether it is settled, where it comes from and when that was last opened. */
export function FactSources(props: { site: PageContext; fact: Fact }) {
  const t = (key: string) => props.site.i18n.t(key);
  return (
    <span class="from">
      <Show when={props.fact.open}>
        <strong>{t('guide.open')}</strong>{' '}
      </Show>
      <For each={props.fact.from}>
        {(id) => (
          <>
            <a href={SOURCES[id].url} rel="noopener" lang="en">
              {SOURCES[id].name}
            </a>
            {'; '}
          </>
        )}
      </For>
      {t('guide.checked')} {SOURCES[props.fact.from[0]].checked}
    </span>
  );
}
