import type { JSX } from '@solidjs/web';
import { Show } from 'solid-js';
import './button.css';

interface ButtonProps {
  /** The one amber button of a screen. */
  primary?: boolean;
  class?: string;
  disabled?: boolean;
  /** Key name, shown only where there is a mouse or keyboard. */
  hint?: string;
  /** An arrow board for a signpost: put these in a `.post`. */
  arrow?: boolean;
  hidden?: boolean;
  ref?: (element: HTMLButtonElement) => void;
  onPress?(): void;
  children: JSX.Element;
}

export function Button(props: ButtonProps) {
  return (
    <button
      type="button"
      class={['btn', props.class, { primary: Boolean(props.primary), arrow: Boolean(props.arrow) }]}
      disabled={props.disabled}
      hidden={props.hidden}
      ref={(element) => props.ref?.(element)}
      onClick={() => props.onPress?.()}
    >
      <Show when={props.hint}>
        <kbd aria-hidden="true">{props.hint}</kbd>
      </Show>
      <span>{props.children}</span>
    </button>
  );
}
