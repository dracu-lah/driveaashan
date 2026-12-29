import { For, Show } from 'solid-js';
import { MENU_IDS } from '../pages.ts';
import type { PageContext } from './context.ts';
import { MvdLink } from './MvdLink.tsx';
import { link } from './links.ts';
import './footer.css';

export function Footer(props: { site: PageContext }) {
  const t = (key: string) => props.site.i18n.t(key);
  return (
    <footer class="site-foot">
      <nav aria-label={t('nav.pages')}>
        <ul>
          <For each={MENU_IDS}>
            {(id) => (
              <li>
                <a href={link(props.site, id)} aria-current={id === props.site.page ? 'page' : undefined}>
                  {t(`nav.${id}`)}
                </a>
              </li>
            )}
          </For>
        </ul>
      </nav>
      <p>
        {t('footer.independent')} <MvdLink />
      </p>
      <Show when={props.site.draft}>
        <p>{t('footer.draft')}</p>
      </Show>
      <p class="small">{t('footer.copyright')}</p>
    </footer>
  );
}
