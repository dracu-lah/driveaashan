/** What the game cannot teach, credits, map data and licences. */
import { createSignal, For, Match, onSettled, Show, Switch } from 'solid-js';
import type { I18n } from '../../app/i18n.ts';
import { Button } from '../parts/Button.tsx';
import { openModal } from '../parts/modal.ts';
import { Screen } from '../parts/Screen.tsx';
import { copyright, credits, LICENCE_TEXTS, read, section, type Package } from './aboutFiles.ts';
import { AboutText } from './AboutText.tsx';
import './about.css';

export type FileTopic = 'limits' | 'credits' | 'map' | 'licences';

const LIMITS = ['feel', 'size', 'parking', 'looks', 'judging', 'traffic', 'not_here', 'proof'] as const;

export function AboutScreen(props: { i18n: I18n; topic: FileTopic; onClose(): void }) {
  const [lines, setLines] = createSignal<string[]>([]);
  const [packages, setPackages] = createSignal<Package[]>([]);
  const [failed, setFailed] = createSignal(false);
  let holder!: HTMLDivElement;

  const fill = async () => {
    if (props.topic === 'credits') setLines(credits(await read('licences/ASSET-LICENSES.csv')));
    if (props.topic === 'map') setLines(section(await read('licences/NOTICE.md'), 'Map and height data'));
    if (props.topic !== 'licences') return;
    const ours = copyright(await read('licences/NOTICE.md'));
    setLines(ours ? [ours] : []);
    // Only a build writes the list of packages.
    await read('licences/packages.json').then((list) => setPackages(JSON.parse(list) as Package[]));
  };

  onSettled(() => {
    openModal(holder.querySelector('dialog')!);
    fill().catch(() => setFailed(true));
  });

  return (
    <div ref={(element) => (holder = element)}>
      <Screen
        name="about"
        title={props.i18n.t(`about.${props.topic}`)}
        onBack={props.onClose}
        actions={
          <Button primary onPress={() => props.onClose()}>
            {props.i18n.t('ui.back')}
          </Button>
        }
      >
        {/* Focusable, so that Page Down reaches the end without a pointer. */}
        <article tabindex="0">
          <Show when={failed()}>
            <p role="alert">{props.i18n.t('about.unreadable')}</p>
          </Show>
          {/* Credits, map data and licences are kept in English, the words their terms give. */}
          <Show when={props.i18n.lang !== 'en' && props.topic !== 'limits'}>
            <p>{props.i18n.t('about.english_only')}</p>
          </Show>
          <Switch>
            <Match when={props.topic === 'limits'}>
              <ul>
                <For each={LIMITS}>{(name) => <li>{props.i18n.t(`limits.${name}`)}</li>}</For>
              </ul>
            </Match>
            <Match when={props.topic === 'credits'}>
              <ul lang="en">
                <For each={lines()}>{(line) => <li>{line}</li>}</For>
              </ul>
            </Match>
            <Match when={props.topic !== 'limits'}>
              <div lang="en">
                <For each={lines()}>{(line) => <p>{line}</p>}</For>
                <Show when={props.topic === 'licences'}>
                  <For each={LICENCE_TEXTS}>
                    {(path) => <AboutText path={path} name={path.split('/').at(-1)!} failed={props.i18n.t('about.unreadable')} />}
                  </For>
                  <For each={packages()}>
                    {(one) => (
                      <details>
                        <summary>{`${one.name} ${one.version}, ${one.identifier}`}</summary>
                        <pre>{one.text}</pre>
                      </details>
                    )}
                  </For>
                </Show>
              </div>
            </Match>
          </Switch>
        </article>
      </Screen>
    </div>
  );
}
