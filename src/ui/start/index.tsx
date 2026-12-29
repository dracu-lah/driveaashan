import { createSignal, flush, For, Show } from 'solid-js';
import { render, type JSX } from '@solidjs/web';
import type { FullScreen } from '../../app/fullScreen.ts';
import { LANGS, LANGUAGE_NAMES, type I18n, type Lang } from '../../app/i18n.ts';
import type { Offline } from '../../app/offline.ts';
import type { TextKey } from '../../sim/types.ts';
import { Button } from '../parts/Button.tsx';
import { FullScreenButton } from '../parts/FullScreenButton.tsx';
import { GearButton } from '../parts/GearButton.tsx';
import { openModal } from '../parts/modal.ts';
import { AppOffers } from './AppOffers.tsx';
import { Title } from './Title.tsx';

interface TitleOptions {
  i18n: I18n;
  offline: Offline;
  fullScreen?: FullScreen;
  settings(): void;
  /** Said under the title: progress cannot be kept here. */
  note?: TextKey;
  /** Nobody has chosen a language: the limit line is said in both. */
  both?: boolean;
}

/** The title over the waiting road, with `choices` on its signpost. `choose` takes it away first. */
function showTitle({ i18n, offline, fullScreen, settings, note, both }: TitleOptions, parent: HTMLElement, choices: (choose: (next: () => void) => void) => JSX.Element): HTMLElement {
  const root = document.createElement('div');
  parent.append(root);

  const offers = () => ({ install: offline.canInstall, update: offline.updateReady });
  const [offered, setOffered] = createSignal(offers());
  const stop = offline.onChange(() => setOffered(offers()));
  offline.check();

  const choose = (next: () => void): void => {
    stop();
    root.querySelector('dialog')!.close();
    dispose();
    root.remove();
    next();
  };

  const dispose = render(
    // A first visit is for driving, and an offer needs the room: the question waits for another time.
    () => (
      <Title i18n={i18n} note={note} both={both} ask={!both && !offered().install && !offered().update}>
        {choices(choose)}
        <div class="title-settings">
          <FullScreenButton i18n={i18n} screen={fullScreen} />
          <GearButton label={i18n.t('ui.settings')} onPress={() => choose(settings)} />
        </div>
        <Show when={offered().install || offered().update}>
          <AppOffers i18n={i18n} install={offered().install} update={offered().update} offline={offline} />
        </Show>
      </Title>
    ),
    root,
  );
  flush();
  openModal(root.querySelector('dialog')!);
  return root;
}

const drills = ({ i18n, fullScreen }: TitleOptions) => (
  <Button
    arrow
    onPress={() => {
      fullScreen?.playing();
      location.search = 'drill';
    }}
  >
    {i18n.t('drill.menu')}
  </Button>
);

/** The first tap picks the language and starts: sound may only start from a tap. */
export function chooseLanguage(parent: HTMLElement, options: TitleOptions & { current: Lang | null; pick(lang: Lang): void }): void {
  const { current, pick } = options;
  const root = showTitle({ ...options, both: current === null }, parent, (choose) => (
    <>
      {/* The one screen with two amber buttons: nobody has chosen a language yet. */}
      <For each={LANGS}>
        {(lang) => (
          <Button arrow primary onPress={() => choose(() => pick(lang))}>
            <span lang={lang}>{LANGUAGE_NAMES[lang]}</span>
          </Button>
        )}
      </For>
      {/* A first visit has one thing to do: drive. The drills are offered after level 1.1. */}
      {current === null ? null : drills(options)}
    </>
  ));
  root.querySelector(`[lang="${current ?? 'en'}"]`)?.closest('button')?.focus();
}

/** The title of a later visit: on with the next level, or the route map. */
export function showHome(parent: HTMLElement, options: TitleOptions & { resume(): void; map(): void; park(): void; free(): void; friends(): void }): void {
  showTitle(options, parent, (choose) => (
    <>
      <Button arrow primary onPress={() => choose(options.resume)}>
        {options.i18n.t('ui.continue')}
      </Button>
      <Button arrow onPress={() => choose(options.map)}>
        {options.i18n.t('ui.route_map')}
      </Button>
      <Button arrow onPress={() => choose(options.park)}>
        {options.i18n.t('title.parking')}
      </Button>
      {drills(options)}
      <Button arrow onPress={() => choose(options.free)}>
        {options.i18n.t('title.free')}
      </Button>
      <Button arrow onPress={() => choose(options.friends)}>
        {options.i18n.t('title.friends')}
      </Button>
    </>
  ));
}
