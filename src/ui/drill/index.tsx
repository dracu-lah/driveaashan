/** The list of clutch drills, and the small panel over a drill being driven. */
import { createSignal, flush, For, Show } from 'solid-js';
import { render } from '@solidjs/web';
import type { I18n } from '../../app/i18n.ts';
import type { TextKey } from '../../sim/types.ts';
import { Button } from '../parts/Button.tsx';
import { Row } from '../parts/Row.tsx';
import { openModal } from '../parts/modal.ts';
import { Screen } from '../parts/Screen.tsx';
import { DrillPanel, type DrillRefs } from './DrillPanel.tsx';
import './list.css';

interface DrillValues {
  rolledCm: number;
  limitCm: number;
  stops: number;
  /** 0: this drill counts no stops. */
  of: number;
  done: boolean;
  standing: boolean;
  /** 1 fully down, and the share of the clutch that has taken. */
  pedal: number;
  share: number;
}

interface DrillsOptions {
  i18n: I18n;
  drills: { id: string; title: TextKey; note: TextKey }[];
  /** Ids of the drills finished before; each keeps a tick. */
  finished(): readonly string[];
  pick(index: number): void;
  again(): void;
  list(): void;
  back(): void;
}

export function showDrills(parent: HTMLElement, options: DrillsOptions) {
  const { i18n } = options;
  const root = document.createElement('div');
  parent.append(root);
  const [title, setTitle] = createSignal<TextKey | null>(null);
  const [done, setDone] = createSignal(false);
  const [listed, setListed] = createSignal(false);
  const [finished, setFinished] = createSignal<readonly string[]>([]);
  const refs = {} as DrillRefs;

  const choose = (index: number): void => {
    root.querySelector('dialog')!.close();
    options.pick(index);
  };

  render(
    () => (
      <>
        <Show when={!listed() && title()}>
          <DrillPanel
            i18n={i18n}
            title={title()!}
            done={done()}
            refs={refs}
            onAgain={options.again}
            onList={options.list}
          />
        </Show>
        <Show when={listed()}>
          <Screen
            name="drills"
            title={i18n.t('drill.menu')}
            actions={<Button onPress={() => options.back()}>{i18n.t('drill.back')}</Button>}
          >
            <For each={options.drills}>
              {(drill, index) => (
                <Row
                  title={i18n.t(drill.title)}
                  note={i18n.t(drill.note)}
                  state={finished().includes(drill.id) ? 'chosen' : 'open'}
                  onPress={() => choose(index())}
                />
              )}
            </For>
            <p class="drill-key">{i18n.t('drill.hold_key')}</p>
          </Screen>
        </Show>
      </>
    ),
    root,
  );

  return {
    open(key: TextKey): void {
      setListed(false);
      setTitle(key);
      setDone(false);
      flush();
    },
    list(): void {
      setFinished([...options.finished()]);
      setListed(true);
      flush();
      openModal(root.querySelector('dialog')!);
    },
    update(values: DrillValues): void {
      if (!refs.plates?.isConnected) return;
      const counted = values.limitCm && values.rolledCm > 0;
      const rolled = counted
        ? `${i18n.t('drill.rolled_back', { cm: values.rolledCm })}\n${i18n.t('drill.under', { cm: values.limitCm })}`
        : '';
      if (refs.rolled.textContent !== rolled) refs.rolled.textContent = rolled;
      const stops = values.of ? i18n.t('drill.stops', { n: values.stops, of: values.of }) : '';
      if (refs.stops.textContent !== stops) refs.stops.textContent = stops;
      // The plates are drawn only while the car stands.
      refs.plates.hidden = !values.standing;
      refs.plates.style.setProperty('--pedal', values.pedal.toFixed(2));
      refs.plates.dataset.state = values.share === 0 ? 'apart' : values.share < 1 ? 'bite' : 'together';
      if (values.done !== done()) {
        setDone(values.done);
        flush();
      }
    },
  };
}
