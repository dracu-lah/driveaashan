import { For, Show } from 'solid-js';
import { MarkTag } from '../../src/ui/parts/MarkTag.tsx';
import { LinkButton } from '../../src/ui/parts/LinkButton.tsx';
import type { PageContext } from './context.ts';
import { MvdLink } from './MvdLink.tsx';
import { link, play } from './links.ts';

/** Section title, then its lines. The title's mark says whether they are law or advice. */
const SECTIONS: [string, string[]][] = [
  ['before.seat_h', ['before.seat_1', 'before.seat_2', 'before.seat_3']],
  ['before.move_h', ['before.move_1', 'before.move_2', 'before.move_3', 'drill.clutch_up_slowly', 'drill.real_bite']],
  ['before.hump_h', ['before.hump_1']],
  ['before.narrow_h', ['before.narrow_1', 'before.narrow_2', 'bend.downhill_waits']],
  ['before.bend_h', ['before.bend_1', 'bend.slow_on_straight', 'bend.keep_left', 'bend.one_horn', 'bend.silence_tells_nothing', 'bend.mirror_warns']],
  ['before.park_h', ['before.park_1']],
  ['before.bike_h', ['before.bike_1', 'before.bike_2']],
];

export function Before(props: { site: PageContext }) {
  const t = (key: string) => props.site.i18n.t(key);
  return (
    <article class="band prose">
      <h1>{t('before.h1')}</h1>
      <p class="lead">{t('before.lead')}</p>
      <p class="callout">{t('before.licence')}</p>
      <For each={SECTIONS}>
        {([title, lines]) => (
          <section>
            <h2>
              {t(title)}
              <MarkTag i18n={props.site.i18n} textKey={title} />
            </h2>
            <ul>
              <For each={lines}>{(key) => <li>{t(key)}</li>}</For>
            </ul>
            <Show when={title === 'before.bend_h'}>
              <LinkButton href={play(props.site)} primary>
                {t('home.play')}
              </LinkButton>
            </Show>
          </section>
        )}
      </For>
      <p>
        {t('before.guides')} <a href={link(props.site, 'guides')}>{t('nav.guides')}</a>
      </p>
      <h2>{t('before.real_h')}</h2>
      <p>{t('home.cannot_p')}</p>
      <p>
        {t('before.law')} <MvdLink />
      </p>
    </article>
  );
}
