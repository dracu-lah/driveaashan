/**
 * The card under the reveal. The renderer draws the frozen
 * road, the hidden area and the missed thing above it.
 */
import { createSignal, flush, For, onSettled, Show } from 'solid-js';
import type { I18n, Params } from '../../app/i18n.ts';
import type { CardView } from '../../app/cardDeck.ts';
import type { Aside } from '../../app/company.ts';
import type { TextKey } from '../../sim/types.ts';
import { AsideLine } from '../parts/AsideLine.tsx';
import { Button } from '../parts/Button.tsx';
import { CardLine } from '../parts/CardLine.tsx';
import { MarkTag } from '../parts/MarkTag.tsx';
import { Screen } from '../parts/Screen.tsx';
import { Bar } from './Bar.tsx';
import { Dial } from './Dial.tsx';
import { offers, type Offer } from './offer.ts';
import './rewind.css';

export interface RewindView {
  explain: TextKey;
  /** What to do next time. */
  next: TextKey;
  params?: Params;
  /** Which rewind of this scene, from 1. It decides what else is offered. */
  count: number;
  /** For a contact mistake. */
  contact?: boolean;
  /** Lengths as shares of the longest, 0 to 1. */
  bars?: { seen: number; needed: number; passing?: number };
  metres?: { seen: number; needed: number; passing: number };
  aside?: Aside;
  /** For speed mistakes. */
  speedKmh?: number;
  card?: CardView;
  /** A careful drive of this scene is there to show. */
  watch?: boolean;
  /** "Drive it with help" would change something here. */
  help?: boolean;
  /** For a hump, the yard or reverse: the player's needle and the top of the slow band, 0 to 1. */
  dial?: { value: number; limit: number };
  /** Back from "See it again": nothing waits. */
  waited?: boolean;
}

export type RewindAction = 'replay' | 'retry' | 'watch' | 'help' | 'later' | 'biggerControls';

/** Seconds before "Try again" appears the first time in a scene, in a place kept for it. */
const RETRY_AFTER = 2;

const OFFERS: Record<Offer, [RewindAction, TextKey]> = {
  bigger: ['biggerControls', 'rewind.bigger'],
  watch: ['watch', 'rewind.watch_once'],
  help: ['help', 'rewind.with_help'],
  later: ['later', 'rewind.later'],
};

interface RewindProps {
  i18n: I18n;
  view: RewindView;
  /** The controls are already the bigger ones. */
  larger: boolean;
  onAct(action: RewindAction): void;
}

export function RewindScreen(props: RewindProps) {
  const waited = () => props.view.count > 1 || Boolean(props.view.waited);
  const [ready, setReady] = createSignal(waited());
  const [more, setMore] = createSignal(false);
  /** "Bigger controls" was pressed on this card. */
  const [pressed, setPressed] = createSignal(false);
  let retry!: HTMLButtonElement;
  onSettled(() => {
    const timer = setTimeout(() => {
      setReady(true);
      flush();
      retry.focus();
    }, ready() ? 0 : RETRY_AFTER * 1000);
    return () => clearTimeout(timer);
  });

  const ways = () => offers({ ...props.view, larger: props.larger || pressed() });
  const way = (offer: Offer) => {
    const [action, key] = OFFERS[offer];
    return (
      <Button
        class={`way-${offer}`}
        onPress={() => {
          if (offer === 'bigger') setPressed(true);
          props.onAct(action);
        }}
      >
        {props.i18n.t(key)}
      </Button>
    );
  };
  const toggle = () => {
    setMore(!more());
    flush();
    retry.closest('dialog')!.querySelector<HTMLButtonElement>(more() ? '.more-ways button' : '.more')!.focus();
  };

  const measure = (label: TextKey, metres?: number) =>
    metres === undefined ? props.i18n.t(label) : `${props.i18n.t(label)}: ${props.i18n.t('card.metres', { metres })}`;

  const reason = () => (
    <p class="explain">
      {props.i18n.t(props.view.explain, props.view.params)}
      <MarkTag i18n={props.i18n} textKey={props.view.explain} />
    </p>
  );

  return (
    <Screen
      name="rewind"
      actions={
        <>
          <Show
            when={more()}
            fallback={
              <>
                <Show when={ways().offer} keyed>
                  {(offer) => <div class="offer">{way(offer)}</div>}
                </Show>
                <Button class="see" onPress={() => props.onAct('replay')}>
                  {props.i18n.t('rewind.play_again')}
                </Button>
                <Show when={ways().rest.length}>
                  <Button class="more" onPress={toggle}>
                    {props.i18n.t('rewind.more')}
                  </Button>
                </Show>
              </>
            }
          >
            <Button class="back" onPress={toggle}>
              {props.i18n.t('ui.back')}
            </Button>
          </Show>
          <Button primary class="retry" disabled={!ready()} ref={(element) => (retry = element)} onPress={() => props.onAct('retry')}>
            {props.i18n.t('ui.try_again')}
          </Button>
        </>
      }
    >
      <Show when={!more() && (props.view.bars || props.view.dial)}>
        <div class="measures">
          <Show when={props.view.bars}>
            <Bar kind="seen" label={measure('rewind.could_see', props.view.metres?.seen)} share={props.view.bars!.seen} />
            <Bar kind="needed" label={measure('rewind.needed', props.view.metres?.needed)} share={props.view.bars!.needed} />
            <Show when={props.view.bars!.passing !== undefined}>
              <Bar kind="passing" label={measure('rewind.slow_enough', props.view.metres?.passing)} share={props.view.bars!.passing!} />
            </Show>
            <p class="small">{props.i18n.t('rewind.real_car')}</p>
          </Show>
          <Show when={props.view.dial}>
            <Dial value={props.view.dial!.value} limit={props.view.dial!.limit} label={props.i18n.t('rewind.dial')} />
          </Show>
        </div>
      </Show>
      <div class="words">
        <Show when={props.view.count === 2}>
          <p class="hint-back">{props.i18n.t('rewind.hint_back')}</p>
        </Show>
        <Show when={props.view.card} fallback={reason()}>
          <CardLine i18n={props.i18n} card={props.view.card!}>
            {reason()}
          </CardLine>
        </Show>
        <p class="next-time">{props.i18n.t(props.view.next, props.view.params)}</p>
        <Show
          when={!more()}
          fallback={
            <div class="more-ways">
              <For each={ways().rest}>{(offer) => way(offer)}</For>
            </div>
          }
        >
          <Show when={props.view.speedKmh !== undefined}>
            <p class="your-speed">{props.i18n.t('rewind.your_speed', { speed: Math.round(props.view.speedKmh!) })}</p>
          </Show>
          <Show when={props.view.aside}>{(aside) => <AsideLine t={(key) => props.i18n.t(key)} aside={aside()} />}</Show>
        </Show>
      </div>
    </Screen>
  );
}
