/**
 * The four parts, beside the map. A part without anything
 * to do yet has no row. Parking opens its levels in the same panel.
 */
import { createSignal, flush, For, Show } from 'solid-js';
import type { I18n } from '../../app/i18n.ts';
import type { TextKey } from '../../sim/types.ts';
import { Button } from '../parts/Button.tsx';
import { LampStar } from '../parts/LampStar.tsx';
import { Row } from '../parts/Row.tsx';
import { Screen } from '../parts/Screen.tsx';
import './more.css';

export interface Parts {
  basic?: { drills(): void };
  busy?: () => void;
  /** The busy road has no bus or lorry, so those drivers get a car there. */
  busyByCar?: boolean;
  /** Sayippu drives, the learner brakes; and the signal notebook. */
  sayippu?: () => void;
  parking?: { levels: { id: string; title: TextKey; stars: number }[]; pick(id: string): void };
  /** "Spot the danger": clips to watch. */
  spot?: () => void;
  /** The games for two or more on one phone: the row shows once there is something to open. */
  friends?: () => void;
}

export function MorePanel(props: { i18n: I18n; parts: Parts; back(): void }) {
  const t = (key: TextKey) => props.i18n.t(key);
  const [inside, setShown] = createSignal(false);
  let body!: HTMLDivElement;
  /** The rows are replaced, so focus goes to the first of the new ones. */
  const setInside = (parking: boolean): void => {
    setShown(parking);
    flush();
    body.querySelector<HTMLElement>('.row')?.focus();
  };
  const back = () => (inside() ? setInside(false) : props.back());
  const rows = (): { part: unknown; title: TextKey; note?: TextKey; open(): void }[] =>
    [
      { part: props.parts.basic, title: 'drill.menu', open: () => props.parts.basic!.drills() },
      { part: props.parts.busy, title: 'more.busy', note: props.parts.busyByCar ? 'more.busy_car' : 'more.busy_note', open: () => props.parts.busy!() },
      { part: props.parts.sayippu, title: 'coach.title', note: 'coach.note', open: () => props.parts.sayippu!() },
      { part: props.parts.parking, title: 'ui.parking', note: 'more.parking_note', open: () => setInside(true) },
      { part: props.parts.spot, title: 'spot.title', note: 'spot.note', open: () => props.parts.spot!() },
      { part: props.parts.friends, title: 'more.friends', note: 'more.friends_note', open: () => props.parts.friends!() },
    ].filter((row) => row.part);

  return (
    <Screen name="more" title={t(inside() ? 'ui.parking' : 'more.title')} onBack={back} actions={<Button onPress={back}>{t('ui.back')}</Button>}>
      <div class="parts" ref={(element) => (body = element)}>
        <Show when={!inside()}>
          <For each={rows()}>{(row) => <Row title={t(row.title)} note={row.note && t(row.note)} onPress={row.open} />}</For>
        </Show>
        <Show when={inside()}>
          {/* Not a `Row`: its stars are lamps, and only what has been earned is shown. */}
          <For each={props.parts.parking!.levels}>
            {(level) => (
              <button type="button" class="row open" onClick={() => props.parts.parking!.pick(level.id)}>
                <span>
                  <strong>{t(level.title)}</strong>
                </span>
                <Show when={level.stars > 0}>
                  <span class="lamps" role="img" aria-label={props.i18n.t('map.stars', { n: level.stars, of: 3 })}>
                    <For each={[1, 2, 3]}>{(i) => <LampStar lit={i <= level.stars} size={20} />}</For>
                  </span>
                </Show>
              </button>
            )}
          </For>
        </Show>
      </div>
    </Screen>
  );
}
