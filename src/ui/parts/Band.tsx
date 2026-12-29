import { Show } from 'solid-js';
import type { JSX } from '@solidjs/web';
import { Bush, Palm } from './Plants.tsx';
import './band.css';

/** The buttons of a sheet, on a banana-leaf band. `plants` draws them at its ends, which the buttons must clear. */
export function Band(props: { class?: string; plants?: boolean; car?: string; children?: JSX.Element }) {
  return (
    <footer class={['leaf-band', props.class]}>
      <Show when={props.plants}>
        <svg class="dressing left" viewBox="0 0 150 100" aria-hidden="true">
          <Palm x={62} y={74} size={0.55} />
          <Bush x={30} y={78} size={0.7} />
          <Bush x={8} y={96} />
        </svg>
        <svg class="dressing right" viewBox="0 0 150 100" aria-hidden="true">
          <Bush x={92} y={72} size={0.8} />
          <Bush x={134} y={92} size={1.2} />
        </svg>
      </Show>
      <Show when={props.car}>{(car) => <img class="parked" src={car()} alt="" />}</Show>
      {props.children}
    </footer>
  );
}
