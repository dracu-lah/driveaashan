/** Deals cards into the saved glovebox and says what to show for each. */
import { ACT_OF_CAUSE, ACT_OF_HABIT, ACT_OF_RULE, cardFor, mend, type Act, type CardColor, type Glovebox } from '../sim/cards.ts';
import type { DoubleStop, Level, Mistake, TextKey } from '../sim/types.ts';
import type { ScoldingStrength } from './stopScene.ts';

export interface CardStore {
  glovebox: Glovebox;
  /** Colours already explained once. */
  seenCards: CardColor[];
}

export interface CardView {
  color: CardColor;
  word: TextKey;
  /** The act it names, or whose it is. */
  about: TextKey;
  /** What a card's colour means, said under the first card a player ever sees. */
  first?: TextKey;
  /** Call when `first` is on screen, so it is not said again. */
  onShown?(): void;
}

export interface DeckOptions {
  store(): CardStore;
  strength(): ScoldingStrength;
  /** A card was put in the glovebox for this act. */
  changed?(act: Act): void;
  /** Save, the car standing. */
  keep?(): void;
}

export function createDeck({ store, strength, changed = () => {}, keep = () => {} }: DeckOptions) {
  /** Acts that went wrong in the scene now driven. */
  const wrong = new Set<Act>();
  /** The latest card of each act in this drive, for the busy road's summary. */
  const driven = new Map<Act, CardColor>();

  const view = (color: CardColor, about: TextKey): CardView => ({
    color,
    word: color === 'red' && strength() === 'gentle' ? 'card.red.gentle' : `card.${color}`,
    about,
  });

  /** With the colour's line, if no such line was ever on screen. Red has none: its button says it. */
  function explained(card: CardView): CardView {
    const { color } = card;
    if (color === 'red' || store().seenCards.length) return card;
    card.first = `card.first.${color}`;
    card.onShown = () => {
      const { seenCards } = store();
      if (seenCards.includes(color)) return;
      seenCards.push(color);
      keep();
    };
    return card;
  }

  /** One first line at most in a list. */
  function list(cards: Iterable<[Act, CardColor]>): CardView[] {
    return [...cards].map(([act, color], i) => {
      const card = view(color, `card.act.${act}`);
      return i ? card : explained(card);
    });
  }

  function deal(act: Act, color: CardColor): CardView {
    store().glovebox[act] = color;
    changed(act);
    driven.set(act, color);
    if (color === 'yellow' || color === 'red') wrong.add(act);
    return explained(view(color, `card.act.${act}`));
  }

  return {
    /** A new attempt: nothing has gone wrong in it. */
    reset(): void {
      wrong.clear();
    },
    mistake: (mistake: Mistake): CardView => deal(ACT_OF_RULE[mistake.rule], cardFor(mistake)),
    /** Ours, then the other driver's if theirs was wrong. Theirs is not kept. */
    doubleStop(stop: DoubleStop): CardView[] {
      const [mine] = stop.learner;
      const ours = mine ? deal(ACT_OF_CAUSE[mine], 'red') : deal('room', 'blue');
      return stop.other.length ? [ours, view('red', 'card.them')] : [ours];
    },
    /**
     * A scene driven to its end with no rewind and no help: what was done right
     * mends its yellow or red, and an unprompted habit earns a green.
     */
    clean(level: Level, pass: Level['passes'][number], habits: boolean[]): void {
      const { glovebox } = store();
      const careful = level.stars?.careful ?? [];
      const asked = (i: number): boolean => careful[i].passes?.includes(pass.id) ?? true;
      const kept = careful.filter((_, i) => asked(i) && habits[i]).map((habit) => ACT_OF_HABIT[habit.type]);
      const failed = careful.filter((_, i) => asked(i) && !habits[i]).map((habit) => ACT_OF_HABIT[habit.type]);
      const watched = (level.rules ?? []).filter((r) => !r.passes || r.passes.includes(pass.id)).map((r) => ACT_OF_RULE[r.type]);
      const good = (act: Act): boolean => !wrong.has(act) && !failed.includes(act);
      for (const act of mend(glovebox, [...watched, ...kept].filter(good))) {
        changed(act);
        driven.set(act, 'green');
      }
      if (!pass.prompted) for (const act of kept.filter(good)) if (!glovebox[act]) deal(act, 'green');
    },
    /** What the glovebox holds, to be looked through. */
    contents: (): CardView[] => list(Object.entries(store().glovebox) as [Act, CardColor][]),
    newDrive: (): void => driven.clear(),
    drive: (): CardView[] => list(driven),
    keep,
  };
}
