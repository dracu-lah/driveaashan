import { Show } from 'solid-js';
import { LampStar } from './LampStar.tsx';
import './starRow.css';

interface StarRowProps {
  got: boolean;
  label: string;
  /** Read out instead of the filled or empty star. */
  status: string;
  /** For a missing star: the one habit to practise. */
  note?: string;
  /** Place in its list, which sets when it fills. */
  index: number;
}

export function StarRow(props: StarRowProps) {
  return (
    <li class={['star-row', { got: props.got }]} style={`--index:${props.index}`}>
      <LampStar lit={props.got} size={56} />
      <strong>{props.label}</strong>
      <span class="sr">{props.status}</span>
      <Show when={!props.got && props.note}>
        <span class="habit">{props.note}</span>
      </Show>
    </li>
  );
}
