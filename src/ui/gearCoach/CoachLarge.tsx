import { createEffect, createSignal, onSettled, Show } from 'solid-js';
import type { I18n } from '../../app/i18n.ts';
import type { CoachPose } from '../../sim/vehicle/coach.ts';
import { Button } from '../parts/Button.tsx';
import { Screen } from '../parts/Screen.tsx';
import { CoachPicture, type Picture } from './CoachPicture.tsx';
import type { Words } from './model.ts';
import './large.css';

export interface Moment {
  step: number;
  word: Words;
  caption: Words;
  pose: CoachPose;
}

/** What the large view steps through: a change just made, or the lesson. */
export interface Track {
  steps: number;
  step(index: number): Moment;
  /** Seconds of the whole change, for playing it. */
  seconds?: number;
  at?(seconds: number): Moment;
}

/** Half speed. */
const SPEED = 0.5;

interface Props {
  i18n: I18n;
  title: string;
  /** Said under every step. */
  notes: string[];
  track: Track;
  /** The picture and pose to draw over, each time they change. */
  onShow(picture: Picture, pose: CoachPose): void;
  /** Shows the change before this one. */
  onEarlier?: () => void;
  /** The last step's button, when it leads on. */
  done?: string;
  onBack(): void;
}

/** The hands and feet large, the game stopped: one step per tap, or at half speed. */
export function CoachLarge(props: Props) {
  let picture!: Picture;
  const [moment, setMoment] = createSignal(props.track.step(0));
  const [playing, setPlaying] = createSignal(false);
  const last = () => moment().step === props.track.steps - 1;

  createEffect(
    () => moment(),
    (now) => {
      picture.paint(now.pose);
      props.onShow(picture, now.pose);
    },
  );
  createEffect(
    () => playing(),
    (on) => {
      if (!on) return;
      let frame = 0;
      let start: number | null = null;
      const tick = (time: number): void => {
        start ??= time;
        const seconds = ((time - start) / 1000) * SPEED;
        setMoment(props.track.at!(Math.min(seconds, props.track.seconds!)));
        if (seconds >= props.track.seconds!) setPlaying(false);
        else frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(frame);
    },
  );
  onSettled(() => {
    picture.element.closest('dialog')?.querySelector<HTMLElement>('.btn.primary')?.focus();
  });

  const next = (): void => {
    setPlaying(false);
    if (last() && props.done) return props.onBack();
    setMoment((now) => props.track.step((now.step + 1) % props.track.steps));
  };
  const nextWord = () => (last() ? (props.done ?? props.i18n.t('gearCoach.again')) : props.i18n.t('ui.next'));
  const line = (words: Words) => props.i18n.t(words.key, { gear: words.gear });

  return (
    <Screen
      name="coach"
      title={props.title}
      onBack={() => props.onBack()}
      actions={
        <>
          <Button class="coach-back" onPress={() => props.onBack()}>
            {props.i18n.t('ui.back')}
          </Button>
          <Show when={props.onEarlier}>
            <Button onPress={() => props.onEarlier!()}>{props.i18n.t('gearCoach.earlier')}</Button>
          </Show>
          <Show when={props.track.at}>
            <Button onPress={() => setPlaying((on) => !on)}>{props.i18n.t(playing() ? 'gearCoach.stopPlay' : 'gearCoach.slowPlay')}</Button>
          </Show>
          <Button primary class="coach-next" onPress={next}>
            {nextWord()}
          </Button>
        </>
      }
    >
      <div class="coach-window" onClick={next}>
        <CoachPicture i18n={props.i18n} ref={(made) => (picture = made)} />
      </div>
      <div class="coach-text" aria-live="polite">
        <p class="coach-count">{props.i18n.t('gearCoach.step', { n: moment().step + 1, of: props.track.steps })}</p>
        <h2>{line(moment().word)}</h2>
        <p>{line(moment().caption)}</p>
        {props.notes.map((note) => (
          <p class="coach-note">{note}</p>
        ))}
      </div>
    </Screen>
  );
}
