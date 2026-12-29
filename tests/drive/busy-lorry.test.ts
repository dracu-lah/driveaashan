/** Two Minute Lorry: waiting behind the lorry is what gets the green card. */
import { expect, test } from 'vitest';
import { createDeck } from '../../src/app/cardDeck.ts';
import type { Glovebox } from '../../src/sim/cards.ts';
import { drivePass } from './busy.ts';
import { careful } from './drivers/busy.ts';
import { loadLevel } from './scene.ts';

const { level } = loadLevel('busy');
const pass = level.passes.find((p) => p.id === 'twoMinute')!;

test('waiting back for the bus earns green', () => {
  for (const { id } of pass.variants) {
    const { run } = drivePass('small', pass.id, id, careful(1));
    const glovebox: Glovebox = {};
    createDeck({ store: () => ({ glovebox, seenCards: [] }), strength: () => 'normal' }).clean(level, pass, run.world.habits);
    expect(glovebox.wait, id).toBe('green');
  }
});

test('a pass without the lorry deals no card for waiting', () => {
  const glovebox: Glovebox = {};
  const other = level.passes.find((p) => p.id === 'lorry')!;
  const { run } = drivePass('small', other.id, other.variants[0]!.id, careful(1));
  createDeck({ store: () => ({ glovebox, seenCards: [] }), strength: () => 'normal' }).clean(level, other, run.world.habits);
  expect(glovebox.wait).toBeUndefined();
});
