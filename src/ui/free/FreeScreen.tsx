/** Where and when to drive freely. */
import { createSignal, For, Show } from 'solid-js';
import type { FreeRoad, FreeSetup } from '../../app/free.ts';
import type { I18n } from '../../app/i18n.ts';
import { Button } from '../parts/Button.tsx';
import { Row } from '../parts/Row.tsx';
import { Screen } from '../parts/Screen.tsx';
import { Toggle } from '../parts/Toggle.tsx';
import './free.css';

interface FreeProps {
  i18n: I18n;
  /** More than one only where the vehicle has no free ride of its own on the village road. */
  roads: FreeRoad[];
  start(setup: FreeSetup): void;
  back(): void;
}

export function FreeScreen(props: FreeProps) {
  const t = (key: string) => props.i18n.t(key);
  const [road, setRoad] = createSignal<FreeRoad>(props.roads[0]!);
  const [night, setNight] = createSignal(false);
  const [rain, setRain] = createSignal(false);
  const state = (chosen: boolean) => (chosen ? ('chosen' as const) : ('open' as const));
  return (
    <Screen
      name="free"
      title={t('free.title')}
      onBack={props.back}
      actions={
        <>
          <Button onPress={props.back}>{t('ui.back')}</Button>
          <Button primary onPress={() => props.start({ road: road(), night: night(), rain: rain() })}>{t('free.start')}</Button>
        </>
      }
    >
      <p class="free-note">{t('free.note')}</p>
      <Show when={props.roads.length > 1}>
        <div class="free-roads">
          <For each={props.roads}>{(id) => <Row title={t(`free.${id}`)} state={state(road() === id)} onPress={() => setRoad(id)} />}</For>
        </div>
      </Show>
      <div class="free-switches">
        <Toggle name="night" label={t('free.night')} checked={night()} onToggle={setNight} />
        <Toggle name="rain" label={t('free.rain')} checked={rain()} onToggle={setRain} />
      </div>
    </Screen>
  );
}
