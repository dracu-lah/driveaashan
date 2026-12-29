/**
 * The chapter as a road with kilometre stones. The land is
 * drawn: it is not a map of any place. A card or panel opens over it.
 */
import { createSignal, flush, For, Show } from 'solid-js';
import type { FullScreen } from '../../app/fullScreen.ts';
import type { I18n } from '../../app/i18n.ts';
import type { TextKey } from '../../sim/types.ts';
import { PICTURES } from '../vehicles/pictures.ts';
import { MorePanel, type Parts } from '../more/MorePanel.tsx';
import { Button } from '../parts/Button.tsx';
import { FullScreenButton } from '../parts/FullScreenButton.tsx';
import { GearButton } from '../parts/GearButton.tsx';
import { Icon } from '../parts/Icon.tsx';
import { LampStar } from '../parts/LampStar.tsx';
import { Milestone, type Stop } from '../parts/Milestone.tsx';
import { bindMenuKeys, openModal } from '../parts/modal.ts';
import { VehiclesScreen, type VehicleChoice } from '../vehicles/VehiclesScreen.tsx';
import { Land } from './Land.tsx';
import { PLACES, TOWN_PLACES } from './places.ts';
import { StopCard, type StopView } from './StopCard.tsx';
import type { DriveOptions } from '../../app/play.ts';
import './map.css';

export interface MapStop extends StopView {
  /** Left with "Come back later" and not finished since. */
  comeBack: boolean;
  next: boolean;
}

export interface RouteMapProps {
  i18n: I18n;
  fullScreen?: FullScreen;
  stops: MapStop[];
  /** Set where there is a town page: which one this is, and the way to the other. */
  page?: { town: boolean; turn(): void };
  /** Absent until there is a choice of vehicle. */
  vehicles?: { chosen: 'small' | 'larger' | 'scooter' | 'motorcycle' | 'auto' | 'bus' | 'lorry'; largerAfter: number | null };
  /** Absent for a new player: no "More". */
  parts?: Parts;
  drive(id: string, options: DriveOptions): void;
  openAll(): void;
  vehicle(choice: VehicleChoice): void;
  settings(): void;
  back(): void;
}

export function RouteMap(props: RouteMapProps) {
  const t = (key: TextKey, params?: Record<string, string | number>) => props.i18n.t(key, params);
  const [panel, setPanel] = createSignal<'more' | 'vehicles' | StopView | null>(null);
  let root!: HTMLDialogElement;
  let holder!: HTMLDivElement;
  let opener: HTMLElement | null = null;

  const open = (shown: 'more' | 'vehicles' | StopView): void => {
    opener = document.activeElement as HTMLElement | null;
    setPanel(() => shown);
    flush();
    openModal(holder.querySelector('dialog')!);
  };
  const close = (): void => {
    holder.querySelector('dialog')!.close();
    setPanel(null);
    flush();
    opener?.focus();
  };
  const stopCard = () => {
    const shown = panel();
    return typeof shown === 'object' ? shown : null;
  };

  const places = () => (props.page?.town ? TOWN_PLACES : PLACES);
  /** How many stops the small styles are chosen for. The town's places are set for ten, however many are built. */
  const tight = () => (props.page?.town ? TOWN_PLACES.length : props.stops.length);
  const picture = () => PICTURES[props.vehicles?.chosen ?? 'small'];

  const state = (stop: MapStop): Stop['state'] => (stop.needs ? 'locked' : stop.next ? 'next' : stop.stars ? 'done' : 'open');
  const milestone = (stop: MapStop, at: number): Stop => ({
    n: stop.n,
    name: t(stop.title),
    state: state(stop),
    stars: stop.stars,
    reason: stop.comeBack ? t('rewind.later') : undefined,
    ...places()[at]!,
  });
  /** The car stands beside the next stop, on the side with more room. */
  const carPlace = () => {
    const at = Math.max(0, props.stops.findIndex((stop) => stop.next));
    const { wide, tall } = places()[at]!;
    const side = (x: number) => (x > 50 ? -1 : 1);
    return `--wx:${wide[0]}%;--wy:${wide[1]}%;--ws:${side(wide[0])};--tx:${tall[0]}%;--ty:${tall[1]}%;--ts:${side(tall[0])}`;
  };
  const stars = () => props.stops.reduce((sum, stop) => sum + stop.stars, 0);

  return (
    <>
      <dialog class={['route-map', { full: tight() > 6, ten: tight() > 8, paged: !!props.page }]} aria-label={t('ui.route_map')} ref={(element) => ((root = element), bindMenuKeys(root, () => props.back()))}>
        <Land town={props.page?.town} />
        <header>
          <Show when={props.vehicles}>
            {(vehicles) => (
              <button type="button" class="vehicle" onClick={() => open('vehicles')}>
                <img src={picture()} alt="" />
                <span>{t(`vehicles.${vehicles().chosen}`)}</span>
                <Icon name="arrowRight" />
              </button>
            )}
          </Show>
          <Show when={props.page}>
            {(page) => (
              <button type="button" class="page" onClick={() => page().turn()}>
                {t(page().town ? 'map.page.village' : 'map.page.town')}
                <Icon name="arrowRight" />
              </button>
            )}
          </Show>
          <span class="count" role="img" aria-label={t('map.stars', { n: stars(), of: props.stops.length * 3 })}>
            <LampStar lit size={28} /> {stars()} / {props.stops.length * 3}
          </span>
          <GearButton label={t('ui.settings')} onPress={() => props.settings()} />
        </header>
        <For each={props.stops}>
          {(stop, at) => (
            <Milestone
              stop={milestone(stop, at())}
              next={t('ui.next')}
              onPress={() => open(stop)}
            />
          )}
        </For>
        <img class="car" src={picture()} alt="" style={carPlace()} />
        <div class="foot">
          <div class="corner">
            <Show when={props.parts}>
              <Button class="map-more" onPress={() => open('more')}>
                {t('more.title')}
              </Button>
            </Show>
            <FullScreenButton i18n={props.i18n} screen={props.fullScreen} />
          </div>
          <p class="strip">{t('map.note')}</p>
        </div>
      </dialog>
      <div ref={(element) => (holder = element)}>
        <Show when={panel() === 'more'}>
          <MorePanel i18n={props.i18n} parts={props.parts!} back={close} />
        </Show>
        <Show when={panel() === 'vehicles'}>
          <VehiclesScreen i18n={props.i18n} {...props.vehicles!} pick={(choice) => props.vehicle(choice)} back={close} />
        </Show>
        <Show when={stopCard()}>
          {(stop) => (
            <StopCard i18n={props.i18n} stop={stop()} drive={(options) => props.drive(stop().id, options)} openAll={() => props.openAll()} back={close} />
          )}
        </Show>
      </div>
    </>
  );
}
