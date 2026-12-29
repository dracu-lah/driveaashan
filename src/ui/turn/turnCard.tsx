/** "Turn your phone sideways": goes away once it is turned, or for good with "Play upright". */
import { createSignal, flush, Show } from 'solid-js';
import { render } from '@solidjs/web';
import type { FullScreen } from '../../app/fullScreen.ts';
import type { I18n } from '../../app/i18n.ts';
import { Button } from '../parts/Button.tsx';
import { openModal } from '../parts/modal.ts';
import { Screen } from '../parts/Screen.tsx';
import './turnCard.css';

/** A phone upright, and the way it turns. */
const PICTURE =
  '<svg viewBox="0 0 96 96" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">' +
  '<g class="phone"><rect x="32" y="18" width="32" height="60" rx="7" /><path d="M43 70h10" /></g>' +
  '<path d="M70 18a32 32 0 0 1 14 22m-9-5 9 6 5-10" /></svg>';

export function showTurnCard(parent: HTMLElement, i18n: I18n, screen: FullScreen, upright: () => void, gone: () => void): void {
  const root = document.createElement('div');
  root.className = 'vd-ui';
  root.lang = i18n.lang;
  parent.append(root);
  const held = matchMedia('(orientation: portrait)');
  // In full screen the browser may turn the picture by itself.
  const [offered, setOffered] = createSignal(screen.available && !screen.full);
  const stop = screen.onChange(() => setOffered(screen.available && !screen.full));
  const close = (): void => {
    stop();
    held.removeEventListener('change', close);
    root.querySelector('dialog')!.close();
    dispose();
    root.remove();
    gone();
  };
  const dispose = render(
    () => (
      <Screen
        name="turn"
        actions={
          <>
            <Button
              onPress={() => {
                upright();
                close();
              }}
            >
              {i18n.t('turn.upright')}
            </Button>
            <Show when={offered()}>
              <Button primary class="fullscreen-button" onPress={() => screen.toggle()}>
                {i18n.t('ui.full_screen')}
              </Button>
            </Show>
          </>
        }
      >
        <span class="picture" innerHTML={PICTURE} />
        <p>{i18n.t('turn.title')}</p>
      </Screen>
    ),
    root,
  );
  flush();
  openModal(root.querySelector('dialog')!);
  held.addEventListener('change', close);
}
