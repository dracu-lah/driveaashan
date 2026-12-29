/** The direction board at the end of a pass: the next part of the town drive is chosen here. */
import { flush, For, Show } from 'solid-js';
import { render } from '@solidjs/web';
import type { I18n } from '../../app/i18n.ts';
import type { Way } from '../../app/levelSession.ts';
import type { TextKey } from '../../sim/types.ts';
import { Button } from '../parts/Button.tsx';
import { openModal } from '../parts/modal.ts';
import { Screen } from '../parts/Screen.tsx';
import './board.css';

interface BoardView {
  levelId: string;
  ways: Way[];
  /** The way the signal asks for; straight on with no signal. */
  chosen: Way['way'];
  /** The car stands with its signal for `chosen`. */
  signalled: boolean;
  pick(pass: string): void;
}

/** Shows the board in `parent`. "Back" puts it away and leaves "Carry on" to bring it again. */
export function showBoard(parent: HTMLElement, i18n: I18n, view: BoardView): () => void {
  const root = document.createElement('div');
  parent.append(root);
  const close = (): void => {
    root.querySelector('dialog')!.close();
    dispose();
    root.remove();
  };
  /** Painted arrows, one for each way. */
  const ARROWS = {
    left: 'M34 40V24Q34 16 26 16H18V8L4 20L18 32V24H26V40Z',
    straight: 'M20 40V20H12L24 4L36 20H28V40Z',
    right: 'M14 40V24Q14 16 22 16H30V8L44 20L30 32V24H22V40Z',
  };
  /** A level may name where a way leads; without a name the direction stands alone. */
  const label = ({ way, pass }: Way): string => {
    const place = `level.${view.levelId.replace('.', '_')}.way.${pass}` as TextKey;
    const to = i18n.t(`town.board.${way}`);
    return i18n.line(place) ? `${to}: ${i18n.t(place)}` : to;
  };
  const dispose = render(
    () => (
      <Screen
        name="way"
        title={i18n.t('town.board.title')}
        onBack={close}
        actions={<Button onPress={close}>{i18n.t('ui.back')}</Button>}
      >
        <div class="way-board">
          <For each={view.ways}>
            {(way) => (
              <Button
                primary={way.way === view.chosen}
                class={`way-to way-to-${way.way}`}
                onPress={() => {
                  close();
                  view.pick(way.pass);
                }}
              >
                <svg viewBox="0 0 48 44" aria-hidden="true">
                  <path d={ARROWS[way.way]} />
                </svg>
                <span>{label(way)}</span>
                {/* A mark and words: the colour alone tells some eyes nothing. */}
                <Show when={view.signalled && way.way === view.chosen}>
                  <small>✓ {i18n.t('town.board.signal')}</small>
                </Show>
              </Button>
            )}
          </For>
        </div>
        <p class="way-note">{i18n.t('town.board.note')}</p>
      </Screen>
    ),
    root,
  );
  flush();
  const dialog = root.querySelector('dialog')!;
  openModal(dialog);
  const focus = (way: Way['way']): boolean => {
    const button = dialog.querySelector<HTMLElement>(`.way-to-${way}`);
    button?.focus();
    return !!button;
  };
  const KEYS: Partial<Record<string, Way['way']>> = { ArrowLeft: 'left', ArrowUp: 'straight', ArrowRight: 'right' };
  // An arrow points at its own way, so the menus' stepping is not wanted for these three.
  dialog.addEventListener(
    'keydown',
    (event) => {
      const way = KEYS[event.key];
      if (!way || !focus(way)) return;
      event.preventDefault();
      event.stopPropagation();
    },
    true,
  );
  // A tap beside the board leaves the keys and the gamepad on a way.
  dialog.addEventListener('click', (event) => {
    if (!(event.target as Element).closest('button')) focus(view.chosen);
  });
  focus(view.chosen);
  return close;
}
