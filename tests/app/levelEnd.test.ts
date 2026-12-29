/** What the level session says when a drive ends, and the town chapter. */
import { describe, expect, test } from 'vitest';
import { bendScenes, createSession } from '../../src/app/levelSession.ts';
import { createPath, locate } from '../../src/sim/path.ts';
import { createRecorder } from '../../src/sim/recorder.ts';
import type { ResultsView } from '../../src/ui/index.ts';
import type { Level } from '../../src/sim/types.ts';
import { createBusyDrive } from '../../src/app/busy.ts';
import { loadLevel, input } from '../drive/scene.ts';
import { careful } from '../../src/app/autopilot.ts';
import type { CardStore } from '../../src/app/cardDeck.ts';
import { careful13 } from '../drive/drivers/1.3.ts';
import { verdict } from '../../src/app/verdict.ts';
import { bareTown1, keptLeft, through, turner } from '../drive/drivers/town.1.ts';
import { pedals } from '../drive/gears.ts';
import { level, rig } from './levelRig.ts';

test('a busy drive ends on a summary of its cards, not straight back at the map', { timeout: 120_000 }, () => {
  const loaded = loadLevel('busy');
  const busy = createBusyDrive(loaded, 1, 1, 'walkers');
  const results: ResultsView[] = [];
  let maps = 0;
  const session = createSession({
    ...busy,
    recorder: createRecorder(),
    stage: { load: () => {}, draw: () => {} },
    input: { read: () => careful(session.run, true), reset: () => {}, release: () => {} },
    onMap: () => void maps++,
    screens: {
      hud: { update: () => {}, look: () => {}, reset: () => {} },
      showRewind: () => {},
      showReplay: () => {},
      showPause: () => {},
      showStop: () => {},
      showResults: (view) => results.push(view),
      close: () => {},
    },
  });
  for (let i = 0; i < 120 * 60 && session.phase !== 'done'; i++) session.step();
  session.on({ type: 'offer', offer: 'carryOn' });
  expect(results).toMatchObject([{ headline: 'level.busy.title', cards: [] }]);
  expect(maps).toBe(0);
  session.on({ type: 'results', action: 'map' });
  expect(maps).toBe(1);
});

/** One scene of the busy road, at a held speed, to its end or its mistake card. */
function busyAt(scene: string, kmh: number) {
  const loaded = loadLevel('busy');
  const busy = createBusyDrive(loaded, 1, 1, scene);
  const box: CardStore = { glovebox: {}, seenCards: [] };
  const game = rig(undefined, { ...busy, cards: box });
  game.drive((world) => input(pedals(world.player.speed, kmh / 3.6)));
  for (let i = 0; i < 120 * 60 && game.session.phase !== 'done' && game.session.phase !== 'card'; i++) game.session.step();
  return { ...game, box };
}

describe('a poor moment on the busy road', { timeout: 120_000 }, () => {
  test('33 km/h past running children stops the drive and rewinds', () => {
    const { session, cards } = busyAt('children', 33);
    expect(session.phase).toBe('card');
    expect(cards[0]).toMatchObject({ explain: 'busy.children.poor', card: { color: 'red' } });
    session.on({ type: 'rewind', action: 'retry' });
    expect(session.phase).toBe('ready');
  });

  test.each(['cow', 'dog', 'walkers'])('%s passed at 33 km/h is a yellow card, and the drive is not clean', (scene) => {
    const { session, box, results } = busyAt(scene, 33);
    expect(session.phase).toBe('done');
    expect(Object.values(box.glovebox)).toContain('yellow');
    expect(session.hud.hint?.key).toBe(`busy.${scene}.poor`);
    session.on({ type: 'offer', offer: 'carryOn' });
    expect(results[0]!.cards).not.toEqual([]);
  });
});

test('after backing on the narrow road the reveal does not say there was room', { timeout: 60_000 }, () => {
  const narrow = loadLevel('1.3');
  const variant = narrow.level.passes.find((p) => p.id === 'D')!.variants[0]!.id;
  const game = rig(undefined, { scenes: [{ level: narrow.level, pass: 'D', variants: [variant] }], roads: narrow.roads });
  const driver = careful13('D', variant);
  game.drive((_, run) => driver(run));
  for (let i = 0; i < 120 * 60 && game.session.phase !== 'done'; i++) game.session.step();
  expect(game.session.hud.hint?.key).toBe('reveal.narrow');
});

test('the two stars that are missed never give the same reason', () => {
  const found = verdict(level, level.stars.safe.passes.map((pass) => ({ pass, finished: true, rewinds: 1, assisted: false, habits: level.stars.careful.map(() => true), parked: null })), true);
  expect(found.view.stars!.safe.note).toBe('results.no_rewind');
  expect(found.view.stars!.careful.note).toBe('results.safe_first');
});

describe('the town chapter', () => {
  const town = bareTown1();
  /** Pass A ends at a board whose right hand way is pass B. No rules: it signals for the board all the way, not for its left turn. */
  const boarded: Level = { ...town.level, rules: [], passes: town.level.passes.map((p) => (p.id === 'A' ? { ...p, next: { straight: 'A', right: 'B' } } : p)) };

  test('a direction board loads the pass the signal chose', () => {
    let asked: { chosen: string; pick(pass: string): void } | undefined;
    const driver = turner(keptLeft);
    const { session, drive, until } = rig(() => 0, {
      scenes: bendScenes(undefined, boarded),
      roads: town.roads,
      board: (_level, _ways, chosen, _signalled, pick) => void (asked = { chosen, pick }),
    });
    drive((_, run) => ({ ...driver(run), indicator: 'right' }));
    session.step();
    for (let i = 0; i < 60 * 120 && !asked; i++) session.step();
    expect(asked?.chosen).toBe('right');
    drive(() => input());
    asked!.pick('B');
    expect(session.run.pass.id).toBe('B');
    until('ready', 1);
  });

  test('the wrong road has its calm card and costs no rewind', () => {
    const marked: Level = {
      ...town.level,
      rules: [
        { type: 'wrongArm', then: 'rewind', text: 'town.wrong_arm' },
        { type: 'rightHalf', then: 'note', text: 'road.right_half' },
      ],
    };
    const other = createPath(town.roads, town.level.passes[1]!.path);
    const where = { u: 0, t: 0, index: 0, s: 0, pathIndex: 0, roadIndex: 0 };
    const driver = turner(through(-2.2));
    const { drive, until, cards } = rig(() => 0, { scenes: bendScenes(undefined, marked), roads: town.roads, pathHelp: () => 'off' });
    drive((_, run) => driver({ ...run, path: other, progress: { ...run.progress, u: locate(other, run.world.player.x, run.world.player.z, where).u } }));
    until('card');
    expect(cards).toEqual([{ explain: 'town.wrong_arm', count: 1, contact: false, card: undefined, watch: false, help: false, next: 'next.wrongArm', params: {} }]);
  });
});
