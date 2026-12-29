/**
 * A card with what it is about, and the one line that explains its colour the first
 * time. With children, they stand beside the sign in place of its word and subject.
 */
import type { JSX } from '@solidjs/web';
import { onSettled, Show } from 'solid-js';
import type { CardView } from '../../app/cardDeck.ts';
import type { I18n } from '../../app/i18n.ts';
import { Card } from './Card.tsx';

export function CardLine(props: { i18n: I18n; card: CardView; children?: JSX.Element }) {
  let line!: HTMLDivElement;
  // A first line is spent only once it has been on screen, not merely drawn below the fold.
  onSettled(() => {
    const shown = props.card.onShown;
    if (!shown) return;
    const watcher = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.intersectionRatio >= 0.9)) return;
        watcher.disconnect();
        shown();
      },
      { threshold: 0.9 },
    );
    watcher.observe(line);
    return () => watcher.disconnect();
  });

  return (
    <div class={['card-line', { merged: Boolean(props.children) }]} ref={(element) => (line = element)}>
      <Card color={props.card.color} word={props.i18n.t(props.card.word)} />
      <Show when={props.children} fallback={<span class="about">{props.i18n.t(props.card.about)}</span>}>
        {props.children}
      </Show>
      <Show when={props.card.first}>
        <p class="first">{props.i18n.t(props.card.first!)}</p>
      </Show>
    </div>
  );
}
