import { For, Show } from 'solid-js';
import type { Aside } from '../../app/company.ts';
import type { TextKey } from '../../sim/types.ts';
import { AsideLine } from '../parts/AsideLine.tsx';
import { Button } from '../parts/Button.tsx';
import { Screen } from '../parts/Screen.tsx';
import { HoldButton } from './HoldButton.tsx';
import { Plan, type PlanView } from './Plan.tsx';
import './friends.css';

export interface Action {
  label: string;
  primary?: boolean;
  disabled?: boolean;
  /** Acts only after a press of 0.6 s. */
  hold?: boolean;
  onPress(): void;
}

export interface SheetView {
  title: string;
  lines?: string[];
  /** Who won, large over everything else. */
  banner?: string;
  /** The companion's word on it. */
  aside?: Aside;
  /** Looks up the aside's keys. */
  say?(key: TextKey): string;
  /** One under another, each with what it is about. */
  picks?: { label: string; note?: string; pressed?: boolean; disabled?: boolean; onPress(): void }[];
  plan?: PlanView;
  /** A button under the drawing of the parking bay. */
  planAction?: Action;
  table?: { head: string[]; rows: string[][] };
  /** Modules of a QR code. */
  qr?: boolean[][];
  input?: { label: string; value?: string; readOnly?: boolean; onText(text: string): void };
  actions: Action[];
  back(): void;
}

/** Quiet modules round a QR code. */
const QUIET = 4;

export function Sheet(props: { view: SheetView; backLabel: string }) {
  return (
    <Screen
      name="friends"
      title={props.view.title}
      onBack={() => props.view.back()}
      actions={
        <>
          <Button onPress={() => props.view.back()}>{props.backLabel}</Button>
          <For each={props.view.actions}>
            {(action) =>
              action.hold ? (
                <HoldButton onHeld={() => action.onPress()}>{action.label}</HoldButton>
              ) : (
                <Button primary={action.primary} disabled={action.disabled} onPress={() => action.onPress()}>{action.label}</Button>
              )
            }
          </For>
        </>
      }
    >
      <div class="friend-cols">
        <div>
          <Show when={props.view.banner}>
            <p class="friend-winner">{props.view.banner}</p>
          </Show>
          <Show when={props.view.aside}>{(aside) => <AsideLine t={props.view.say!} aside={aside()} />}</Show>
          <For each={props.view.lines}>{(line) => <p class="friend-line">{line}</p>}</For>
          <Show when={props.view.input}>
            {(input) => (
              <label class="friend-input">
                <span>{input().label}</span>
                <textarea
                  rows="3"
                  ref={(element) => queueMicrotask(() => (element.scrollTop = 0))}
                  readonly={input().readOnly}
                  value={input().value ?? ''}
                  onInput={(event) => input().onText(event.currentTarget.value)}
                />
              </label>
            )}
          </Show>
          <Show when={props.view.picks}>
            <ul class="friend-picks">
              <For each={props.view.picks}>
                {(pick) => (
                  <li>
                    <button
                      type="button"
                      class="btn friend-pick"
                      disabled={pick.disabled}
                      aria-pressed={pick.pressed === undefined ? undefined : pick.pressed ? 'true' : 'false'}
                      onClick={() => pick.onPress()}
                    >
                      <strong>{pick.label}</strong>
                      <Show when={pick.note}>
                        <small>{pick.note}</small>
                      </Show>
                    </button>
                  </li>
                )}
              </For>
            </ul>
          </Show>
          <Show when={props.view.planAction}>
            {(action) => (
              <div class="friend-follow">
                <Button onPress={() => action().onPress()}>{action().label}</Button>
              </div>
            )}
          </Show>
          <Show when={props.view.table}>
            {(table) => (
              <table class="friend-table">
                <thead>
                  <tr>
                    <For each={table().head}>{(cell) => <th scope="col">{cell}</th>}</For>
                  </tr>
                </thead>
                <tbody>
                  <For each={table().rows}>
                    {(row) => (
                      <tr>
                        <th scope="row">{row[0]}</th>
                        <For each={row.slice(1)}>{(cell) => <td>{cell}</td>}</For>
                      </tr>
                    )}
                  </For>
                </tbody>
              </table>
            )}
          </Show>
        </div>
        <Show when={props.view.qr || props.view.plan}>
          <div class="friend-side">
              <Show when={props.view.qr}>
                {(modules) => (
                  <svg class="friend-qr" viewBox={`${-QUIET} ${-QUIET} ${modules().length + 2 * QUIET} ${modules().length + 2 * QUIET}`} role="img" aria-label="QR">
                    <path d={modules().flatMap((row, y) => row.flatMap((dark, x) => (dark ? [`M${x} ${y}h1v1h-1z`] : []))).join('')} />
                  </svg>
                )}
              </Show>
              <Show when={props.view.plan}>{(plan) => <Plan view={plan()} />}</Show>
          </div>
        </Show>
      </div>
    </Screen>
  );
}
