/**
 * One try at a friend card: the level's own session, watched through its
 * recorder. It keeps no stars and no cards, so saved progress is not touched.
 */
import { CARDS, variantOf, type CardId } from '../friends/cards.ts';
import { createRecorder as createPath, type CarPose, type Recorder as PathRecorder, type Touch } from '../friends/path.ts';
import numbers from '../../content/friends/numbers.json' with { type: 'json' };
import type { Way } from '../friends/score.ts';
import { createRecorder } from '../sim/recorder.ts';
import type { LookTarget, VehicleId, World } from '../sim/types.ts';
import { levels, need } from './content.ts';
import type { Game } from './game.ts';
import { createSession } from './levelSession.ts';

/** Seconds a finished try stays on screen. */
const AFTER = 2;
const LOOKED_WITHIN = 6;
const LOOKS: LookTarget[] = ['leftMirror', 'leftShoulder', 'rightMirror', 'rightShoulder', 'rear'];

export interface Attempt {
  way: Omit<Way, 'touches'> & { touches: Touch[] };
  finished: boolean;
  /** False when the way grew too long for a link. */
  whole: boolean;
}

export interface Setup {
  card: CardId;
  seed: number;
  vehicle: VehicleId;
  gearbox: 'auto' | 'manual';
}

export interface Running {
  /** Null when the player left the try. */
  done: Promise<Attempt | null>;
  /** "I stop here": the try ends as not finished. */
  stop(): void;
  /** The handbrake is on, the car has been driven, and the bay has not taken it. */
  notIn(): boolean;
  /** The try is dropped: something else takes the screen. */
  leave(): void;
}

/** Null, with nothing touched, when `current` says something else has taken the screen while the level loaded. */
export async function attempt(game: Game, { card, seed, vehicle, gearbox }: Setup, current: () => boolean): Promise<Running | null> {
  const { level: id, pass } = CARDS[card];
  game.audio.unlock();
  await need(id);
  if (!current()) return null;
  const loaded = levels.get(id)!;

  const frames = createRecorder();
  let path: PathRecorder | null = null;
  /** Where the card starts the car, which every way is measured from. */
  let start: CarPose;
  const earlier: Touch[] = [];
  let reversing = false;
  const recorder = {
    ...frames,
    get length() {
      return frames.length;
    },
    push(world: World, input: Parameters<typeof frames.push>[1]) {
      frames.push(world, input);
      const { x, z, heading, speed } = world.player;
      path ??= createPath(start);
      path.add({ x, z, heading });
      for (const event of world.events) {
        if (event.type !== 'contact') continue;
        const type = world.actors.find((a) => a.id === event.with)?.type ?? 'post';
        path.touch(Object.hasOwn(numbers.objects, type) ? type : 'wall');
      }
      if (speed < -0.05 && !reversing) {
        path.reversed(LOOKS.some((look) => world.time - (world.looks.last[look] ?? -Infinity) <= LOOKED_WITHIN));
      }
      if (Math.abs(speed) > 0.05) reversing = speed < 0;
    },
    clear() {
      frames.clear();
      // A rewind starts the way again; what was touched stays counted.
      if (path) earlier.push(...path.way().touches.map(({ object }) => ({ point: 0, object })));
      path = null;
      reversing = false;
    },
  };

  let settle: (result: Attempt | null) => void;
  const done = new Promise<Attempt | null>((resolve) => (settle = resolve));
  let over = false;
  const end = (finished: boolean | null): void => {
    if (over) return;
    over = true;
    game.dropTry = null;
    game.choosing = true;
    game.ui.close();
    game.ui.hud.setVisible(false);
    game.audio.setPaused(true);
    if (finished === null) return settle(null);
    const way = path?.way();
    const points = way?.points ?? createPath(start).way().points;
    settle({
      way: { points, touches: [...earlier, ...(way?.touches ?? [])], looked: way?.looked ?? [] },
      finished,
      whole: way?.whole ?? true,
    });
  };

  game.ride = null;
  game.bike = null;
  game.refreshUi(gearbox);
  game.ui.hud.setVisible(true);
  game.ui.hud.refresh();
  game.audio.setPaused(false);
  const scenes = loaded.scenes.filter((s) => s.level === loaded.level && s.pass === pass);
  const session = createSession({
    scenes,
    roads: loaded.roads,
    input: game.input,
    stage: game.stage,
    screens: Object.assign(Object.create(game.screens) as typeof game.screens, { showResults: () => end(true) }),
    sound: game.audio,
    recorder,
    vehicle,
    gearbox: () => gearbox,
    scolding: () => game.save.data.settings.scolding,
    still: () => game.ui.reduced,
    draw: () => variantOf(loaded.level, pass, seed),
    onMap: () => end(null),
  });
  const { x, z, heading } = session.run.world.player;
  start = { x, z, heading };
  const step = session.step;
  let after = 0;
  session.step = () => {
    step();
    if (session.phase === 'done' && !session.paused && (after += 1 / 60) >= AFTER) end(true);
  };
  /** A card may start with the handbrake on: that is not a failed finish. */
  const notIn = (): boolean => {
    const { player } = session.run.world;
    const moved = Math.hypot(player.x - start.x, player.z - start.z) > 1;
    return moved && player.handbrake && Math.abs(player.speed) < 0.05 && session.phase === 'driving';
  };
  game.session = session;
  game.dropTry = () => end(null);
  game.expose();
  game.choosing = false;
  session.refresh();
  return { done, notIn, stop: () => end(false), leave: () => end(null) };
}
