import { Show } from 'solid-js';
import type { PageContext } from './context.ts';

export function Corrections(props: { site: PageContext }) {
  const t = (key: string) => props.site.i18n.t(key);
  return (
    <article class="band prose">
      <h1>{t('corrections.title')}</h1>
      <p class="lead">{t('corrections.lead')}</p>
      <h2>{t('corrections.report_h')}</h2>
      <Show when={props.site.contact} fallback={<p>{t('corrections.no_contact')}</p>}>
        <p>
          {t('corrections.contact')} <a href={`mailto:${props.site.contact}`}>{props.site.contact}</a>
        </p>
      </Show>
      <h2>{t('corrections.log_h')}</h2>
      <p>{t('corrections.log_none')}</p>
    </article>
  );
}
