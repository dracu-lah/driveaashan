import { describe, expect, it, vi } from 'vitest';
import { attempt } from '../../src/app/attempt.ts';
import { createEvents } from '../../src/app/events.ts';
import type { Game } from '../../src/app/game.ts';
import type { Player } from '../../src/app/play.ts';

describe('a friend try', () => {
  it('touches nothing when a link has taken the screen while the level loaded', async () => {
    const refreshUi = vi.fn();
    const game = { audio: { unlock() {} }, refreshUi } as unknown as Game;
    const setup = { card: 'reverseBay', seed: 1, vehicle: 'small', gearbox: 'auto' } as const;
    expect(await attempt(game, setup, () => false)).toBeNull();
    expect(refreshUi).not.toHaveBeenCalled();
  });

  it('ends before the drive on screen could be set up again', () => {
    const dropTry = vi.fn();
    const again = vi.fn();
    const game = { save: { data: {} }, i18n: {}, hudStale: () => true, dropTry } as unknown as Game;
    createEvents(game, { again } as unknown as Player, () => false)({ type: 'settingsClosed' });
    expect(dropTry).toHaveBeenCalledOnce();
    expect(again).not.toHaveBeenCalled();
  });
});
