import { For, Show } from 'solid-js';
import type { I18n } from '../../app/i18n.ts';
import { MAX_PLAYERS, ROUND_LENGTHS } from '../../app/quiz.ts';
import { nameOf } from '../../friends/names.ts';
import { Button } from '../parts/Button.tsx';
import { RadioGroup } from '../parts/RadioGroup.tsx';
import { Badge } from './Badge.tsx';

interface SetupProps {
  i18n: I18n;
  players: number[];
  count: number;
  rename(seat: number): void;
  add(): void;
  remove(seat: number): void;
  setCount(count: number): void;
  long(): void;
}

/** Who is playing: names are handed out and a tap gives another one. */
export function Setup(props: SetupProps) {
  const name = (id: number) => nameOf(id, props.i18n.lang);
  return (
    <div class="quiz-setup">
      <h2>{props.i18n.t('friends.who')}</h2>
      <p class="quiz-note">{props.i18n.t('friends.rename')}</p>
      <ul class="quiz-seats">
        <For each={props.players}>
          {(id, seat) => (
            <li>
              <button type="button" class="quiz-seat" onClick={() => props.rename(seat())}>
                <Badge seat={seat()} name={name(id)} />
              </button>
              <Show when={props.players.length > 1}>
                <button type="button" class="quiz-remove" aria-label={props.i18n.t('friends.remove', { name: name(id) })} onClick={() => props.remove(seat())}>
                  ×
                </button>
              </Show>
            </li>
          )}
        </For>
        <Show when={props.players.length < MAX_PLAYERS}>
          <li>
            <Button class="quiz-add" onPress={() => props.add()}>+ {props.i18n.t('friends.add')}</Button>
          </li>
        </Show>
      </ul>
      <RadioGroup
        name="quiz-count"
        label={props.i18n.t('friends.count')}
        options={ROUND_LENGTHS.map((n) => [String(n), String(n)])}
        value={String(props.count)}
        onPick={(value) => props.setCount(Number(value))}
      />
      <Button class="quiz-long" onPress={() => props.long()}>{props.i18n.t('long.open')}</Button>
      <p class="quiz-note">{props.i18n.t('friends.own')}</p>
    </div>
  );
}
