import type { JSX } from '@solidjs/web';
import { Show } from 'solid-js';
import { Band } from './Band.tsx';
import { Board } from './Board.tsx';
import './eave.css';
import { bindMenuKeys } from './modal.ts';
import './screen.css';

interface ScreenProps {
  name: string;
  title?: string;
  /** The title scrolls with the body, for a card with little height. */
  titleScrolls?: boolean;
  /** What Escape does; without it Escape does nothing. */
  onBack?: () => void;
  /** Key codes that go back besides Escape. */
  backKeys?: readonly string[];
  /** Fixed buttons under the body, which may scroll. */
  actions?: JSX.Element;
  children: JSX.Element;
}

/** The frame shared by the menus. It is a modal dialog: open it with `openModal`. */
export function Screen(props: ScreenProps) {
  return (
    <dialog class={`screen eave screen-${props.name}`} aria-label={props.title ?? props.name} ref={(element) => bindMenuKeys(element, () => props.onBack?.(), props.backKeys)}>
      <Show when={props.title && !props.titleScrolls}>
        <Board>{props.title}</Board>
      </Show>
      <div class="screen-body">
        <Show when={props.title && props.titleScrolls}>
          <Board>{props.title}</Board>
        </Show>
        {props.children}
      </div>
      <Band class="screen-actions">{props.actions}</Band>
    </dialog>
  );
}
