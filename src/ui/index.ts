/**
 * Everything drawn over the 3D view: the driving HUD and the screens of a drive.
 * One menu is open at a time; the HUD stays underneath.
 */
import { createComponent } from '@solidjs/web';
import { createSignal, flush } from 'solid-js';
import type { ReplayView } from '../app/replay.ts';
import type { FullScreen } from '../app/fullScreen.ts';
import type { I18n, Lang } from '../app/i18n.ts';
import type { Settings } from '../app/save.ts';
import type { Input } from '../input/index.ts';
import type { StopCard } from '../app/stopScene.ts';
import { loadFonts } from './font.ts';
import { createGearCoach, type Coached, type GearChoice } from './gearCoach/index.ts';
import { CAR_AUTOMATIC, type RideId } from './hud/controls.ts';
import { createHud, type ControlId } from './hud/index.ts';
import { mountUi } from './mount.tsx';
import { keyboardInUse } from './parts/keyboardInUse.ts';
import { keyRows } from './pause/keyRows.ts';
import { PauseScreen, type PauseView } from './pause/PauseScreen.tsx';
import { ResultsScreen, type ResultsAction, type ResultsView } from './results/ResultsScreen.tsx';
import { ReplayScreen, type ReplayAction } from './rewind/ReplayScreen.tsx';
import { RewindScreen, type RewindAction, type RewindView } from './rewind/RewindScreen.tsx';
import { createStopMenu } from './stop/index.tsx';
import { SettingsScreen, type SettingsActions } from './settings/SettingsScreen.tsx';
import './tokens.css';

export type { CoachFrame, CoachView, Coached, GearChoice } from './gearCoach/index.ts';
export { BRAKE_ONLY, CAR_AUTOMATIC, CAR_CHOOSE, CAR_MANUAL, CLUTCH_DRILL, isHeavyRide, rideControls, type RideId } from './hud/controls.ts';
export type { ControlId, Hud, HudState, MirrorId } from './hud/index.ts';
export type { PauseView } from './pause/PauseScreen.tsx';
export type { ResultsAction, ResultsView } from './results/ResultsScreen.tsx';
export type { RewindAction, RewindView } from './rewind/RewindScreen.tsx';

export type UiEvent =
  | { type: 'view' | 'pause' | 'resume' | 'restart' | 'leave' | 'erase' | 'settingsClosed' }
  | { type: 'offer'; offer: 'carryOn' | 'showMe' }
  | { type: 'rewind'; action: RewindAction | ReplayAction }
  | { type: 'results'; action: ResultsAction }
  | { type: 'stop'; action: 'tap' | 'skip' | 'go' }
  /** `i18n.lang` and `settings` are already changed; save them and pass them on. */
  | { type: 'settings' };

interface UiOptions {
  i18n: I18n;
  fullScreen?: FullScreen;
  /** Changed in place by the settings screen. */
  settings: Settings;
  input: Pick<Input, 'attach' | 'gear'>;
  on(event: UiEvent): void;
  controls?: readonly ControlId[];
  ride?: RideId;
  /** The headlights of a night pass, null by day. */
  beam?: Parameters<typeof createHud>[0]['beam'];
  splitBrakes?: () => boolean;
  /** `() => save.data.coached`: the gear coach counts in it. */
  coached?: () => Coached;
}

export function createUi(parent: HTMLElement, options: UiOptions) {
  const { i18n, settings, on } = options;
  const root = document.createElement('div');
  root.className = 'vd-ui';
  parent.append(root);
  void loadFonts();

  const counts: Coached = {};
  const hud = createHud({
    i18n,
    settings,
    input: options.input,
    controls: options.controls,
    ride: options.ride,
    beam: options.beam,
    splitBrakes: options.splitBrakes,
    coached: () => (options.coached?.() ?? counts) as Record<string, number>,
    onView: () => on({ type: 'view' }),
    onPause: () => on({ type: 'pause' }),
    onOffer: (offer) => on({ type: 'offer', offer }),
  });

  const coach = createGearCoach(root, {
    i18n,
    settings,
    coached: options.coached ?? (() => counts),
    busy: () => hud.busy(),
    reduced: () => root.dataset.motion === 'off',
    show: (draw) => show(draw),
    menuOpen: () => open,
  });

  const view = mountUi(root, hud.model);
  hud.mounted();
  let open = false;
  const show = (draw: Parameters<typeof view.show>[0]): void => {
    view.show(draw);
    open = true;
    // No button shows through a menu or a large picture.
    root.toggleAttribute('data-menu', true);
  };
  const stop = createStopMenu(i18n, (action) => on({ type: 'stop', action }));
  /** Set while the replay strip is up: it takes what the strip says now. */
  let replaying: ((view: ReplayView) => void) | null = null;
  const close = (): void => {
    replaying = null;
    stop.reset();
    coach.closeLarge();
    view.close();
    open = false;
    root.removeAttribute('data-menu');
  };

  const apply = (): void => {
    root.lang = i18n.lang;
    root.dataset.contrast = settings.strongContrast ? 'strong' : 'normal';
    root.dataset.text = settings.textSize;
    const reduced = settings.reducedMotion === 'auto' ? matchMedia('(prefers-reduced-motion: reduce)').matches : settings.reducedMotion === 'on';
    root.dataset.motion = reduced ? 'off' : 'on';
    hud.applySettings(settings);
  };
  apply();

  /** Pause stays behind settings, so closing them returns there. */
  let pause: PauseView | null = null;

  const showPause = (shown: PauseView): void => {
    pause = shown;
    show(() =>
      createComponent(PauseScreen, {
        i18n,
        view: shown,
        fullScreen: options.fullScreen,
        gearReplay: coach.hasChange,
        keys: keyboardInUse()
          ? keyRows({ controls: [...(options.controls ?? CAR_AUTOMATIC), ...(options.beam?.() ? (['beam'] as const) : [])], ride: options.ride, split: options.splitBrakes?.() ?? false })
          : undefined,
        onAct(action) {
          if (action === 'settings') return showSettings();
          if (action === 'replayGear') return coach.showReplay(() => showPause(shown));
          pause = null;
          close();
          on({ type: action });
        },
      }),
    );
  };

  /** A change is taken up in place: drawing the screen again would close and open it under the finger. */
  function showSettings(): void {
    const [changes, setChanges] = createSignal(0);
    const [languages, setLanguages] = createSignal(0);
    const changed = (): void => {
      apply();
      hud.refresh();
      setChanges((n) => n + 1);
      flush();
      on({ type: 'settings' });
    };
    const actions: SettingsActions = {
      back: () => {
        if (pause) showPause(pause);
        else close();
        on({ type: 'settingsClosed' });
      },
      language: (lang: Lang) => {
        i18n.lang = lang;
        setLanguages((n) => n + 1);
        changed();
      },
      change: (patch) => {
        Object.assign(settings, patch);
        changed();
      },
      erase: () => on({ type: 'erase' }),
    };
    show(() =>
      createComponent(SettingsScreen, {
        get i18n() {
          languages();
          return i18n;
        },
        get settings() {
          changes();
          return settings;
        },
        actions,
      }),
    );
  }

  function showResults(results: ResultsView): void {
    show(() =>
      createComponent(ResultsScreen, {
        i18n,
        view: results,
        gearReplay: coach.hasChange,
        onAct(action) {
          if (action === 'replayGear') return coach.showReplay(() => showResults(results));
          if (action === 'table') return void showTable(results);
          close();
          on({ type: 'results', action });
        },
      }),
    );
  }

  async function showTable(results: ResultsView): Promise<void> {
    const { TableScreen } = await import('./results/table/TableScreen.tsx');
    show(() => createComponent(TableScreen, { i18n, meet: results.table!, onBack: () => showResults(results) }));
  }

  return {
    hud,
    coach,
    showPause,
    showSettings,
    showRewind(card: RewindView): void {
      pause = null;
      show(() =>
        createComponent(RewindScreen, {
          i18n,
          view: card,
          larger: settings.largerControls,
          onAct(action) {
            // "Bigger controls" keeps the card up.
            if (action !== 'biggerControls') close();
            if (action === 'biggerControls') {
              settings.largerControls = true;
              apply();
              on({ type: 'settings' });
            }
            on({ type: 'rewind', action });
          },
        }),
      );
    },
    /** "See it again"; a second call changes what the strip already up says. */
    showReplay(shown: ReplayView): void {
      if (replaying) {
        replaying(shown);
        flush();
        return;
      }
      const [current, set] = createSignal(shown);
      show(() =>
        createComponent(ReplayScreen, {
          i18n,
          get view() {
            return current();
          },
          onAct(action) {
            if (action === 'back') close();
            on({ type: 'rewind', action });
          },
        }),
      );
      replaying = (next) => set(next);
    },
    showStop(card: StopCard): void {
      pause = null;
      stop.update(card, show);
    },
    showResults(results: ResultsView): void {
      pause = null;
      showResults(results);
    },
    /** "Look at the controls", before the first ride. `done` follows its last step or Back. */
    showControlsLesson(done: () => void): void {
      coach.showLesson(() => {
        close();
        done();
      });
    },
    /** Asked once, after level 1.1. "Show me the gears" turns the coach on. */
    showGearOffer(done: (choice: GearChoice) => void): void {
      coach.showOffer((choice) => {
        close();
        if (choice === 'show') {
          settings.gearCoach = 'learning';
          on({ type: 'settings' });
        }
        done(choice);
      });
    },
    get reduced(): boolean {
      return root.dataset.motion === 'off';
    },
    /** True while a menu covers the drive. */
    get open(): boolean {
      return open;
    },
    close(): void {
      pause = null;
      close();
    },
    destroy(): void {
      pause = null;
      close();
      coach.destroy();
      hud.destroy();
      view.dispose();
      root.remove();
    },
  };
}

export type Ui = ReturnType<typeof createUi>;
