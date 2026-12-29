/** Asked once, after the language: one tap says what the player drives and with which gears. */
import { For, flush } from 'solid-js';
import { render } from '@solidjs/web';
import type { I18n } from '../../app/i18n.ts';
import type { Settings } from '../../app/save.ts';
import { openModal } from '../parts/modal.ts';
import { Row } from '../parts/Row.tsx';
import { Screen } from '../parts/Screen.tsx';
import { PICTURES } from '../vehicles/pictures.ts';
import './askVehicle.css';

export interface Answer {
  vehicle: Settings['vehicle'];
  gearbox: Settings['gearbox'];
}

/** The car without gears comes first: it takes the focus, and Escape picks it. */
const CHOICES = [
  { name: 'ask.car_auto', picture: 'small', vehicle: 'car', gearbox: 'auto' },
  { name: 'ask.car_manual', picture: 'small', vehicle: 'car', gearbox: 'manual' },
  { name: 'vehicles.scooter', picture: 'scooter', vehicle: 'scooter', gearbox: 'auto' },
  { name: 'vehicles.motorcycle', picture: 'motorcycle', vehicle: 'motorcycle', gearbox: 'manual' },
  { name: 'vehicles.auto', picture: 'auto', vehicle: 'auto', gearbox: 'manual' },
  { name: 'vehicles.bus', picture: 'bus', vehicle: 'bus', gearbox: 'manual' },
  { name: 'vehicles.lorry', picture: 'lorry', vehicle: 'lorry', gearbox: 'manual' },
] as const;

export function askVehicle(parent: HTMLElement, i18n: I18n, pick: (answer: Answer) => void): void {
  const root = document.createElement('div');
  parent.append(root);
  const choose = ({ vehicle, gearbox }: Answer): void => {
    root.querySelector('dialog')!.close();
    dispose();
    root.remove();
    pick({ vehicle, gearbox });
  };
  const dispose = render(
    () => (
      <Screen name="ask" title={i18n.t('ask.title')} onBack={() => choose(CHOICES[0])}>
        <For each={CHOICES}>{(row) => <Row title={i18n.t(row.name)} picture={PICTURES[row.picture]} onPress={() => choose(row)} />}</For>
      </Screen>
    ),
    root,
  );
  flush();
  openModal(root.querySelector('dialog')!);
}
