import { For, Show } from 'solid-js';
import type { I18n } from '../../app/i18n.ts';
import type { Score } from '../../app/quiz.ts';
import type { Question } from '../../friends/questions.ts';
import { OPTION_KEYS } from '../../friends/questions.ts';
import { nameOf } from '../../friends/names.ts';
import { Badge } from './Badge.tsx';

/** The shared number first, then each player, then what is worth another look. */
export function End(props: { i18n: I18n; players: number[]; score: Score; missed: Question[] }) {
  const several = () => props.players.length > 1;
  const names = () => props.players.map((id) => nameOf(id, props.i18n.lang));
  const verdict = () => {
    const best = Math.max(...props.score.each);
    if (props.score.each.every((points) => points === best)) return props.i18n.t('friends.draw');
    return props.i18n.t('friends.most', { names: names().filter((_, seat) => props.score.each[seat] === best).join(', ') });
  };
  return (
    <div class="quiz-end">
      <Show when={several()}>
        <p class="quiz-winner">{verdict()}</p>
      </Show>
      <div class="quiz-total">
        <h2>
          {props.i18n.t(several() ? 'friends.together' : 'friends.alone', { right: props.score.together, all: props.score.of })}
        </h2>
        <Show when={several()}>
          <ul class="quiz-scores">
            <For each={names()}>
              {(name, seat) => (
                <li>
                  <Badge seat={seat()} name={name} />
                  <b>{props.score.each[seat()]}</b>
                </li>
              )}
            </For>
          </ul>
        </Show>
      </div>
      <Show when={props.missed.length} fallback={<p class="quiz-clean">{props.i18n.t('friends.clean')}</p>}>
        <h3>{props.i18n.t('friends.recap')}</h3>
        <ul class="quiz-recap">
          <For each={props.missed}>
            {(question) => (
              <li>
                <span>{props.i18n.t(`quiz.${question.n}.q`)}</span>
                <b>{props.i18n.t(`quiz.${question.n}.${OPTION_KEYS[question.answer]}`)}</b>
              </li>
            )}
          </For>
        </ul>
      </Show>
    </div>
  );
}
