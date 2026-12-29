/** What to drive. A car is for the lessons; a two-wheeler or an auto starts its free ride. */
import { For } from 'solid-js';
import type { I18n } from '../../app/i18n.ts';
import { Button } from '../parts/Button.tsx';
import { Row } from '../parts/Row.tsx';
import { Screen } from '../parts/Screen.tsx';
import { PICTURES } from './pictures.ts';
import './vehicles.css';

export type VehicleChoice = 'small' | 'larger' | 'scooter' | 'motorcycle' | 'auto' | 'bus' | 'lorry' | 'free' | 'freeLoaded' | 'roam';

interface VehiclesProps {
  i18n: I18n;
  chosen: Exclude<VehicleChoice, 'free' | 'freeLoaded' | 'roam'>;
  /** The level that opens the larger car, or null once it is open. */
  largerAfter: number | null;
  pick(choice: VehicleChoice): void;
  back(): void;
}

export function VehiclesScreen(props: VehiclesProps) {
  const t = (key: string, params?: Record<string, number>) => props.i18n.t(key, params);
  const rows = () => {
    const ridden = props.chosen !== 'small' && props.chosen !== 'larger';
    const vehicles = (['small', 'larger', 'scooter', 'motorcycle', 'auto', 'bus', 'lorry'] as const).map((id) => {
      const locked = id === 'larger' && props.largerAfter !== null;
      return {
        id: id as VehicleChoice,
        title: t(`vehicles.${id}`),
        picture: PICTURES[id],
        // Only a locked one has something to say: the rows must all fit a phone.
        note: locked ? t('map.first', { n: props.largerAfter! }) : undefined,
        state: locked ? ('locked' as const) : id === props.chosen ? ('chosen' as const) : ('open' as const),
      };
    });
    // The free ride is on the chosen vehicle.
    const free = { id: 'free' as VehicleChoice, title: t('vehicles.free_ride'), picture: PICTURES[props.chosen], state: 'open' as const };
    const loaded = { ...free, id: 'freeLoaded' as VehicleChoice, title: t('vehicles.free_loaded') };
    // The bus and the lorry have no town; the car has no free ride, so its free drive has both roads.
    const roam = { ...free, id: 'roam' as VehicleChoice, title: t(ridden ? 'vehicles.roam_town' : 'vehicles.roam') };
    const rides = ridden ? [free, ...(props.chosen === 'lorry' ? [loaded] : [])] : [];
    return [...vehicles, ...rides, ...(props.chosen === 'bus' || props.chosen === 'lorry' ? [] : [roam])];
  };
  return (
    <Screen name="vehicles" title={t('vehicles.title')} onBack={props.back} actions={<Button onPress={props.back}>{t('ui.back')}</Button>}>
      <For each={rows()}>{(row) => <Row {...row} onPress={() => props.pick(row.id)} />}</For>
    </Screen>
  );
}
