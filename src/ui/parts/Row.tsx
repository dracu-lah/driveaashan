import { Show } from 'solid-js';
import { Icon } from './Icon.tsx';
import './row.css';

interface RowProps {
  title: string;
  note?: string;
  picture?: string;
  state?: 'chosen' | 'open' | 'locked';
  onPress?(): void;
}

/** A row of a list: a picture, a name and one line. A locked one says what opens it. */
export function Row(props: RowProps) {
  return (
    <button
      type="button"
      class={['row', props.state ?? 'open']}
      aria-pressed={props.state === 'chosen' ? 'true' : undefined}
      aria-disabled={props.state === 'locked' ? 'true' : undefined}
      onClick={() => props.state !== 'locked' && props.onPress?.()}
    >
      <span class="row-picture">
        <Show when={props.picture}>{(src) => <img src={src()} alt="" />}</Show>
      </span>
      <span>
        <strong>{props.title}</strong>
        <Show when={props.note}>
          <small>{props.note}</small>
        </Show>
      </span>
      <Show when={props.state === 'chosen' || props.state === 'locked'}>
        <Icon name={props.state === 'locked' ? 'lock' : 'tick'} />
      </Show>
    </button>
  );
}
