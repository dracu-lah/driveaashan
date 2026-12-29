import { For, Show } from 'solid-js';
import { Icon } from './Icon.tsx';
import { LampStar } from './LampStar.tsx';
import './milestone.css';

export interface Stop {
  n: number;
  name: string;
  state: 'done' | 'next' | 'open' | 'locked';
  stars?: number;
  /** What opens a locked stop. */
  reason?: string;
  /** Place on the map in percent, lying and upright. */
  wide: [number, number];
  tall: [number, number];
}

/** A stop of the route: a roadside kilometre stone with its name on a paper tag. */
export function Milestone(props: { stop: Stop; next: string; onPress?(): void }) {
  const place = () => {
    const { wide, tall } = props.stop;
    return `--wx:${wide[0]}%;--wy:${wide[1]}%;--tx:${tall[0]}%;--ty:${tall[1]}%`;
  };
  return (
    <button type="button" class={['stop', props.stop.state]} style={place()} onClick={() => props.onPress?.()}>
      <Show when={props.stop.state === 'next'}>
        <span class="flag">{props.next}</span>
      </Show>
      <span class="stone">
        <span class="cap" />
        <b>{props.stop.n}</b>
        <Show when={props.stop.state === 'locked'}>
          <Icon name="lock" />
        </Show>
      </span>
      <span class="tag">
        <span>{props.stop.name}</span>
        <Show when={props.stop.reason}>
          <small>{props.stop.reason}</small>
        </Show>
        <Show when={props.stop.state === 'done'}>
          <span class="stars">
            <For each={[1, 2, 3]}>{(i) => <LampStar lit={i <= (props.stop.stars ?? 0)} size={20} />}</For>
          </span>
        </Show>
      </span>
    </button>
  );
}
