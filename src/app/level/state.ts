/**
 * What a level session remembers between steps. The other files here are
 * functions over it, one file for each concern.
 */
import { createFrame } from '../../sim/recorder.ts';
import type { PassResult } from '../../sim/stars.ts';
import type { DriveInput, Mistake, PathHelp, TextKey, View } from '../../sim/types.ts';
import type { Sim } from '../../sim/world.ts';
import type { ControlId } from '../../ui/index.ts';
import type { RewindCard } from '../card.ts';
import { createDeck } from '../cardDeck.ts';
import type { Meet } from '../chayaTable.ts';
import type { Demos } from '../demos.ts';
import type { Replay } from '../replay.ts';
import { createReveal } from '../reveal.ts';
import { snapshot } from '../snapshot.ts';
import type { ScoldingStrength, StopScene } from '../stopScene.ts';
import type { HudValues, Limbs, SessionOptions, SessionPhase } from './types.ts';

export function createState(options: SessionOptions) {
  const { scenes, ride } = options;
  const strength = (): ScoldingStrength => options.scolding?.() ?? 'normal';
  const values: HudValues = {
    time: 0, kmh: 0, steer: 0, throttle: 0, selector: 'D', gear: 0, indicator: 'off', clutch: 0, stalled: false, advice: null, hint: null, glow: null, offer: null,
    viewLocked: false, roadMirror: false,
  };
  return {
    options,
    strength,
    /** What the HUD shows. */
    values,
    limbs: { front: 0, rear: 0, throttle: 0, footDown: false, look: null } as Limbs,
    before: snapshot(),
    after: snapshot(),
    /** One recorded step, read back for "See it again". */
    frame: createFrame(),
    deck: options.cards && !ride ? createDeck({ ...options.cards, strength }) : null,
    reveal: createReveal(),

    // The level.
    /** The scene the results go back to: the level's own first pass, past any first drive. */
    first: scenes.findIndex((s) => s.level === scenes.at(-1)!.level),
    index: 0,
    learned: new Set<ControlId>(),
    /** The finished passes of this run of the level. */
    runs: [] as PassResult[],

    // The scene. `run` is set by the first `load`.
    run: undefined as unknown as Sim,
    variant: 0,
    rewinds: 0,
    why: undefined as TextKey | undefined,
    noted: [] as TextKey[],
    assisted: false,

    // This attempt.
    phase: 'ready' as SessionPhase,
    paused: false,
    timer: 0,
    ticks: 0,
    view: 'tilted' as View,
    chosenView: null as View | null,
    boxU: NaN,
    stopped: 0,
    stuckFor: 0,
    toldLimit: false,
    toldHelp: false,
    /** The habits as they stood when the unprompted driving ended. */
    habits: [] as boolean[],

    // Lines and lights on the HUD.
    hintUntil: 0,
    asideUntil: 0,
    glowUntil: 0,
    /** A line kept until the car moves. */
    stays: null as TextKey | null,
    /** A line waiting behind one that is read first, until "Carry on". */
    heldBack: null as TextKey | null,
    /** Path help has gone and the bars are not yet touched. */
    steerAsked: false,
    /** The next word about backing into a yard bay. */
    bayWord: null as 'choose' | 'back' | null,
    /** The line that asked a gear car for R, until it backs. */
    reversing: null as TextKey | null,
    /** Metres rolled back in a gear car. */
    rolled: 0,
    /** The stop line just told, and when. */
    stopKey: null as TextKey | null,
    stopAt: 0,
    /** A manual car is being taken through moving off. */
    starting: false,
    /** Two controls asked for together, lit in turn until each is tapped. */
    cycle: [] as HudValues['glow'][],
    /** The car has moved in this attempt, and whether it was brought to the box. */
    moved: false,
    boxed: false,
    /** Seconds the car has stood, for a stop short of the box. */
    rested: 0,

    // The mistake card.
    mistake: null as Mistake | null,
    /** "See it again" while it is up, and the card it goes back to. */
    again: null as Replay | null,
    shownCard: undefined as unknown as RewindCard,

    // The Double Stop.
    stopScene: null as StopScene | null,
    /** The buses caption is said once, and only after a bus. */
    toldBuses: false,
    stoppedForBus: false,

    // After the pass.
    afterReveal: null as TextKey | null,
    /** The chaya table's code comes with the first drive, and is kept for the meeting of the latest pass that had one. */
    table: undefined as typeof import('../chayaTable.ts') | undefined,
    tableAsked: false,
    met: null as Meet | null,

    /** The recordings of the levels played here, and the one being shown, step by step. */
    demos: {} as Demos,
    shown: null as { next(): DriveInput | null; pathHelp: PathHelp } | null,
  };
}

export type State = ReturnType<typeof createState>;

/** The first drive, which ends in a box. */
export const isWarmup = (s: State): boolean => !Number.isNaN(s.boxU);
export const rides = (s: State): boolean => s.run.world.vehicle.family !== 'car';
