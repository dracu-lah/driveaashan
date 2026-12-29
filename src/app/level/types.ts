/** What a level session is made from and what it says to the rest of the game. */
import type { Recorded } from '../../render/town/sheet.ts';
import type { Situation, StopCue } from '../../audio/reactions.ts';
import type { Input } from '../../input/index.ts';
import type { Recorder } from '../../sim/recorder.ts';
import type { Gearbox, Indicator, Level, LookTarget, PathHelp, PieceId, Road, Selector, TextKey, VehicleId, View, World } from '../../sim/types.ts';
import type { Sim } from '../../sim/world.ts';
import type { HeavyState } from '../../ui/hud/heavy/update.ts';
import type { ControlId, ResultsAction, ResultsView } from '../../ui/index.ts';
import type { Coach } from '../busy.ts';
import type { RewindCard } from '../card.ts';
import type { DeckOptions } from '../cardDeck.ts';
import type { Aside, Companion } from '../company.ts';
import type { Yard } from '../parking.ts';
import type { ReplayView } from '../replay.ts';
import type { Moment } from '../reveal.ts';
import type { Snapshot } from '../snapshot.ts';
import type { ScoldingStrength, StopCard } from '../stopScene.ts';

export interface Way {
  way: 'left' | 'straight' | 'right';
  pass: string;
}

export interface Scene {
  level: Level;
  pass: string;
  /** One is drawn for each run of the level. */
  variants: string[];
}

/** Each pass of the level, after the stop box if there is a first drive. */
export function bendScenes(warmup: Level | undefined, level: Level): Scene[] {
  const scene = (of: Level, pass: Level['passes'][number]): Scene => ({
    level: of,
    pass: pass.id,
    variants: pass.variants.map((v) => v.id),
  });
  const first = warmup ? [scene(warmup, warmup.passes[0]!)] : [];
  return [...first, ...level.passes.map((p) => scene(level, p))];
}

export interface Stage {
  /** A new scene: build its road and warm up before the next picture. */
  load(run: Sim): void;
  draw(before: Snapshot, after: Snapshot, alpha: number, view: View | 'walk', world: World, dt: number, moment?: Moment, seat?: number, recorded?: Recorded): void;
}

export interface HudValues {
  time: number;
  kmh: number;
  steer: number;
  road?: number;
  throttle: number;
  selector: Selector;
  /** 0 with an automatic, so the gear button shows the selector. */
  gear: number;
  indicator: Indicator;
  /** For a manual: the pedal, and what the HUD says when nothing else does. */
  clutch: number;
  stalled: boolean;
  advice: TextKey | null;
  hint: { key: TextKey } | null;
  /** The character riding along, under the instructor's line. */
  aside?: Aside;
  glow:
    | 'brake' | 'horn' | 'roadMirror' | 'handbrake' | 'gear' | 'gearKnob' | 'lookLeft' | 'lookRight' | 'signalLeft' | 'signalRight'
    | 'leftMirror' | 'rightMirror' | 'insideMirror' | 'accelerator' | 'clutch' | 'beam' | 'steer' | 'holdSpeed' | null;
  offer: 'carryOn' | null;
  viewLocked: boolean;
  roadMirror: boolean;
  signals?: boolean;
  /** A finished pass shown as a reveal or from above: the driving controls are put away. */
  away?: boolean;
  /** Standing and not yet touched: the speed field says so instead of a number. */
  ready?: boolean;
  /** Only these are on screen; every control if absent. */
  controls?: readonly ControlId[];
  /** Auto-rickshaw: how near tipping, 1 the limit, negative in a left bend. */
  tip?: number;
  lifted?: boolean;
  /** Bus and lorry. */
  heavy?: HeavyState;
}

/** What the picture shows of a two-wheeler rider's hands and feet. */
export interface Limbs {
  front: number;
  rear: number;
  throttle: number;
  footDown: boolean;
  look: LookTarget | null;
}

export interface Screens {
  hud: { update(values: HudValues): void; look(target: LookTarget | null): void; reset(): void };
  showRewind(card: RewindCard): void;
  /** "See it again"; called again each time what it says changes. */
  showReplay(view: ReplayView): void;
  showResults(view: ResultsView): void;
  /** The Double Stop's card; called again for each new one. */
  showStop(card: StopCard): void;
  showPause(view: { title: TextKey; noted: TextKey[] }): void;
  close(): void;
}

export type SessionEvent =
  | { type: 'view' | 'pause' | 'resume' | 'restart' | 'leave' }
  | { type: 'offer'; offer: 'carryOn' | 'showMe' }
  | { type: 'rewind'; action: 'replay' | 'seat' | 'tap' | 'next' | 'back' | 'retry' | 'watch' | 'help' | 'later' | 'biggerControls' }
  | { type: 'results'; action: ResultsAction }
  /** A tap on the Double Stop: skip it, answer it, or end it. */
  | { type: 'stop'; action: 'tap' | 'skip' | 'go' };

export interface SessionOptions {
  scenes: Scene[];
  roads: Record<PieceId, Road>;
  input: Pick<Input, 'read' | 'reset' | 'release'>;
  recorder: Recorder;
  stage: Stage;
  screens: Screens;
  sound?: {
    step(world: World): Situation | undefined | void;
    setPaused(paused: boolean): void;
    stop(): void;
    done?(world: World, moment: 'success' | 'missedBox' | 'noted'): Situation | undefined | void;
    celebrate?(world: World, stars: number): void;
    cue?(name: StopCue): void;
  };
  /** The instructor's voice strength, asked at each Double Stop. Normal if absent. */
  scolding?: () => ScoldingStrength;
  company?: Companion;
  /** Where the cards are kept; without it none are dealt. */
  cards?: Omit<DeckOptions, 'strength'>;
  /** The parking ground's walk-round and helper. */
  yard?: Yard;
  /** Picks the variant of a scene, 0 up to `count`. The first one if absent. */
  draw?: (count: number) => number;
  /** The player leaves the level for the start screen, or it was finished with these stars. */
  /** A pass that ends at a direction board shows it; `pick` loads the pass named. */
  board?(levelId: string, ways: Way[], chosen: Way['way'], signalled: boolean, pick: (pass: string) => void): void;
  onMap?: () => void;
  /** The busy road: a line after each scene, and no star at the end. */
  coach?: Coach;
  /**
   * A free ride on a two-wheeler: the scene's road with no box, reveal or stars,
   * and again from the start at its end. `free` is the free drive: a mistake is
   * one short line, and only a touch, or leaving the road well behind, puts the vehicle back.
   */
  ride?: { vehicle: VehicleId; gearbox: Gearbox; free?: boolean };
  onStars?: (level: string, stars: number) => void;
  /** The first drive before the level was passed. */
  onWarmup?: () => void;
  /** "Next" on the results. Without it the level is played again. */
  onNext?: () => void;
  /** The name of the level `onNext` leads to. */
  nextName?: TextKey;
  /** In place of the level's own: a two-wheeler level's scooter or motorcycle, or the larger car. */
  vehicle?: VehicleId;
  /** The player's car, asked at each scene. Automatic if absent. */
  gearbox?: () => Gearbox;
  /** The player's path help setting, asked at each scene. Full if absent. */
  pathHelp?: () => PathHelp;
  /** A saved trip goes on at the board that follows this pass. */
  resume?: string;
  /** Reduced motion: "See it again" shows still pictures. */
  still?: () => boolean;
}

export type SessionPhase = 'ready' | 'driving' | 'ending' | 'watching' | 'freeze' | 'card' | 'stop' | 'done' | 'results';
