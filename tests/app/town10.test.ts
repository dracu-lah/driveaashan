/** town.10 in the session: the boards pick the legs, each is saved, and a later sitting goes on. */
import { expect, test } from 'vitest';
import { careful } from '../../src/app/autopilot.ts';
import { bendScenes, createSession, type Stage } from '../../src/app/levelSession.ts';
import { defaultData, type SaveStore } from '../../src/app/save.ts';
import { boardAt, goOn, keepLegs, legsOf, otherLegs } from '../../src/app/trip.ts';
import { createRecorder } from '../../src/sim/recorder.ts';
import { loadLevel } from '../drive/scene.ts';

const { level, roads } = loadLevel('town.10');
const data = defaultData();
const save = { data, save: () => true } as unknown as SaveStore;

/** One sitting: what is saved decides where it starts. `take` answers each board. */
function sitting() {
  let board: { ways: string[]; pick(pass: string): void } | undefined;
  const stars: number[] = [];
  const stage: Stage = { load: () => {}, draw: () => {} };
  const session = createSession({
    scenes: goOn(data, bendScenes(undefined, level)),
    resume: boardAt(data, level),
    roads,
    stage,
    recorder: createRecorder(),
    board: (_level, ways, _chosen, _signalled, pick) => void (board = { ways: ways.map((w) => w.pass), pick }),
    input: { read: () => careful(session.run), reset: () => {}, release: () => {} },
    onStars: (_, got) => stars.push(got),
    screens: {
      hud: { update: () => {}, look: () => {}, reset: () => {} },
      showRewind: () => {}, showReplay: () => {}, showPause: () => {}, showResults: () => {}, showStop: () => {}, close: () => {},
    },
  });
  keepLegs(session, bendScenes(undefined, level), save);
  /** Drives the pass on screen to its end. */
  const finish = () => {
    for (let i = 0; i < 200 * 60 && session.phase !== 'done'; i++) session.step();
    expect(session.phase).toBe('done');
  };
  const carryOn = () => session.on({ type: 'offer', offer: 'carryOn' });
  const take = (pass: string) => {
    expect(board!.ways).toContain(pass);
    board!.pick(pass);
    board = undefined;
  };
  return { session, stars, finish, carryOn, take, board: () => board };
}

test('two sittings: the legs are saved, the board comes back, and the whole drive earns its stars', { timeout: 120_000 }, () => {
  const first = sitting();
  expect(first.session.run.pass.id).toBe('cake');
  first.finish();
  first.carryOn();
  first.take('circle');
  first.finish();
  expect(data.trip.map((leg) => leg.pass)).toEqual(['cake', 'circle']);

  const second = sitting();
  // At the board after the last saved leg, which is not saved a second time.
  second.session.step();
  expect(second.board()!.ways).toEqual(['rail', 'market']);
  expect(legsOf(data, level).every((leg) => leg.habits.every(Boolean))).toBe(true);
  second.take('market');
  second.finish();
  second.carryOn();
  second.take('dark');
  second.finish();
  // The last leg has the results behind it, so it is not kept.
  expect(data.trip.map((leg) => leg.pass)).toEqual(['cake', 'circle', 'market']);
  second.carryOn();
  expect(second.session.phase).toBe('results');
  expect(second.stars).toEqual([3]);
});

test('the legs of the whole trip and of this level do not touch each other', () => {
  const clean = (pass: string) => ({ pass, finished: true, rewinds: 0, assisted: false, habits: [true, true, true] });
  const trip = { trip: [clean('leg1'), clean('cake'), clean('rail')] };
  // A leg with no way to it from the one before is left out.
  expect(legsOf(trip, level).map((l) => l.pass)).toEqual(['cake']);
  expect(otherLegs(trip, level).map((l) => l.pass)).toEqual(['leg1']);
  expect(boardAt(trip, loadLevel('1.6').level)).toBeUndefined();
});
