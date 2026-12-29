/** The same question on a page. It stays hidden until `site/client.ts` finds it may be shown. */
import type { PageContext } from './context.ts';

export function Consent(props: { site: PageContext; ask?: boolean }) {
  const t = (key: string) => props.site.i18n.t(key);
  return (
    <div class="consent" role="group" aria-label={t('consent.title')} data-consent={props.ask ? 'ask' : 'choice'} hidden>
      <p>{t('consent.ask')}</p>
      <div class="consent-answers">
        <button type="button" class="btn" data-answer="yes">
          <span>{t('consent.yes')}</span>
        </button>
        <button type="button" class="btn" data-answer="no">
          <span>{t('consent.no')}</span>
        </button>
      </div>
    </div>
  );
}
