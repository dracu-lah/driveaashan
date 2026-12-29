import { For, Show } from 'solid-js';
import { COMING, DRIVABLE, vehicleNames } from '../vehicles.ts';
import type { PageContext } from './context.ts';
import { media, play } from './links.ts';
import './vehicles.css';

/** The game's own models of what can be driven, and in words what cannot yet. */
export function Vehicles(props: { site: PageContext }) {
  const t = (key: string, params?: Record<string, string>) => props.site.i18n.t(key, params);
  return (
    <section class="band prose vehicles">
      <h2>{t('home.now_h')}</h2>
      <p>{t('home.now_p')}</p>
      <ul>
        <For each={DRIVABLE}>
          {(id) => (
            <li>
              <img src={media(props.site, `model-${id === 'car' ? 'player' : id}.webp`)} width="480" height="360" loading="lazy" alt="" />
              <a class="more" href={id === 'car' ? play(props.site) : `${play(props.site)}?ride=${id}`}>
                {t(`home.${id}`)}
              </a>
            </li>
          )}
        </For>
      </ul>
      <Show when={COMING.length}>
        <p>{t('home.coming', { list: vehicleNames(props.site.i18n, COMING) })}</p>
      </Show>
    </section>
  );
}
