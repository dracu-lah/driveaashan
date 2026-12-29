import { Show } from 'solid-js';
import './timeline.css';

/** The replay as a line, with where the other could first see the player and where the tap fell. */
export function Timeline(props: { first: number; firstLabel: string; tap?: number; tapLabel: string }) {
  const at = (share: number) => `inset-inline-start:${Math.round(share * 100)}%`;
  return (
    <div class="timeline">
      <div class="track" aria-hidden="true">
        <i class="first" style={at(props.first)} />
        <Show when={props.tap !== undefined}>
          <i class="tap" style={at(props.tap!)} />
        </Show>
      </div>
      <p>
        <span class="first">{props.firstLabel}</span>
        <Show when={props.tap !== undefined}>
          <span class="tap">{props.tapLabel}</span>
        </Show>
      </p>
    </div>
  );
}
