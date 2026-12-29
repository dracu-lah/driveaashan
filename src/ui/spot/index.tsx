/** Puts one screen of "Spot the danger" up at a time. */
import { render, type JSX } from '@solidjs/web';
import { flush } from 'solid-js';
import { openModal } from '../parts/modal.ts';

export function createSpotScreens(parent: HTMLElement) {
  const holder = document.createElement('div');
  parent.append(holder);
  let dispose = (): void => {};

  const clear = (): void => {
    holder.querySelector('dialog')?.close();
    dispose();
    dispose = () => {};
    holder.replaceChildren();
  };

  return {
    show(draw: () => JSX.Element): void {
      clear();
      dispose = render(draw, holder);
      flush();
      openModal(holder.querySelector('dialog')!);
    },
    close(): void {
      clear();
      holder.remove();
    },
  };
}
