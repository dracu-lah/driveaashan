/**
 * "Spot the danger": a round of ten clips. Each is watched from the driver's
 * seat and tapped at, then driven again slowly up to the danger, which is
 * ringed with a line on its first clue. No sound: nothing here needs hearing.
 */
import data from '../../../content/spot/clips.json';
import { pickRound, scoreClip, tally, type Clip, type ClipResult } from '../../sim/spot.ts';
import { RoundEnd, Intro } from '../../ui/spot/Pages.tsx';
import { createSpotScreens } from '../../ui/spot/index.tsx';
import { createWatchModel, Watch, type Said, type WatchModel } from '../../ui/spot/Watch.tsx';
import { levels, need } from '../content.ts';
import { loadDemos, type Demos } from '../demos.ts';
import type { Game } from '../game.ts';
import { loading } from '../loading.ts';
import { keepBestSpot } from '../save.ts';
import type { GameSession } from '../session.ts';
import { copy, snapshot } from '../snapshot.ts';
import { driveClip, type ClipDrive } from './clip.ts';

const CLIPS: Clip[] = data.clips;

/** The look back begins this many steps before its moment, at half speed. */
const RUN_UP = 180;
/** How far into its window a danger is shown: the clue is plain by then, and still early. */
const SHOWN_AT = 0.3;

interface Phase {
  clip: Clip;
  /** Null while the clip is watched; else which danger the look back is on. */
  shown: number | null;
}

export async function openSpot(game: Game, parent: HTMLElement, back: () => void): Promise<void> {
  const { i18n, save, stage, input } = game;
  const demos: Record<string, Demos> = {};
  const ids = [...new Set(CLIPS.map((clip) => clip.level))];
  const load = async (): Promise<void> => {
    await Promise.all(ids.map(async (id) => [await need(id), (demos[id] = await loadDemos(id))]));
  };
  if (!(await loading(load, (key) => i18n.t(key), back))) return;

  const screens = createSpotScreens(parent);
  const before = game.session;
  /** `?clips=gate,van` fixes the round, for a test. */
  const asked = game.query.get('clips')?.split(',');
  const prior = snapshot();
  const after = snapshot();
  let round: Clip[] = [];
  let results: ClipResult[] = [];
  let phase: Phase | null = null;
  let drive: ClipDrive;
  let model: WatchModel;
  let taps: number[] = [];
  let paused = false;
  let odd = false;
  /** Steps of the drive where the danger on show is stood still and ringed. */
  let moments: number[] = [];

  function leave(): void {
    phase = null;
    screens.close();
    stage.clip(false);
    game.choosing = true;
    game.session = before;
    stage.load(before.run);
    before.refresh?.();
    input.reset();
    back();
  }

  function intro(): void {
    screens.show(() => Intro({ i18n, best: save.data.spot, start, back: leave }));
  }

  function start(): void {
    round = asked ? asked.map((id) => CLIPS.find((clip) => clip.id === id)!).filter(Boolean) : pickRound(CLIPS, Math.random);
    results = [];
    stage.clip(true);
    game.session = session;
    game.choosing = false;
    watch(round[0]!);
  }

  /** The clip's drive from its start, on the screen. */
  function ready(clip: Clip, from: number): void {
    const { level, roads } = levels.get(clip.level)!;
    drive = driveClip(clip, level, roads, demos[clip.level]!);
    drive.seek(from);
    copy(prior, drive.run.world.player, drive.run.world.actors);
    copy(after, drive.run.world.player, drive.run.world.actors);
    stage.load(drive.run);
  }

  function screen(): void {
    model = createWatchModel();
    screens.show(() => Watch({ i18n, model, n: results.length + (phase?.shown === null ? 1 : 0), of: round.length, tap, next, leave }));
  }

  function watch(clip: Clip): void {
    phase = { clip, shown: null };
    taps = [];
    paused = false;
    ready(clip, clip.start);
    screen();
  }

  function tap(): void {
    if (!phase || phase.shown !== null) return;
    if (paused) {
      paused = false;
      model.setPaused(false);
      return;
    }
    // While the picture is still loading there is nothing to see.
    if (stage.busy) return;
    taps.push(drive.at);
    model.setTaps(taps.length);
  }

  /** The drive again up to each danger in turn. */
  function lookBack(): void {
    const { clip } = phase!;
    results.push(scoreClip(clip, taps));
    moments = clip.dangers.map((d) => Math.round(d.from + (d.to - d.from) * SHOWN_AT)).sort((a, b) => a - b);
    phase = { clip, shown: 0 };
    screen();
    model.setLooking(true);
    // A quiet clip has nothing to go back to: its last picture stays.
    if (!clip.dangers.length) return void model.setSaid(said());
    const back0 = Math.max(clip.start, moments[0]! - RUN_UP);
    ready(clip, game.ui.reduced ? moments[0]! : back0);
    if (game.ui.reduced) model.setSaid(said());
  }

  /** The danger whose moment the look back is on. */
  const onShow = () => {
    const { clip, shown } = phase!;
    const order = [...clip.dangers].sort((a, b) => a.from - b.from);
    return order[shown!];
  };

  function said(): Said {
    const { clip } = phase!;
    const result = results.at(-1)!;
    const danger = onShow();
    const notes: string[] = result.tooMany ? ['spot.too_many'] : [];
    if (!danger) return { line: result.stray ? 'spot.quiet_tapped' : 'spot.quiet_good', notes };
    const grade = result.grades[clip.dangers.indexOf(danger)]!;
    // Too many taps has its own line.
    return { grade: grade === 'uncounted' ? undefined : `spot.${grade}`, line: danger.line, notes };
  }

  function next(): void {
    const { clip, shown } = phase!;
    if (shown! + 1 < clip.dangers.length) {
      phase = { clip, shown: shown! + 1 };
      model.setSaid(null);
      if (model.ring) model.ring.hidden = true;
      if (model.zoom) model.zoom.hidden = true;
      if (game.ui.reduced) {
        drive.seek(moments[shown! + 1]!);
        copy(prior, drive.run.world.player, drive.run.world.actors);
        copy(after, drive.run.world.player, drive.run.world.actors);
        model.setSaid(said());
      }
      return;
    }
    const following = round[results.length];
    if (following) return watch(following);
    end();
  }

  function end(): void {
    const sum = tally(results);
    keepBestSpot(save.data, sum);
    save.save();
    phase = null;
    screens.show(() => RoundEnd({ i18n, round: sum, best: save.data.spot!, again: start, back: leave }));
  }

  /** Puts the ring round the danger, where it is drawn now. */
  function ring(): void {
    const element = model.ring;
    const danger = phase && phase.shown !== null && model.said() ? onShow() : undefined;
    if (!element) return;
    // While the drive loads, the last picture is still up and the ring would sit on the wrong thing.
    element.hidden = !danger || stage.busy;
    if (model.zoom) model.zoom.hidden = element.hidden;
    if (!danger || stage.busy) return;
    const actor = drive.run.world.actors.find((a) => a.id === danger.actor)!;
    const [x, y] = stage.project(actor.x, actor.y + 0.9, actor.z);
    const [, top] = stage.project(actor.x, actor.y + 2.2, actor.z);
    const size = Math.max(48, Math.min(220, Math.abs(y - top) * 2.4));
    Object.assign(element.style, { left: `${x}px`, top: `${y}px`, width: `${size}px`, height: `${size}px` });
    zoom(x, y, size);
  }

  /** The road user drawn larger in a corner, out of the picture just drawn. */
  function zoom(x: number, y: number, size: number): void {
    const glass = model.zoom;
    const picture = document.querySelector<HTMLCanvasElement>('canvas:not(.spot-zoom)');
    if (!glass || !picture) return;
    const box = picture.getBoundingClientRect();
    const scale = picture.width / box.width;
    const side = size * 0.8;
    glass.getContext('2d')!.drawImage(picture, (x - box.left - side / 2) * scale, (y - box.top - side / 2) * scale, side * scale, side * scale, 0, 0, glass.width, glass.height);
  }

  function onward(): void {
    copy(prior, drive.run.world.player, drive.run.world.actors);
    drive.step();
    copy(after, drive.run.world.player, drive.run.world.actors);
  }

  const session: GameSession & { clip?: string; at: number; hold?: number } = {
    step() {
      if (!phase || paused) return;
      if (phase.shown === null) {
        // For a test: the clip stands still at a chosen step.
        if (session.hold !== undefined && drive.at >= session.hold) return;
        onward();
        if (drive.at >= phase.clip.end) lookBack();
      } else if (!model.said() && phase.clip.dangers.length) {
        odd = !odd;
        if (odd) onward();
        if (drive.at >= moments[phase.shown]!) model.setSaid(said());
      }
    },
    draw(alpha, dt) {
      if (!phase) return;
      const moving = !paused && !model.said() && phase.shown === null && drive.at !== session.hold;
      stage.draw(prior, after, moving ? alpha : 1, 'driver', drive.run.world, dt);
      ring();
    },
    on(event) {
      if (event.type === 'pause') session.pause();
    },
    pause() {
      if (!phase || phase.shown !== null) return;
      paused = true;
      model.setPaused(true);
    },
    get paused() {
      return paused;
    },
    get run() {
      return drive.run;
    },
    // Keeps the gear coach's panel away.
    phase: 'freeze',
    get clip() {
      return phase?.clip.id;
    },
    get at() {
      return drive?.at ?? 0;
    },
  };

  if (game.query.has('test')) Object.assign(window, { spot: session });
  intro();
}
