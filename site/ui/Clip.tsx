import type { PageContext } from './context.ts';
import { media } from './links.ts';
import './clip.css';

/** A still picture that becomes the recording where the phone and the reader allow it (`client.ts`). */
export function Clip(props: { site: PageContext; name: string; alt: string; caption: string }) {
  const t = (key: string) => props.site.i18n.t(key);
  return (
    <figure class="clip">
      <div class="clip-frame" data-clip={media(props.site, props.name)} data-play={t('home.video_play')} data-pause={t('home.video_pause')}>
        <img src={media(props.site, `${props.name}.webp`)} width="768" height="354" loading="lazy" alt={t(props.alt)} />
      </div>
      <figcaption>{t(props.caption)}</figcaption>
    </figure>
  );
}
