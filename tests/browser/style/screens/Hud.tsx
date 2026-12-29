import { For, Show } from 'solid-js';
import { Icon } from '../../../../src/ui/parts/Icon.tsx';
import type { IconName } from '../../../../src/ui/parts/icons.ts';
import { World } from '../parts/World.tsx';
import type { Text } from '../text.ts';

const CONTROLS: { id: string; icon?: IconName; word?: string; glow?: boolean }[] = [
  { id: 'mirror-l', icon: 'sideMirrorLeft', word: 'hud.word_left_mirror' },
  { id: 'mirror-c', icon: 'insideMirror', word: 'hud.word_inside_mirror' },
  { id: 'mirror-r', icon: 'sideMirrorRight', word: 'hud.word_right_mirror' },
  { id: 'signal-l', icon: 'signLeft' },
  { id: 'look-l', icon: 'lookLeft', word: 'hud.word_look_left' },
  { id: 'look-r', icon: 'lookRight', word: 'hud.word_look_right' },
  { id: 'signal-r', icon: 'signRight' },
  { id: 'pause', icon: 'pause' },
  { id: 'horn', icon: 'horn', word: 'hud.horn' },
  { id: 'view', icon: 'view', word: 'hud.view' },
  { id: 'hand', icon: 'handbrake', word: 'hud.hand' },
  { id: 'brake', word: 'hud.brake', glow: true },
  { id: 'go', word: 'hud.go' },
];

/** The driving controls: dark, plain and still. Paper is only the instructor's hint. */
export function Hud(props: { text: Text }) {
  return (
    <main class="screen hud">
      <World view="tilted" s={46} />
      <p class="hint" role="status">{props.text.t('bend.slow_on_straight')}</p>
      <For each={CONTROLS}>
        {(control) => (
          <button type="button" class={`ctl ${control.id}`} data-glow={control.glow ? '' : undefined}>
            <Show when={control.icon}>{(icon) => <Icon name={icon()} />}</Show>
            <Show when={control.id === 'brake' || control.id === 'go'}><i class="tread" /></Show>
            <Show when={control.word}>{(word) => <span>{props.text.t(word())}</span>}</Show>
          </button>
        )}
      </For>
      <button type="button" class="ctl gear"><b>D</b><span>{props.text.t('hud.gear')}</span></button>
      <div class="steer">
        <svg viewBox="0 0 200 88" aria-hidden="true">
          <circle class="rim" cx="100" cy="35" r="25" />
          <path class="spoke" d="M100 36V56M78 32L100 36L122 32" />
          <path class="way" d="M46 25L36 35L46 45M154 25L164 35L154 45" />
        </svg>
        <span>{props.text.t('hud.slide_here')}</span>
      </div>
      <p class="speed"><b>24</b> km/h</p>
    </main>
  );
}
