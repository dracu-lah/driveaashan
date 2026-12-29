/** A stop tapped on the map: what the level is about, or what opens it. */
import { For, Show } from 'solid-js';
import type { I18n } from '../../app/i18n.ts';
import type { TextKey } from '../../sim/types.ts';
import { Button } from '../parts/Button.tsx';
import { Screen } from '../parts/Screen.tsx';
import { StarRow } from '../parts/StarRow.tsx';
import type { DriveOptions } from '../../app/play.ts';
import './stopCard.css';

export interface StopView {
  n: number;
  id: string;
  title: TextKey;
  errand: TextKey;
  /** What the level practises, where it has a line for that. */
  skill?: TextKey;
  stars: number;
  /** Set on a locked stop: the number of the one to finish first. */
  needs?: number;
  /** `needs` counts on the village road, not on this page. */
  village?: boolean;
  /** A saved trip goes on from its last finished leg. */
  resumes: boolean;
  chapter: boolean;
  /** The first habit of the third star. */
  habit?: TextKey;
}

interface StopCardProps {
  i18n: I18n;
  stop: StopView;
  drive(options: DriveOptions): void;
  openAll(): void;
  back(): void;
}

export function StopCard(props: StopCardProps) {
  const t = (key: TextKey, params?: Record<string, string | number>) => props.i18n.t(key, params);
  /** A finished level names what each missing star wants; the third, one habit. */
  const missing = () => {
    const { stars, habit = 'results.no_rewind' } = props.stop;
    if (!stars) return [];
    return [...(stars < 2 ? [t('map.star', { n: 2, habit: t('results.no_rewind') })] : []), ...(stars < 3 ? [t('map.star', { n: 3, habit: t(habit) })] : [])];
  };

  /** What of this level is invented, where it says. */
  const madeUp = () => props.stop.title.replace(/title$/, 'made_up');

  return (
    <Screen
      name="level"
      title={t(props.stop.title)}
      onBack={props.back}
      actions={
        <>
          {/* A locked stop: the way back leads, and takes the focus. */}
          <Button primary={Boolean(props.stop.needs)} onPress={props.back}>{t('ui.back')}</Button>
          <Show
            when={!props.stop.needs}
            fallback={
              <Button onPress={() => props.openAll()}>
                {t('map.open_all')}
              </Button>
            }
          >
            <Show when={props.stop.stars > 0}>
              <Button onPress={() => props.drive({ lastPartOnly: true })}>{t('map.last_part')}</Button>
            </Show>
            <Show when={props.stop.resumes}>
              <Button onPress={() => props.drive({ fromStart: true })}>{t('map.from_start')}</Button>
            </Show>
            <Button primary onPress={() => props.drive({})}>
              {t(props.stop.resumes ? 'ui.continue' : 'ui.drive')}
            </Button>
          </Show>
        </>
      }
    >
      <Show
        when={!props.stop.needs}
        fallback={
          <>
            <p class="opens">{t(props.stop.village ? 'map.town_first' : 'map.first', { n: props.stop.needs! })}</p>
            <p>{t('map.skip')}</p>
          </>
        }
      >
        <p class="opens">{t(props.stop.errand)}</p>
        <Show when={props.stop.skill}>{(skill) => <p>{t(skill())}</p>}</Show>
        <Show when={props.i18n.line(madeUp())}>
          <p class="made-up">{t(madeUp())}</p>
        </Show>
        <Show when={props.stop.stars > 0}>
          <ul class="lamps">
            <For each={['finished', 'safe', 'careful']}>
              {(name, i) => (
                <StarRow
                  index={i()}
                  got={i() < props.stop.stars}
                  label={t(`results.${name}`)}
                  status={t(i() < props.stop.stars ? 'results.earned' : 'results.not_earned')}
                />
              )}
            </For>
          </ul>
          <For each={missing()}>{(line) => <p>{line}</p>}</For>
        </Show>
        <Show when={props.stop.chapter}>
          <p class="chapter">{t('map.chapter')}</p>
        </Show>
      </Show>
    </Screen>
  );
}
