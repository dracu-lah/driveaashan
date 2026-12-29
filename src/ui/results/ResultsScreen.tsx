/** Results of a level. No time, speed, score or comparison. */
import { For, Show } from 'solid-js';
import type { Meet } from '../../app/chayaTable.ts';
import type { CardView } from '../../app/cardDeck.ts';
import type { Aside } from '../../app/company.ts';
import type { I18n } from '../../app/i18n.ts';
import type { Parked, TextKey } from '../../sim/types.ts';
import { AsideLine } from '../parts/AsideLine.tsx';
import { Button } from '../parts/Button.tsx';
import { CardLine } from '../parts/CardLine.tsx';
import { Screen } from '../parts/Screen.tsx';
import { StarRow } from '../parts/StarRow.tsx';
import { ParkedCard } from './ParkedCard.tsx';
import './results.css';

interface StarView {
  got: boolean;
  /** For a missing star: the one habit to practise. */
  note?: TextKey;
}

export interface ResultsView {
  headline: TextKey;
  /** The level's name, shown while it has no headline of its own. */
  title: TextKey;
  /** Absent on the busy road, which gives none. */
  stars?: { finished: StarView; safe: StarView; careful: StarView };
  /** What cost the Safe star, and in which part where there are several. */
  lost?: { what: TextKey; part?: number };
  /** The line that says what a game cannot teach. */
  limit?: TextKey;
  help?: ('path' | 'limiter')[];
  /** The "Ask your instructor" question. */
  ask?: TextKey;
  canPractise?: boolean;
  /** The name of the level "Next" leads to. */
  nextName?: TextKey;
  glovebox?: CardView[];
  /** The cards of this drive, all on show. */
  cards?: CardView[];
  /** How the last bay was left. */
  parked?: Parked;
  aside?: Aside;
  /** A bay a friend can be sent. */
  sendBay?: boolean;
  /** An oncoming vehicle was met: the chaya table can be laid. */
  table?: Meet;
}

export type ResultsAction = 'map' | 'practise' | 'next' | 'retry' | 'replayGear' | 'sendBay' | 'table';

const STARS = ['finished', 'safe', 'careful'] as const;

export function ResultsScreen(props: { i18n: I18n; view: ResultsView; gearReplay?: boolean; onAct(action: ResultsAction): void }) {
  const cards = (list: CardView[] | undefined) => <For each={list}>{(card) => <CardLine i18n={props.i18n} card={card} />}</For>;
  const choice = (action: ResultsAction, key: TextKey, primary = false) => (
    <Button primary={primary} onPress={() => props.onAct(action)}>
      {props.i18n.t(key)}
    </Button>
  );

  /** A level may have no line yet for a headline, a habit or a question. */
  const has = (key: TextKey | undefined): key is TextKey => key !== undefined && props.i18n.line(key) !== undefined;

  /** One thing to practise: a habit says more than the line about rewinds. */
  const practise = () => {
    // One sentence under the stars: what cost the Safe star comes first.
    if (props.view.lost) return;
    const missed = STARS.flatMap((name) => {
      const star = props.view.stars?.[name];
      return star && !star.got && has(star.note) ? [{ name, note: star.note }] : [];
    });
    return missed.find(({ note }) => note !== 'results.no_rewind') ?? missed[0];
  };

  /** Path help is on by default, so only a drive with more help than that says so. */
  const help = () => (props.view.help?.includes('limiter') ? props.view.help.map((name) => props.i18n.t(`help.${name}`)).join(', ') : '');
  const more = () =>
    Boolean(props.view.parked || has(props.view.limit) || help() || has(props.view.ask) || props.view.glovebox?.length || props.gearReplay);

  /** The chapter's last level has lines of its own, under the same name as its headline. */
  const ending = () => {
    const level = props.view.headline.replace(/\.done$/, '');
    return ['not_here', 'licence', 'next_stop'].map((name) => `${level}.${name}`).filter(has);
  };
  const headline = () => (has(props.view.headline) && (props.view.stars?.finished.got ?? true) ? props.view.headline : props.view.title);

  return (
    <Screen
      name="results"
      titleScrolls
      title={props.i18n.t(headline())}
      onBack={() => props.onAct('map')}
      actions={
        <>
          {choice('map', 'ui.map')}
          <Show when={props.view.canPractise}>{choice('practise', 'results.practise')}</Show>
          <Show when={props.view.stars}>
            {(stars) => (
              <Show when={stars().finished.got} fallback={choice('retry', 'ui.try_again', true)}>
                <Button primary onPress={() => props.onAct('next')}>
                  {props.view.nextName ? props.i18n.t('ui.next_named', { name: `\n${props.i18n.t(props.view.nextName)}` }) : props.i18n.t('ui.next')}
                </Button>
              </Show>
            )}
          </Show>
        </>
      }
    >
      <Show when={props.view.sendBay}>
        <p class="send-bay">{choice('sendBay', 'friends.t_send_bay')}</p>
      </Show>
      <Show when={props.view.stars}>
        {(stars) => (
          <ul class="lamps">
            <For each={STARS}>
              {(name, index) => (
                <StarRow
                  index={index()}
                  got={stars()[name].got}
                  label={props.i18n.t(`results.${name}`)}
                  status={props.i18n.t(stars()[name].got ? 'results.earned' : 'results.not_earned')}
                />
              )}
            </For>
          </ul>
        )}
      </Show>
      <Show when={props.view.aside}>{(aside) => <AsideLine t={(key) => props.i18n.t(key)} aside={aside()} />}</Show>
      <Show when={props.view.lost}>
        {(lost) => (
          <p class="practise">
            {props.i18n.t(lost().part ? 'results.safe_lost_part' : 'results.safe_lost', { part: lost().part ?? 0, what: props.i18n.t(lost().what) })}
          </p>
        )}
      </Show>
      <Show when={practise()}>
        {(missed) => (
          <p class="practise">
            {props.i18n.t(`results.${missed().name}`)}: {props.i18n.t(missed().note)}
          </p>
        )}
      </Show>
      <Show when={props.view.table}>
        <p class="chaya-open">{choice('table', 'table.open')}</p>
      </Show>
      <Show when={props.view.cards}>
        {(drive) => (
          <div class="notes">
            {cards(drive())}
            <Show when={drive().length === 0}>
              <p>{props.i18n.t('card.none')}</p>
            </Show>
          </div>
        )}
      </Show>
      <Show when={more()}>
        <details>
          <summary>{props.i18n.t('results.more')}</summary>
          <div class="notes">
            <Show when={props.view.parked}>{(parked) => <ParkedCard i18n={props.i18n} parked={parked()} />}</Show>
            <Show when={has(props.view.limit)}>
              <p>{props.i18n.t(props.view.limit!)}</p>
            </Show>
            <Show when={help() !== ''}>
              <p>{props.i18n.t('results.help', { list: help() })}</p>
            </Show>
            <Show when={has(props.view.ask)}>
              <p>{props.i18n.t('results.ask', { question: props.i18n.t(props.view.ask!) })}</p>
            </Show>
            <Show when={props.view.glovebox?.length}>
              <p>{props.i18n.t('results.glovebox')}</p>
              {/* Kept from all drives: an old slip is a thing to practise, not a fault of this one. */}
              {cards(props.view.glovebox!.map((card) => (card.color === 'red' || card.color === 'yellow' ? { ...card, word: 'card.practise' as const } : card)))}
            </Show>
            <Show when={props.gearReplay}>{choice('replayGear', 'gearCoach.showAgain')}</Show>
          </div>
        </details>
      </Show>
      <For each={ending()}>{(key) => <p>{props.i18n.t(key)}</p>}</For>
    </Screen>
  );
}
