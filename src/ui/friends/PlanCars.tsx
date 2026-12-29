import { For, Show } from 'solid-js';
import { trackOf } from '../../app/followPath.ts';
import type { PlanView } from './Plan.tsx';

/** Seconds for the whole way, and the share of that both wait at the end. */
const RUN = 6;
const REST = 0.25;
/** Numbered places of the still picture. */
const PLACES = [1, 2, 3];

/** Both cars go by share of their own way, so neither arrives first. */
export function PlanCars(props: { ways: PlanView['ways']; width: number; front: number; back: number; still: boolean }) {
  const run = (element: SVGGElement, way: PlanView['ways'][number]): void => {
    const track = trackOf(way.points);
    let shown = false;
    const step = (now: number): void => {
      if (shown && !element.isConnected) return;
      shown ||= element.isConnected;
      const share = Math.min(1, (now / 1000 / RUN) % (1 + REST));
      const { x, z, heading } = track.at(share * track.length);
      element.setAttribute('transform', `translate(${x} ${z}) rotate(${(heading * 180) / Math.PI})`);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };

  return (
    <For each={props.ways}>
      {(way, i) => (
        <Show
          when={props.still}
          fallback={
            <g ref={(element) => run(element, way)}>
              <rect class={`plan-car plan-way plan-way-${i()}`} x={-props.width / 2} y={-props.front} width={props.width} height={props.front + props.back} />
            </g>
          }
        >
          <For each={PLACES}>
            {(place) => {
              const track = trackOf(way.points);
              const at = track.at((track.length * place) / PLACES.length);
              return (
                <text class={`plan-place plan-way-${i()}`} x={at.x + (i() ? 1 : -1)} y={at.z}>
                  {place}
                </text>
              );
            }}
          </For>
        </Show>
      )}
    </For>
  );
}
