import { createSignal, flush, For } from 'solid-js';
import { render, type JSX } from '@solidjs/web';
import { Hud } from './hud/Hud.tsx';
import type { HudModel } from './hud/index.ts';
import { openModal } from './parts/modal.ts';

interface Menu {
  draw(): JSX.Element;
}

/** The HUD, with at most one menu over it. */
export function mountUi(root: HTMLElement, hud: HudModel) {
  const [menu, setMenu] = createSignal<Menu[]>([]);
  // The title and the map are dialogs beside this layer; only its own are closed here.
  let layer!: HTMLDivElement;
  const dispose = render(
    () => (
      <>
        <Hud model={hud} />
        <div class="menu-layer" ref={(element) => (layer = element)}>
          <For each={menu()}>{(item) => item.draw()}</For>
        </div>
      </>
    ),
    root,
  );
  const close = (): void => {
    // Closing before removing hands the focus back to where it was.
    layer.querySelector('dialog')?.close();
    setMenu([]);
    flush();
  };

  return {
    show(draw: () => JSX.Element): void {
      close();
      setMenu([{ draw }]);
      flush();
      openModal(layer.querySelector('dialog')!);
    },
    close,
    dispose,
  };
}
