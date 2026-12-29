import { createMemo, Match, Show, Switch } from 'solid-js';
import type { I18n } from '../../../app/i18n.ts';
import { LONG_COUNT, longScore, SECONDS, type LongRound } from '../../../app/longRound.ts';
import type { Question } from '../../../friends/questions.ts';
import { Button } from '../../parts/Button.tsx';
import { Screen } from '../../parts/Screen.tsx';
import { Toggle } from '../../parts/Toggle.tsx';
import { Card } from '../Card.tsx';
import { LongEnd } from './LongEnd.tsx';
import '../quiz.css';
import './long.css';

export type LongView = 'intro' | 'ask' | 'end';

interface LongScreenProps {
  i18n: I18n;
  view: LongView;
  round: LongRound | null;
  timed: boolean;
  /** False when this build holds too few questions. */
  open: boolean;
  questions: ReadonlyMap<number, Question>;
  picture(question: Question): string | null;
  test: boolean;
  setTimed(timed: boolean): void;
  start(): void;
  resume(): void;
  choose(option: number): void;
  next(): void;
  practise(): void;
  back(): void;
}

export function LongScreen(props: LongScreenProps) {
  const t = (key: string, params?: Record<string, string | number>) => props.i18n.t(key, params);
  // Memos: the clock changes the round many times a second, and the choices must stay the same buttons.
  const question = createMemo(() => (props.round ? props.questions.get(props.round.questions[props.round.at])! : null));
  const picture = createMemo(() => (props.view === 'ask' && question() ? props.picture(question()!) : null));
  const picked = () => props.round!.picks[props.round!.at];
  const seconds = () => Math.ceil(props.round!.left);
  const unfinished = () => (props.round && !props.round.done ? props.round : null);
  const last = () => props.round!.at + 1 >= props.round!.questions.length;
  const score = () => longScore(props.round!, props.questions);

  return (
    <Screen
      name="quiz"
      title={props.view === 'intro' ? t('long.title') : undefined}
      titleScrolls
      onBack={() => props.back()}
      actions={
        <>
          <Button class="quiz-leave" hint="Esc" onPress={() => props.back()}>
            {t(props.view === 'ask' ? 'friends.stop' : 'friends.leave')}
          </Button>
          <Switch>
            <Match when={props.view === 'intro' && props.open}>
              <Button primary onPress={() => (props.round ? props.resume() : props.start())}>
                {props.round ? (unfinished() ? t('long.resume', { at: props.round.at + 1 }) : t('long.result')) : t('long.start')}
              </Button>
            </Match>
            <Match when={props.view === 'ask'}>
              <Button primary disabled={picked() === null} onPress={() => props.next()}>
                {t(last() ? 'friends.finish' : 'friends.next')}
              </Button>
            </Match>
            <Match when={props.view === 'end' && score().wrong.length}>
              <Button primary onPress={() => props.practise()}>{t('long.practise')}</Button>
            </Match>
          </Switch>
        </>
      }
    >
      <Switch>
        <Match when={props.view === 'intro'}>
          <div class="quiz-setup">
            <Show when={props.open} fallback={<p class="long-closed">{t('long.need', { all: LONG_COUNT, have: props.questions.size })}</p>}>
              <p>{t('long.how', { all: LONG_COUNT, seconds: SECONDS })}</p>
              <Toggle name="long-untimed" label={t('long.noLimit')} checked={!props.timed} onToggle={(off) => props.setTimed(!off)} />
              <Show when={props.round}>
                <Button onPress={() => props.start()}>{t('long.restart')}</Button>
              </Show>
              <p class="quiz-note">{t('friends.own')}</p>
            </Show>
          </div>
        </Match>
        <Match when={props.view === 'ask'}>
          <p class="quiz-top">
            <span>{t('friends.of', { at: props.round!.at + 1, all: props.round!.questions.length })}</span>
            <Show when={props.round!.timed}>
              <span class="long-time">{t('long.time', { s: seconds() })}</span>
            </Show>
            <Show when={props.test && !question()!.approved}>
              <span class="quiz-draft">{t('friends.draft')}</span>
            </Show>
          </p>
          <Show when={props.round!.timed}>
            <div class="long-bar" role="progressbar" aria-valuemin="0" aria-valuemax={String(SECONDS)} aria-valuenow={String(seconds())} aria-label={t('long.time', { s: seconds() })}>
              <span style={{ '--left': String(props.round!.left / SECONDS), '--whole': String(seconds() / SECONDS) }} />
            </div>
          </Show>
          <Card i18n={props.i18n} question={question()!} picture={picture()} players={[0]} picks={null} selected={picked()} select={props.choose} />
        </Match>
        <Match when={props.view === 'end'}>
          <LongEnd i18n={props.i18n} score={score()} count={props.round!.questions.length} picture={props.picture} />
        </Match>
      </Switch>
    </Screen>
  );
}
