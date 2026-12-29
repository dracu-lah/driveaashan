import { For } from 'solid-js';
import type { PageContext } from '../ui/context.ts';
import { link } from '../ui/links.ts';
import { MvdLink } from '../ui/MvdLink.tsx';
import type { GuideId } from './guides.ts';

const GROUPS: [string, GuideId[]][] = [
  ['guides.india_h', ['guideLearner', 'guideClasses', 'guideDocuments', 'guideTest', 'guideSigns']],
  ['guides.kerala_h', ['keralaLicence', 'keralaFees', 'keralaTest']],
];

export function GuideHub(props: { site: PageContext }) {
  const t = (key: string) => props.site.i18n.t(key);
  return (
    <article class="band prose guide">
      <h1>{t('guides.h1')}</h1>
      <p class="lead">{t('guides.lead')}</p>
      <p class="callout">
        {t('footer.independent')} <MvdLink />
        <br />
        {t('guide.unreviewed')}
      </p>
      <For each={GROUPS}>
        {([title, ids]) => (
          <section>
            <h2>{t(title)}</h2>
            <ul>
              <For each={ids}>
                {(id) => (
                  <li>
                    <a href={link(props.site, id)}>{t(`${id}.h1`)}</a>. {t(`${id}.desc`)}
                  </li>
                )}
              </For>
            </ul>
          </section>
        )}
      </For>
    </article>
  );
}
