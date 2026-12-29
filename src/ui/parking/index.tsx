import { createSignal, flush } from 'solid-js';
import { render } from '@solidjs/web';
import type { I18n } from '../../app/i18n.ts';
import { Parking } from './Parking.tsx';

export type HelperState = 'off' | 'come' | 'quiet';

/** What the parking ground adds to the drive's screen. Setting an unchanged value costs nothing. */
export function showParking(parent: HTMLElement, i18n: I18n, walk: () => void) {
  const root = document.createElement('div');
  parent.append(root);
  const [canWalk, setCanWalk] = createSignal(false);
  const [walking, setWalking] = createSignal(false);
  const [helper, setHelper] = createSignal<HelperState>('off');
  const [turn, setTurn] = createSignal<'left' | 'right'>();
  const dispose = render(() => <Parking i18n={i18n} canWalk={canWalk()} walking={walking()} helper={helper()} turn={turn()} walk={walk} />, root);
  return {
    canWalk: (on: boolean): void => void setCanWalk(on),
    walking(on: boolean): void {
      setWalking(on);
      flush();
    },
    helper: (state: HelperState): void => void setHelper(state),
    /** The way the wheel is to go now, drawn over it. */
    turn: (way?: 'left' | 'right'): void => void setTurn(way),
    close(): void {
      dispose();
      root.remove();
    },
  };
}

export type ParkingPanel = ReturnType<typeof showParking>;
