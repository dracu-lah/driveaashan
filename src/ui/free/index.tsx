import { flush } from 'solid-js';
import { render } from '@solidjs/web';
import type { FreeRoad, FreeSetup } from '../../app/free.ts';
import type { I18n } from '../../app/i18n.ts';
import { openModal } from '../parts/modal.ts';
import { FreeScreen } from './FreeScreen.tsx';

/** Shows the free drive's choices in `parent`; either way out takes them away. */
export function showFreeDrive(parent: HTMLElement, i18n: I18n, roads: FreeRoad[], start: (setup: FreeSetup) => void, back: () => void): void {
  const root = document.createElement('div');
  parent.append(root);
  const close = (): void => {
    root.querySelector('dialog')?.close();
    dispose();
    root.remove();
  };
  const dispose = render(() => (
    <FreeScreen
      i18n={i18n}
      roads={roads}
      start={(setup) => {
        close();
        start(setup);
      }}
      back={() => {
        close();
        back();
      }}
    />
  ), root);
  flush();
  openModal(root.querySelector('dialog')!);
}
