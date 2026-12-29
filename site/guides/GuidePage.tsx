import { For, Show } from 'solid-js';
import { LinkButton } from '../../src/ui/parts/LinkButton.tsx';
import type { PageContext } from '../ui/context.ts';
import { link, play } from '../ui/links.ts';
import { MvdLink } from '../ui/MvdLink.tsx';
import { COMING, DRIVABLE, vehicleNames } from '../vehicles.ts';
import { FactList } from './FactList.tsx';
import { FactTable } from './FactTable.tsx';
import { GUIDES, type Guide, type GuideId } from './guides.ts';
import { Signs } from './Signs.tsx';
import { SOURCES, type Source } from './sources.ts';

/** One guide: what it is not, its facts, each with its source, and the way to the game. */
export function GuidePage(props: { site: PageContext; page: GuideId }) {
  const t = (key: string) => props.site.i18n.t(key);
  const guide = (): Guide => GUIDES[props.page];
  const used = () => guide().sections.flatMap((section) => section.facts.flatMap((fact) => fact.from));
  return (
    <article class="band prose guide">
      <nav class="trail" aria-label={t('guide.trail')}>
        <a href={link(props.site, 'home')}>{t('nav.home')}</a> / <a href={link(props.site, 'guides')}>{t('nav.guides')}</a>
      </nav>
      <h1>{t(`${props.page}.h1`)}</h1>
      <p class="lead">{t(`${props.page}.lead`)}</p>
      <p class="callout">
        {t('footer.independent')} <MvdLink />
        <br />
        {t('guide.unreviewed')}
      </p>
      <Show when={used().some((id) => (SOURCES[id] as Source).old)}>
        <p class="note">{t('guide.old_copy')}</p>
      </Show>
      <Show when={props.page === 'guideSigns'}>
        <Signs site={props.site} />
      </Show>
      <For each={guide().sections}>
        {(section) => (
          <section>
            <h2>{t(section.title)}</h2>
            <Show when={section.table} fallback={<FactList site={props.site} facts={section.facts} />}>
              <FactTable site={props.site} title={section.title} facts={section.facts} />
            </Show>
          </section>
        )}
      </For>
      <Show when={guide().play}>
        {(line) => (
          <section>
            <h2>{t('guide.play_h')}</h2>
            <p>{props.site.i18n.t(line(), { now: vehicleNames(props.site.i18n, DRIVABLE), later: vehicleNames(props.site.i18n, COMING) })}</p>
            <LinkButton href={play(props.site)} primary>
              {t('home.play')}
            </LinkButton>
          </section>
        )}
      </Show>
      <h2>{t('guide.more_h')}</h2>
      <ul>
        <For each={guide().related}>
          {(id) => (
            <li>
              <a href={link(props.site, id)}>{t(`${id}.h1`)}</a>
            </li>
          )}
        </For>
      </ul>
      <p>
        <a href={link(props.site, 'corrections')}>{t('corrections.report_h')}</a>
      </p>
    </article>
  );
}
