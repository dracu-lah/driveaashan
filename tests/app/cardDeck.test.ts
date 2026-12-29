import { describe, expect, test } from 'vitest';
import { createDeck, type CardStore } from '../../src/app/cardDeck.ts';
import type { ScoldingStrength } from '../../src/app/stopScene.ts';
import { createDoubleStop } from '../../src/sim/doublestop.ts';
import type { Level } from '../../src/sim/types.ts';
import { loadLevel } from '../drive/scene.ts';

function deck(strength: ScoldingStrength = 'normal') {
  const store: CardStore = { glovebox: {}, seenCards: [] };
  return { store, deck: createDeck({ store: () => store, strength: () => strength }) };
}
const slow = { rule: 'tooFast', result: 'rewind', text: 'bend.too_fast', beganAt: 0 } as const;

describe('the deck', () => {
  test('explains a colour once in a player\'s life, red never, and gentle says "once more" for red', () => {
    const { deck: cards } = deck();
    const red = cards.mistake(slow);
    expect(red).toMatchObject({ color: 'red', word: 'card.red' });
    expect(red.first).toBeUndefined();
    const card = cards.mistake({ ...slow, result: 'note' });
    expect(card).toMatchObject({ color: 'yellow', first: 'card.first.yellow' });
    card.onShown!();
    expect(cards.mistake({ ...slow, result: 'note' }).first).toBeUndefined();
    expect(deck('gentle').deck.mistake(slow).word).toBe('card.red.gentle');
  });

  test('keeps one card for each act', () => {
    const { store, deck: cards } = deck();
    cards.mistake(slow);
    cards.mistake({ ...slow, result: 'note' });
    expect(store.glovebox).toEqual({ speed: 'yellow' });
  });

  test('gives the other driver their card without keeping it', () => {
    const { store, deck: cards } = deck();
    const stop = { ...createDoubleStop(), other: ['overCentreLine' as const] };
    expect(cards.doubleStop(stop).map((c) => [c.color, c.about])).toEqual([['blue', 'card.act.room'], ['red', 'card.them']]);
    expect(store.glovebox).toEqual({ room: 'blue' });
  });

  test('a clean scene mends, but not what went wrong in it', () => {
    const level: Level = loadLevel('1.4').level;
    const pass = level.passes.find((p) => !p.prompted)!;
    const habits = level.stars.careful.map(() => true);
    const { store, deck: cards } = deck();
    cards.mistake(slow);
    cards.clean(level, pass, habits);
    expect(store.glovebox.speed).toBe('red');
    cards.reset();
    cards.clean(level, pass, habits);
    expect(store.glovebox.speed).toBe('green');
  });

  test('a first line is not used up until the card is on screen', () => {
    const { store, deck: cards } = deck();
    cards.mistake({ ...slow, result: 'note' });
    expect(store.seenCards).toEqual([]);
    const [kept] = cards.contents();
    expect(kept).toMatchObject({ color: 'yellow', first: 'card.first.yellow' });
    kept!.onShown!();
    expect(store.seenCards).toEqual(['yellow']);
    expect(cards.contents()[0]!.first).toBeUndefined();
  });

  test('lists what one drive dealt, for the busy road', () => {
    const { store, deck: cards } = deck();
    store.glovebox.horn = 'yellow';
    cards.newDrive();
    cards.mistake(slow);
    expect(cards.drive().map((c) => c.about)).toEqual(['card.act.speed']);
    cards.newDrive();
    expect(cards.drive()).toEqual([]);
  });
});
