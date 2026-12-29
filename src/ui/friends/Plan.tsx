import type { Point2 } from '../../sim/types.ts';
import { For, Show } from 'solid-js';
import { PlanCars } from './PlanCars.tsx';

export interface PlanView {
  label: string;
  bay?: { x: number; z: number; heading: number; width: number; length: number };
  solids: Point2[][];
  /** Told apart by line pattern as well as colour; `name` goes in the key. */
  ways: { name?: string; points: { x: number; z: number; heading: number }[] }[];
  /** See-through cars that go along the ways; `still` shows numbered places instead. */
  cars?: { width: number; front: number; back: number; still: boolean };
}

/** The card and the ways driven on it, seen from above. */
export function Plan(props: { view: PlanView }) {
  const box = () => {
    const { bay, ways } = props.view;
    const at = [...ways.flatMap((w) => w.points), ...(bay ? [bay] : [])];
    const xs = at.map((p) => p.x);
    const zs = at.map((p) => p.z);
    const pad = 6;
    const [x, z] = [Math.min(...xs) - pad, Math.min(...zs) - pad];
    return `${x} ${z} ${Math.max(...xs) - x + pad} ${Math.max(...zs) - z + pad}`;
  };
  const corners = (points: { x: number; z: number }[]) => points.map((p) => `${p.x},${p.z}`).join(' ');

  return (
    <figure class="friend-plan">
      <svg viewBox={box()} role="img" aria-label={props.view.label}>
        <For each={props.view.solids}>{(solid) => <polygon class="plan-solid" points={corners(solid)} />}</For>
        {props.view.bay && (
          <rect
            class="plan-bay"
            x={-props.view.bay.width / 2}
            y={-props.view.bay.length / 2}
            width={props.view.bay.width}
            height={props.view.bay.length}
            transform={`translate(${props.view.bay.x} ${props.view.bay.z}) rotate(${(props.view.bay.heading * 180) / Math.PI})`}
          />
        )}
        <For each={props.view.ways}>
          {(way, i) => (
            <>
              <polyline class={`plan-way plan-way-${i()}`} points={corners(way.points)} />
              {way.points.length > 0 && <circle class={`plan-end plan-way-${i()}`} cx={way.points.at(-1)!.x} cy={way.points.at(-1)!.z} r="0.45" />}
            </>
          )}
        </For>
        <Show when={props.view.cars}>{(car) => <PlanCars ways={props.view.ways} {...car()} />}</Show>
      </svg>
      {props.view.ways.some((w) => w.name) && (
        <figcaption>
          <For each={props.view.ways}>
            {(way, i) => (
              <span>
                <svg viewBox="0 0 40 6" aria-hidden="true">
                  <line class={`plan-way plan-way-${i()}`} x1="0" y1="3" x2="40" y2="3" />
                </svg>
                {way.name}
              </span>
            )}
          </For>
        </figcaption>
      )}
    </figure>
  );
}
