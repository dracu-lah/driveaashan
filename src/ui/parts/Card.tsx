import type { CardColor } from '../../sim/cards.ts';
import './card.css';

/** One shape for each colour, so colour sight is not needed. Drawn in a 48 by 48 box. */
const SHAPES: Record<CardColor, string> = {
  yellow: 'M24 4 46 44H2Z',
  red: 'M15 3h18l12 12v18L33 45H15L3 33V15Z',
  green: 'M24 3a21 21 0 1 1 0 42 21 21 0 0 1 0-42Z',
  blue: 'M24 3 43 10v14c0 11-8 18-19 21C13 42 5 35 5 24V10Z',
};

/** What stands in the shape: a leaf, an umbrella. */
const MARKS: Partial<Record<CardColor, string>> = {
  green: 'M15 33c0-13 8-18 19-18 0 13-7 19-16 17l-4 4Z',
  blue: 'M12 23a12 11 0 0 1 24 0H25v9a4 4 0 0 1-8 0h3a1 1 0 0 0 2 0v-9Z',
};

export function Card(props: { color: CardColor; word: string }) {
  return (
    <span class={['card', `card-${props.color}`]}>
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <path class="shape" d={SHAPES[props.color]} />
        <path class="inside" d={MARKS[props.color] ?? ''} />
      </svg>
      <span>{props.word}</span>
    </span>
  );
}
