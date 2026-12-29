/** The level session of the bend level on a stand-in screen, driven step by step. */
import { readFileSync } from 'node:fs';
import { expect } from 'vitest';
import { bendScenes, createSession, type RewindCard, type Stage } from '../../src/app/levelSession.ts';
import type { ReplayView } from '../../src/app/replay.ts';
import type { StopCard } from '../../src/app/stopScene.ts';
import { createRecorder } from '../../src/sim/recorder.ts';
import type { ResultsView } from '../../src/ui/index.ts';
import type { DriveInput, Level, PathHelp, Road, TextKey, World } from '../../src/sim/types.ts';
import { careful } from '../../src/app/autopilot.ts';
import type { Coach } from '../../src/app/busy.ts';
import type { CardStore } from '../../src/app/cardDeck.ts';
import { pedals } from '../drive/gears.ts';
import { input } from '../drive/scene.ts';

const read = (path: string) => JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8'));
export const warmup: Level = read('content/levels/warmup.json');
export const level: Level = read('content/levels/1.4.json');
export const roads: Record<string, Road> = Object.fromEntries(
  ['P01', 'runin-P05', 'P05'].map((id) => [id, read(`roads/${id}.json`)]),
);
export const scenes = bendScenes(warmup, level);

type Driver = (world: World, run: ReturnType<typeof createSession>['run']) => DriveInput;

interface RigOptions {
  scenes?: typeof scenes;
  roads?: Record<string, Road>;
  pathHelp?: () => PathHelp;
  coach?: Coach;
  cards?: CardStore;
  board?: Parameters<typeof createSession>[0]['board'];
}

export function rig(draw: (count: number) => number = () => 0, part: RigOptions = {}) {
  let driver: Driver = () => input();
  const cards: RewindCard[] = [];
  const stops: StopCard[] = [];
  const replays: ReplayView[] = [];
  const paused: TextKey[] = [];
  const results: ResultsView[] = [];
  const stars: number[] = [];
  let maps = 0;
  const hints: TextKey[] = [];
  let loads = 0;
  const stage: Stage = { load: () => void loads++, draw: () => {} };
  const session = createSession({
    scenes: part.scenes ?? scenes,
    roads: part.roads ?? roads,
    pathHelp: part.pathHelp,
    coach: part.coach,
    cards: part.cards && { store: () => part.cards! },
    recorder: createRecorder(),
    board: part.board,
    stage,
    input: { read: () => driver(session.run.world, session.run), reset: () => {}, release: () => {} },
    draw,
    onMap: () => void maps++,
    onStars: (_, got) => stars.push(got),
    screens: {
      hud: { update: () => {}, look: () => {}, reset: () => {} },
      showRewind: (card) => cards.push(card),
      showReplay: (view) => replays.push(view),
      showPause: (view) => paused.push(view.title),
      showResults: (view) => results.push(view),
      showStop: (card) => stops.push(card),
      close: () => {},
    },
  });
  const until = (phase: string, seconds = 120) => {
    for (let i = 0; i < seconds * 60 && session.phase !== phase; i++) {
      session.step();
      const hint = session.hud.hint?.key;
      if (hint && hints.at(-1) !== hint) hints.push(hint);
    }
    expect(session.phase).toBe(phase);
  };
  const drive = (next: Driver) => (driver = next);
  /** Drives the scene to its end, and taps only where the game asks for it. */
  const pass = (seconds = 120) => {
    const from = session.sceneIndex;
    for (let i = 0; i < seconds * 60 && session.phase !== 'done' && session.sceneIndex === from; i++) {
      session.step();
      const hint = session.hud.hint?.key;
      if (hint && hints.at(-1) !== hint) hints.push(hint);
    }
    if (session.sceneIndex !== from) return;
    expect(session.phase).toBe('done');
    session.on({ type: 'offer', offer: 'carryOn' });
  };
  return { session, cards, replays, stops, paused, hints, until, pass, drive, loads: () => loads, results, stars, maps: () => maps };
}

export const stopAtBox: Driver = (world, run) => input(pedals(world.player.speed, run.progress.u < 66 ? 20 / 3.6 : 0));
export const safely: Driver = (_, run) => careful(run, true);
export const fast: Driver = (world) => input(pedals(world.player.speed, 30 / 3.6));

/** Past the warm-up and on to the scene at `index`. */
export function at(index: number, draw?: (count: number) => number) {
  const game = rig(draw);
  for (let i = 0; i < index; i++) {
    game.drive(i === 0 ? stopAtBox : safely);
    game.pass();
  }
  game.drive(() => input());
  game.hints.length = 0;
  return game;
}
