import { createSignal, onCleanup, Show } from 'solid-js';
import type { FullScreen } from '../../app/fullScreen.ts';
import type { I18n } from '../../app/i18n.ts';
import { Icon } from './Icon.tsx';
import './gearButton.css';

/** In and out of full screen: the gear button's twin. Absent where the browser has no full screen. */
export function FullScreenButton(props: { i18n: I18n; screen?: FullScreen }) {
  const [full, setFull] = createSignal(props.screen?.full ?? false);
  const stop = props.screen?.onChange(() => setFull(props.screen!.full));
  onCleanup(() => stop?.());
  return (
    <Show when={props.screen?.available}>
      <button
        type="button"
        class="gear-button fullscreen-button"
        aria-label={props.i18n.t(full() ? 'ui.leave_full_screen' : 'ui.full_screen')}
        onClick={() => props.screen!.toggle()}
      >
        <Icon name={full() ? 'fullScreenExit' : 'fullScreen'} />
      </button>
    </Show>
  );
}
