import { For, Show } from 'solid-js';
import type { I18n } from '../../app/i18n.ts';
import { OPTION_KEYS, type Question } from '../../friends/questions.ts';
import { nameOf } from '../../friends/names.ts';
import { Icon } from '../parts/Icon.tsx';
import { LampStar } from '../parts/LampStar.tsx';
import '../parts/mark.css';
import { Paper } from '../parts/Paper.tsx';
import { Badge } from './Badge.tsx';

const TAGS = { law: 'tag.law', advice: 'tag.advice', sign: 'friends.sign', game: 'friends.game' } as const;

interface CardProps {
  i18n: I18n;
  question: Question;
  picture: string | null;
  players: number[];
  /** Present once all have chosen. */
  picks: (number | null)[] | null;
  selected: number | null;
  select(option: number): void;
}

/** One question: to choose from, and afterwards with the answer and the reason. */
export function Card(props: CardProps) {
  const key = (part: string) => `quiz.${props.question.n}.${part}`;
  const shown = () => props.picks !== null;
  /** Afterwards the right answer leads, and an option nobody chose is left out. */
  const options = () => {
    const all = OPTION_KEYS.slice(0, props.question.options).map((letter, i) => ({ letter, i }));
    if (!shown()) return all;
    const { answer } = props.question;
    return [all[answer], ...all.filter(({ i }) => i !== answer && props.picks!.includes(i))];
  };
  const who = (option: number) => props.players.map((id, seat) => ({ id, seat })).filter(({ seat }) => props.picks?.[seat] === option);
  const right = () => props.players.map((id) => nameOf(id, props.i18n.lang)).filter((_, seat) => props.picks?.[seat] === props.question.answer);
  const cheer = () => {
    const names = right();
    if (!names.length) return null;
    if (props.players.length === 1) return props.i18n.t('friends.youSaw');
    if (names.length === props.players.length) return props.i18n.t('friends.allSaw');
    return props.i18n.t('friends.someSaw', { names: names.join(', ') });
  };
  return (
    <div class={['quiz-card', { pictured: props.picture !== null, shown: shown() }]}>
      <Show when={props.picture}>
        <img class="quiz-picture" src={props.picture!} alt={props.i18n.t('friends.picture')} />
      </Show>
      <div class="quiz-words">
        {/* Says who was right; when nobody was, the answer below speaks for itself. */}
        <Show when={shown() && cheer()}>
          <p class="quiz-cheer" role="status">
            <LampStar lit size={28} />
            {cheer()}
          </p>
        </Show>
        <h2>{props.i18n.t(key('q'))}</h2>
        <ul class="quiz-options">
          <For each={options()}>
            {({ letter, i }, at) => (
              <>
                <li>
                  <button
                    type="button"
                    class={['quiz-option', { selected: !shown() && props.selected === i, answer: shown() && i === props.question.answer }]}
                    aria-pressed={shown() ? undefined : props.selected === i ? 'true' : 'false'}
                    disabled={shown()}
                    onClick={() => props.select(i)}
                  >
                    <b aria-hidden="true">{letter.toUpperCase()}</b>
                    <span>{props.i18n.t(key(letter))}</span>
                    <Show when={shown() && i === props.question.answer}>
                      <em>
                        <Icon name="tick" />
                        <span class="quiz-hidden">{props.i18n.t('friends.right')}</span>
                      </em>
                    </Show>
                  </button>
                  <Show when={who(i).length}>
                    <p class="quiz-who">
                      <For each={who(i)}>{(one) => <Badge seat={one.seat} name={nameOf(one.id, props.i18n.lang)} />}</For>
                    </p>
                  </Show>
                </li>
                <Show when={shown() && at() === 0}>
                  <li class="quiz-reason">
                    <Paper class="quiz-why">
                      <p>
                        {props.i18n.t(key('why'))}
                        {/* From the basis, which every question has, not from a mark in one language's file. */}
                        <span class={`mark ${props.question.basis}`}>{props.i18n.t(TAGS[props.question.basis])}</span>
                      </p>
                    </Paper>
                  </li>
                </Show>
              </>
            )}
          </For>
        </ul>
      </div>
    </div>
  );
}
