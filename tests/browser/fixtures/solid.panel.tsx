/** One of each thing the game screens need from Solid 2. */
import { createEffect, createSignal, flush, For, onSettled, Show } from 'solid-js';
import { render } from '@solidjs/web';

interface Events {
  onPick(name: string): void;
  onCleanup(what: string): void;
}

interface PanelProps extends Events {
  names: string[];
  speedRef(element: HTMLElement): void;
}

export function Panel(props: PanelProps) {
  const [count, setCount] = createSignal(0);

  createEffect(count, (value) => {
    document.title = `count ${value}`;
  });
  onSettled(() => {
    const onKey = () => setCount((n) => n + 1);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      props.onCleanup('panel cleanup');
    };
  });

  return (
    <section>
      <button class={['count', { on: count() > 0 }]} onClick={() => setCount((n) => n + 1)}>
        {count()}
      </button>
      <Show when={props.names.length > 0} fallback={<p>No names</p>}>
        <ul>
          <For each={props.names}>
            {(name) => (
              <li>
                <button onClick={() => props.onPick(name)}>{name}</button>
              </li>
            )}
          </For>
        </ul>
      </Show>
      <output ref={props.speedRef}>0</output>
    </section>
  );
}

/** The shape `src/ui/index.ts` uses: plain functions in, a `dispose` out. */
export function mountPanel(parent: HTMLElement, events: Events) {
  const [names, setNames] = createSignal<string[]>([]);
  let speed: HTMLElement | undefined;

  const dispose = render(
    () => <Panel {...events} names={names()} speedRef={(element) => (speed = element)} />,
    parent,
  );

  return {
    add(name: string): void {
      setNames((all) => [...all, name]);
      flush();
    },
    /** Every frame: straight to the element, no signal. */
    speed(kmh: number): void {
      if (speed) speed.textContent = String(Math.round(kmh));
    },
    dispose,
  };
}
