import { For } from 'solid-js';
import type { PageContext } from '../ui/context.ts';
import { media } from '../ui/links.ts';

/** The signs `src/render/road/signs.ts` draws, filmed by `npm run record`. */
const SIGNS = ['bendRight', 'bendLeft', 'hump', 'school', 'narrow', 'limit25', 'parking', 'horn'];

export function Signs(props: { site: PageContext }) {
  const t = (key: string) => props.site.i18n.t(key);
  return (
    <section>
      <h2>{t('guide.signs_h')}</h2>
      <p>{t('guide.signs_p')}</p>
      <ul class="signs">
        <For each={SIGNS}>
          {(name) => (
            <li>
              <img src={media(props.site, `sign-${name}.webp`)} width="200" height="360" loading="lazy" alt="" />
              {t(`sign.${name}`)}
            </li>
          )}
        </For>
      </ul>
    </section>
  );
}
