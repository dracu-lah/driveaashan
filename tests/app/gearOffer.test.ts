/** "Next" after level 1.1 asks once about the gears, in an automatic car. */
import { beforeAll, expect, it, vi } from 'vitest';
import type { Game } from '../../src/app/game.ts';
import { need } from '../../src/app/content.ts';
import { createPlayer } from '../../src/app/play.ts';
import { defaultData } from '../../src/app/save.ts';
import type { GearChoice } from '../../src/ui/index.ts';

const made = vi.hoisted(() => ({ next: () => {}, map: () => {}, left: 0 }));
vi.mock('../../src/app/levelSession.ts', async (original) => ({
  ...(await original<object>()),
  createSession: (options: { onNext(): void }) => {
    made.next = options.onNext;
    const session = { phase: 'results', refresh() {}, on: (_event: unknown) => void made.left++ };
    made.map = () => session.on({ type: 'results', action: 'map' });
    return session;
  },
}));
// The wait's picture is part of the page, which is not there.
vi.mock('../../src/app/loading.ts', () => ({ loading: (task: () => Promise<unknown>) => task().then(() => true) }));

function setUp(change: Partial<ReturnType<typeof defaultData>['settings']> = {}) {
  const data = defaultData();
  Object.assign(data.settings, change);
  const offers: ((choice: GearChoice) => void)[] = [];
  const game = {
    query: new URLSearchParams(),
    save: { data, save: () => true },
    input: {}, stage: {}, screens: {}, stopRest: {},
    audio: { setPaused() {}, unlock() {} },
    fullScreen: { playing() {} },
    refreshUi() {},
    expose() {},
    ui: { hud: { setVisible() {}, refresh() {} }, showGearOffer: (done: (choice: GearChoice) => void) => offers.push(done) },
  };
  return { player: createPlayer(game as unknown as Game, () => {}), data, offers };
}

beforeAll(() => Promise.all(['1.1', '1.2', '1.3'].map(need)));

it('is asked after 1.1 and "Not now" is not asked again', () => {
  const { player, data, offers } = setUp();
  player.play('1.1');
  made.next();
  expect(offers).toHaveLength(1);
  offers[0]('notNow');
  expect(data.settings.gearCoach).toBe('off');
  player.play('1.1');
  made.next();
  expect(offers).toHaveLength(1);
});

it('is not asked in a manual car, nor after another level', () => {
  const manual = setUp({ gearbox: 'manual' });
  manual.player.play('1.1');
  made.next();
  expect(manual.offers).toHaveLength(0);
  const later = setUp();
  later.player.play('1.2');
  made.next();
  expect(later.offers).toHaveLength(0);
});

it('is asked too when "Map" is chosen on the results of 1.1', () => {
  const { player, offers } = setUp();
  player.play('1.1');
  made.map();
  expect([offers.length, made.left]).toEqual([1, 0]);
  offers[0]!('notNow');
  expect(made.left).toBe(1);
});
