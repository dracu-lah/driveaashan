import { Show } from 'solid-js';
import { SPECS } from './specs.ts';
import './pad.css';
import './wheel.css';

interface SteerPadProps {
  wheel: boolean;
  bars: boolean;
  word: string;
  nubRef: (element: HTMLElement) => void;
  wheelRef: (element: HTMLElement) => void;
}

/** What is shown inside the steering control: a wheel or bars to turn, or the slide area. */
export function SteerPad(props: SteerPadProps) {
  return (
    <Show when={!props.wheel} fallback={<Wheel {...props} />}>
    <span class="pad" data-keys={SPECS.steer.keys} aria-hidden="true">
      <svg class="ways" viewBox="0 0 200 88">
        <path d="M46 25L36 35L46 45M154 25L164 35L154 45" />
      </svg>
      <svg class="nub" viewBox="0 0 50 50" ref={(element) => props.nubRef(element as unknown as HTMLElement)}>
        <Show
          when={props.bars}
          fallback={
            <>
              <circle cx="25" cy="25" r="22" />
              <path d="M25 26V46M3 22L25 26L47 22" />
            </>
          }
        >
          {/* A handlebar: two grips, bent down to the stem. */}
          <path d="M4 16H14L19 27H31L36 16H46M25 27V43" />
        </Show>
      </svg>
      <span class="word">{props.word}</span>
    </span>
    </Show>
  );
}

/** A shape in the controls' dark over a slightly wider one in paper, which is its edge. */
function Part(props: { class: string; d: string }) {
  return (
    <>
      <path class={`${props.class} wheel-edge`} d={props.d} />
      <path class={`${props.class} wheel-body`} d={props.d} />
    </>
  );
}

function Wheel(props: SteerPadProps) {
  return (
    <span class="pad" data-keys={SPECS.steer.keys} aria-hidden="true">
      <svg class="wheel" viewBox="0 0 100 100" ref={(element) => props.wheelRef(element as unknown as HTMLElement)}>
        <Show
          when={props.bars}
          fallback={
            <>
              <Part class="wheel-rim" d="M7 50a43 43 0 1 0 86 0a43 43 0 1 0-86 0" />
              <Part class="wheel-spoke" d="M9 50H36M64 50H91M36 50a14 14 0 1 0 28 0a14 14 0 1 0-28 0" />
              <path class="wheel-mark" d="M50 3V13" />
            </>
          }
        >
          {/* Seen from the saddle: two grips on a bar that dips to the stem. */}
          <Part class="wheel-spoke" d="M24 50L38 42H62L76 50M50 42V64" />
          <Part class="wheel-grip" d="M9 50H24M76 50H91" />
          <path class="wheel-mark" d="M50 22V30" />
        </Show>
      </svg>
      <span class="word">{props.word}</span>
    </span>
  );
}
