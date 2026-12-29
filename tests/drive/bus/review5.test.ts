/** Round 5: the yard's lines, followed as said, reach the bay. */
import { expect, test } from 'vitest';
import { backOut } from './yard.ts';

test.each([['lorry.6', 'A', 'lorry'], ['lorry.6', 'B', 'lorry'], ['lorry.8', 'D', 'lorry'], ['bus.7', 'A', 'bus'], ['bus.7', 'B', 'bus']] as const)(
  '%s %s: R from the start backs into the bay, never driving forward first',
  (id, pass, vehicle) => {
    let fastest = 0;
    let run: ReturnType<typeof backOut>['run'] | undefined;
    backOut(id, pass, vehicle, (world) => {
      if (!run!.reached) fastest = Math.max(fastest, world.player.speed);
    }, (began) => (run = began));
    expect(fastest).toBeLessThan(0.1);
    expect([run!.world.phase, run!.reached, run!.world.mistakes.map((m) => m.text)]).toEqual(['done', 2, []]);
  },
);
