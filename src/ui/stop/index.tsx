/** The Double Stop's sheet: one dialog for the whole scene, its words replaced as it goes. */
import { createComponent, type JSX } from '@solidjs/web';
import { createSignal, flush } from 'solid-js';
import type { I18n } from '../../app/i18n.ts';
import type { StopCard } from '../../app/stopScene.ts';
import { StopScreen } from './StopScreen.tsx';

export function createStopMenu(i18n: I18n, onAct: (action: 'tap' | 'skip' | 'go') => void) {
  let set: ((card: StopCard) => void) | null = null;
  return {
    update(card: StopCard, show: (draw: () => JSX.Element) => void): void {
      if (set) {
        set(card);
        flush();
        return;
      }
      const [current, setCurrent] = createSignal(card);
      // `show` closes what was open first, and that resets this.
      show(() =>
        createComponent(StopScreen, {
          i18n,
          get card() {
            return current();
          },
          onAct,
        }),
      );
      set = (next) => void setCurrent(() => next);
    },
    reset(): void {
      set = null;
    },
  };
}
