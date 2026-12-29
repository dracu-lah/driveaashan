import { createSignal, Match, Show, Switch } from 'solid-js';
import type { I18n } from '../../app/i18n.ts';
import { answered, chooser, score, type Quiz } from '../../app/quiz.ts';
import type { Question } from '../../friends/questions.ts';
import { nameOf } from '../../friends/names.ts';
import { Button } from '../parts/Button.tsx';
import { Screen } from '../parts/Screen.tsx';
import { Badge } from './Badge.tsx';
import { Card } from './Card.tsx';
import { End } from './End.tsx';
import { Pass } from './Pass.tsx';
import { Setup } from './Setup.tsx';
import './quiz.css';

interface QuizActions {
  rename(seat: number): void;
  add(): void;
  remove(seat: number): void;
  setCount(count: number): void;
  start(): void;
  ready(): void;
  choose(option: number): void;
  next(): void;
  again(): void;
  back(): void;
}

interface QuizScreenProps extends QuizActions {
  i18n: I18n;
  /** Null while choosing who plays. */
  quiz: Quiz | null;
  players: number[];
  count: number;
  questions: ReadonlyMap<number, Question>;
  picture(question: Question): string | null;
  /** A test address: reviewers see which questions are drafts. */
  test: boolean;
  /** Offered on the results of a round that can be sent to a friend. */
  send?(): void;
  /** Opens the long round. */
  long(): void;
}

export function QuizScreen(props: QuizScreenProps) {
  const [selected, setSelected] = createSignal<number | null>(null);
  const question = () => props.questions.get(props.quiz!.questions[props.quiz!.at])!;
  const seat = () => chooser(props.quiz!);
  const name = () => nameOf(props.quiz!.players[seat()], props.i18n.lang);
  const phase = () => props.quiz?.phase ?? 'setup';
  const last = () => props.quiz!.at + 1 >= props.quiz!.questions.length;
  const done = () => {
    const option = selected();
    if (option === null) return;
    setSelected(null);
    props.choose(option);
  };
  const pad = () => document.documentElement.dataset.input === 'pad' || document.documentElement.dataset.input === 'wheel';

  return (
    <Screen
      name="quiz"
      title={phase() === 'setup' ? props.i18n.t('friends.title') : undefined}
      titleScrolls
      onBack={() => {
        setSelected(null);
        props.back();
      }}
      actions={
        <>
          <Button class="quiz-leave" hint="Esc" onPress={() => props.back()}>
            {props.i18n.t(phase() === 'setup' || phase() === 'end' ? 'friends.leave' : 'friends.stop')}
          </Button>
          <Switch>
            <Match when={phase() === 'setup'}>
              <Button primary onPress={() => props.start()}>{props.i18n.t('friends.start')}</Button>
            </Match>
            <Match when={phase() === 'pass'}>
              <Button primary onPress={() => props.ready()}>{props.i18n.t('friends.ready')}</Button>
            </Match>
            <Match when={phase() === 'ask'}>
              <Button primary disabled={selected() === null} onPress={done}>{props.i18n.t('friends.done')}</Button>
            </Match>
            <Match when={phase() === 'reveal'}>
              <Button primary onPress={() => props.next()}>{props.i18n.t(last() ? 'friends.finish' : 'friends.next')}</Button>
            </Match>
            <Match when={phase() === 'end'}>
              <Show when={props.send}>
                <Button onPress={() => props.send!()}>{props.i18n.t('friends.t_send_these')}</Button>
              </Show>
              <Button primary onPress={() => props.again()}>{props.i18n.t('friends.again')}</Button>
            </Match>
          </Switch>
        </>
      }
    >
      <Show when={phase() === 'pass' || phase() === 'ask' || phase() === 'reveal'}>
        <p class="quiz-top">
          <span>{props.i18n.t('friends.of', { at: props.quiz!.at + 1, all: props.quiz!.questions.length })}</span>
          <Show when={phase() === 'ask'} fallback={<span />}>
            <Show when={props.quiz!.players.length > 1} fallback={<span>{props.i18n.t('friends.chooseAlone')}</span>}>
              <Badge seat={seat()} name={props.i18n.t('friends.choose', { name: name() })} />
            </Show>
          </Show>
          <Show when={phase() === 'reveal' && props.quiz!.players.length > 1}>
            <span class="quiz-tally">
              {props.i18n.t('friends.together', { right: score(props.quiz!, props.questions).together, all: answered(props.quiz!) * props.quiz!.players.length })}
            </span>
          </Show>
          <Show when={props.test && phase() !== 'pass' && !question().approved}>
            <span class="quiz-draft">{props.i18n.t('friends.draft')}</span>
          </Show>
        </p>
      </Show>
      <Switch>
        <Match when={phase() === 'setup'}>
          <Setup i18n={props.i18n} players={props.players} count={props.count} rename={props.rename} add={props.add} remove={props.remove} setCount={props.setCount} long={props.long} />
        </Match>
        <Match when={phase() === 'pass'}>
          <Pass i18n={props.i18n} seat={seat()} name={name()} pad={pad()} />
        </Match>
        <Match when={phase() === 'ask' || phase() === 'reveal'}>
          <Card
            i18n={props.i18n}
            question={question()}
            picture={props.picture(question())}
            players={props.quiz!.players}
            picks={phase() === 'reveal' ? props.quiz!.picks[props.quiz!.at] : null}
            selected={selected()}
            select={setSelected}
          />
        </Match>
        <Match when={phase() === 'end'}>
          <End
            i18n={props.i18n}
            players={props.quiz!.players}
            score={score(props.quiz!, props.questions)}
            missed={score(props.quiz!, props.questions).missed.map((n) => props.questions.get(n)!)}
          />
        </Match>
      </Switch>
    </Screen>
  );
}
