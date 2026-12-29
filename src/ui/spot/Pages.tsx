/** Before a round and after it. */
import { Show } from 'solid-js';
import type { I18n } from '../../app/i18n.ts';
import type { Tally } from '../../sim/spot.ts';
import type { TextKey } from '../../sim/types.ts';
import { Button } from '../parts/Button.tsx';
import { Paper } from '../parts/Paper.tsx';
import { Screen } from '../parts/Screen.tsx';
import './spot.css';

/** The counts of a round, in words. No sum of them: this is not a mark. */
function Counts(props: { i18n: I18n; round: Tally }) {
  // The rarer ones are listed only when they happened.
  const rare = ['tooEarly', 'tooLate', 'uncounted'];
  const rows = () =>
    (['early', 'inTime', 'late', 'tooEarly', 'tooLate', 'uncounted', 'missed', 'stray'] as const).filter((row) => !rare.includes(row) || props.round[row]);
  return (
    <dl class="spot-counts">
      {rows().map((row) => (
        <div data-row={row}>
          <dt>{props.i18n.t(`spot.${row}`)}</dt>
          <dd>{props.round[row]}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Intro(props: { i18n: I18n; best?: Tally; start(): void; back(): void }) {
  const t = (key: TextKey) => props.i18n.t(key);
  return (
    <Screen
      name="spot"
      title={t('spot.title')}
      titleScrolls
      onBack={props.back}
      actions={
        <>
          <Button onPress={() => props.back()}>{t('ui.back')}</Button>
          <Button primary onPress={() => props.start()}>{t('spot.start')}</Button>
        </>
      }
    >
      <div class="spot-page spot-intro">
        <p>{t('spot.how')}</p>
        <p>{t('spot.pace')}</p>
        <p class="spot-small">{t('spot.kerala')}</p>
      </div>
      <Show when={props.best}>
        <Paper class="spot-page">
          <h2>{t('spot.best')}</h2>
          <Counts i18n={props.i18n} round={props.best!} />
        </Paper>
      </Show>
    </Screen>
  );
}

export function RoundEnd(props: { i18n: I18n; round: Tally; best: Tally; again(): void; back(): void }) {
  const t = (key: TextKey) => props.i18n.t(key);
  return (
    <Screen
      name="spot-end"
      title={t('spot.end')}
      titleScrolls
      onBack={props.back}
      actions={
        <>
          <Button onPress={() => props.back()}>{t('ui.back')}</Button>
          <Button primary onPress={() => props.again()}>{t('spot.again')}</Button>
        </>
      }
    >
      <Paper class="spot-page">
        <Counts i18n={props.i18n} round={props.round} />
      </Paper>
      <Paper class="spot-page spot-best">
        <h2>{t('spot.best')}</h2>
        <Counts i18n={props.i18n} round={props.best} />
      </Paper>
    </Screen>
  );
}
