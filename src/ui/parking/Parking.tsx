import { Show } from 'solid-js';
import type { I18n } from '../../app/i18n.ts';
import { Button } from '../parts/Button.tsx';
import type { HelperState } from './index.tsx';
import './parking.css';

export function Parking(props: { i18n: I18n; canWalk: boolean; walking: boolean; helper: HelperState; turn?: 'left' | 'right'; walk(): void }) {
  return (
    <div class="yard" data-walking={props.walking ? '' : undefined}>
      <Button class="yard-walk" hidden={!props.canWalk && !props.walking} onPress={() => props.walk()}>
        {props.i18n.t(props.walking ? 'park.back' : 'park.walk')}
      </Button>
      <Show when={props.turn && !props.walking}>
        <svg class="yard-turn" data-way={props.turn} viewBox="0 0 64 40" aria-hidden="true">
          <path d="M56 36C54 18 42 9 22 10" />
          <path d="M28 2L10 11L27 21Z" />
        </svg>
      </Show>
      {/* The helper's voice for the eyes: the hand waves while he calls and stands flat when he stops. */}
      <Show when={props.helper !== 'off'}>
        <div class="yard-helper" data-state={props.helper} role="status">
          <svg viewBox="0 0 32 32" aria-hidden="true">
            <path d="M10 30c-3-4-6-8-7-11 0-2 2-3 4-1l2 3V7c0-3 4-3 4 0v8V4c0-3 4-3 4 0v11V6c0-3 4-3 4 0v10V10c0-3 4-3 4 0v11c0 4-2 7-4 9z" />
          </svg>
          <span>{props.i18n.t(props.helper === 'come' ? 'park.come' : 'park.quiet')}</span>
        </div>
      </Show>
    </div>
  );
}
