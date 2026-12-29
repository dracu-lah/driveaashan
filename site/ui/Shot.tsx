import type { PageContext } from './context.ts';
import { media } from './links.ts';

/** A still of the game: the sideways frame on wide screens, the upright one on phones. */
export function Shot(props: { site: PageContext; name: string; alt: string; height: number }) {
  return (
    <picture>
      <source media="(min-width: 700px)" srcset={media(props.site, `${props.name}.webp`)} width="1280" height="592" />
      <img class="shot" src={media(props.site, `${props.name}-tall.webp`)} width="780" height={props.height} loading="lazy" alt={props.alt} />
    </picture>
  );
}
