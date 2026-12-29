import { For, Show } from 'solid-js';
import type { FullScreen } from '../../app/fullScreen.ts';
import type { I18n } from '../../app/i18n.ts';
import { KEYS } from '../../input/keys.ts';
import type { TextKey } from '../../sim/types.ts';
import { Button } from '../parts/Button.tsx';
import { FullScreenButton } from '../parts/FullScreenButton.tsx';
import { MarkTag } from '../parts/MarkTag.tsx';
import { Paper } from '../parts/Paper.tsx';
import { Screen } from '../parts/Screen.tsx';
import { KeyList } from './KeyList.tsx';
import type { KeyRow } from './keyRows.ts';
import './pause.css';

export interface PauseView {
  title: TextKey;
  /** Notes from the small habits so far. */
  noted: TextKey[];
  /** Leaving keeps the legs already driven. */
  saved?: boolean;
}

type PauseAction = 'resume' | 'restart' | 'settings' | 'leave' | 'replayGear';

const CHOICES: [PauseAction, TextKey][] = [
  ['resume', 'pause.resume'],
  ['restart', 'pause.restart'],
  ['settings', 'ui.settings'],
  ['leave', 'ui.map'],
];

export function PauseScreen(props: { i18n: I18n; view: PauseView; fullScreen?: FullScreen; gearReplay?: boolean; keys?: KeyRow[]; onAct(action: PauseAction): void }) {
  const board = (action: PauseAction, key: TextKey) => (
    <Button arrow primary={action === 'resume'} onPress={() => props.onAct(action)}>
      {props.i18n.t(key)}
    </Button>
  );

  return (
    <Screen name="pause" title={props.i18n.t('pause.title')} onBack={() => props.onAct('resume')} backKeys={KEYS.pause}>
      <FullScreenButton i18n={props.i18n} screen={props.fullScreen} />
      <nav class="post">
        <For each={CHOICES}>{([action, key]) => board(action, key)}</For>
        <Show when={props.view.saved}>
          <p class="saved">{props.i18n.t('pause.leave')}</p>
        </Show>
      </nav>
      <Show when={props.view.noted.length > 0 || props.gearReplay || props.keys}>
        <div class="papers">
          <Show when={props.view.noted.length > 0}>
            <Paper class="noted" tilt={-1}>
              <h2>{props.i18n.t(props.view.title)}</h2>
              <h3>{props.i18n.t('pause.noted')}</h3>
              <ul>
                <For each={props.view.noted}>
                  {(key) => (
                    <li>
                      {props.i18n.t(key)} <MarkTag i18n={props.i18n} textKey={key} />
                    </li>
                  )}
                </For>
              </ul>
            </Paper>
          </Show>
          <Show when={props.gearReplay}>{board('replayGear', 'gearCoach.showAgain')}</Show>
          <Show when={props.keys}>
            <KeyList i18n={props.i18n} rows={props.keys!} />
          </Show>
        </div>
      </Show>
    </Screen>
  );
}
