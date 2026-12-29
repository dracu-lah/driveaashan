import { For, Show } from 'solid-js';
import type { PageContext } from './context.ts';
import { media, play } from './links.ts';
import './ways.css';

/** Picture name, words key and, where an address reaches it, the query that opens it. */
const WAYS: [picture: string, key: string, query?: string][] = [
  ['map', 'map', ''],
  ['parking', 'parking'],
  ['busy', 'busy'],
  ['stop', 'stop'],
  ['scooter', 'two', '?ride=scooter'],
  ['questions', 'questions', '?screen=quiz'],
];

/** One upright picture of each thing to do. */
export function Ways(props: { site: PageContext }) {
  const t = (key: string) => props.site.i18n.t(key);
  return (
    <section class="band ways">
      <h2>{t('home.ways_h')}</h2>
      <ul>
        <For each={WAYS}>
          {([picture, key, query]) => (
            <li>
              <img src={media(props.site, `game-${picture}.webp`)} width="540" height="969" loading="lazy" alt="" />
              <h3>{t(`home.${key}`)}</h3>
              <p>{t(`home.${key}_p`)}</p>
              <Show when={query !== undefined}>
                <a href={`${play(props.site)}${query}`} aria-label={`${t('home.open')}: ${t(`home.${key}`)}`}>
                  {t('home.open')}
                </a>
              </Show>
            </li>
          )}
        </For>
      </ul>
    </section>
  );
}
