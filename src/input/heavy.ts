/**
 * What only a bus or a lorry has: "hold speed", which stays on until pressed
 * again, and the door.
 */
import type { Door } from '../sim/types.ts';
import { isKey } from './keys.ts';

export type HeavyControl = 'holdSpeed' | 'door';

export function createHeavyInput(target: Window, on: () => boolean) {
  let hold = false;
  /** What was last asked of the door, so that the next press asks the other. */
  let door: Door = 'closed';
  let asked: Door | null = null;

  const press = (control: HeavyControl): void => {
    if (control === 'holdSpeed') hold = !hold;
    else asked = door = door === 'closed' ? 'open' : 'closed';
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    const control = (['holdSpeed', 'door'] as const).find((name) => isKey(name, event.code));
    if (!control || !on() || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target instanceof Element && event.target.closest('input, select, textarea')) return;
    event.preventDefault();
    if (!event.repeat) press(control);
  };
  target.addEventListener('keydown', onKeyDown);

  return {
    /** On the way down, so a second thumb works while the first one steers. */
    attach(element: HTMLElement, control: HeavyControl): () => void {
      const down = (event: PointerEvent): void => {
        event.preventDefault();
        press(control);
      };
      element.addEventListener('pointerdown', down);
      return () => element.removeEventListener('pointerdown', down);
    },
    get holdSpeed(): boolean {
      return hold;
    },
    /** The door as the vehicle has it, which a level may start open. */
    seeDoor(real: Door): void {
      if (asked === null) door = real;
    },
    /** The door request, once. */
    door(): Door | null {
      const request = asked;
      asked = null;
      return request;
    },
    reset(): void {
      hold = false;
      door = 'closed';
      asked = null;
    },
    destroy(): void {
      target.removeEventListener('keydown', onKeyDown);
    },
  };
}
