/** "Set up your wheel": one question at a time, answered with the controls themselves. */
import { createMemo, createSignal, onSettled, Show } from 'solid-js';
import type { I18n } from '../../app/i18n.ts';
import { createWatcher, loadProfiles, saveProfiles } from '../../input/gamepadProfile.ts';
import { PROFILES_CHANGED } from '../../input/padMenu.ts';
import { Button } from '../parts/Button.tsx';
import { openModal } from '../parts/modal.ts';
import { Screen } from '../parts/Screen.tsx';
import { answersItself, createAnswers, STEPS, type Step } from './steps.ts';

const question = (step: Step): string => {
  if (step.kind === 'pedal') return `pads.press_${step.name}`;
  if (step.kind === 'gear') return step.gear < 0 ? 'pads.gear_reverse' : 'pads.gear';
  if (step.kind === 'button') return `pads.button_${step.name}`;
  return `pads.turn_${step.kind}`;
};

export function ControllersScreen(props: { i18n: I18n; onClose(): void }) {
  const [at, setAt] = createSignal(0);
  const [missed, setMissed] = createSignal(false);
  const [failed, setFailed] = createSignal(false);
  const [connected, setConnected] = createSignal(false);
  const step = createMemo(() => STEPS[at()]);
  const answers = createAnswers();
  let watcher = createWatcher();
  let index = 0;
  let body!: HTMLElement;

  const finish = (): void => {
    const profiles = { ...loadProfiles(localStorage), ...answers.made };
    if (!saveProfiles(localStorage, profiles)) setFailed(true);
    window.dispatchEvent(new Event(PROFILES_CHANGED));
  };

  const advance = (): void => {
    index++;
    watcher = createWatcher();
    setMissed(false);
    setAt(index);
    if (index === STEPS.length) finish();
  };

  const next = (): void => {
    const current = STEPS[index]!;
    if (answers.take(current, watcher)) advance();
    else setMissed(true);
  };

  onSettled(() => {
    const dialog = body.closest('dialog')!;
    // Pad presses are answers here, not menu moves.
    dialog.setAttribute('data-pad-raw', '');
    openModal(dialog);
    let frame = requestAnimationFrame(function poll() {
      const pads = navigator.getGamepads?.() ?? [];
      setConnected(pads.some(Boolean));
      watcher.watch(pads);
      const current = STEPS[index];
      if (current && answersItself(current) && answers.take(current, watcher)) advance();
      frame = requestAnimationFrame(poll);
    });
    return () => cancelAnimationFrame(frame);
  });

  const close = (): void => {
    body.closest('dialog')!.close();
    props.onClose();
  };

  return (
    <Screen
      name="controllers"
      title={props.i18n.t('pads.title')}
      onBack={close}
      actions={
        <>
          <Button onPress={close}>{props.i18n.t('ui.back')}</Button>
          <Show when={step()}>
            <Button onPress={advance}>{props.i18n.t('pads.skip')}</Button>
          </Show>
          <Show when={step() && !answersItself(step()!)}>
            <Button primary onPress={next}>
              {props.i18n.t('ui.next')}
            </Button>
          </Show>
        </>
      }
    >
      <div aria-live="polite" ref={(element) => (body = element)}>
        <Show when={connected()} fallback={<p>{props.i18n.t('pads.none')}</p>}>
          <p>
            {step()
              ? props.i18n.t(question(step()!), { gear: (step() as { gear?: number }).gear ?? '' })
              : props.i18n.t(failed() ? 'pads.not_saved' : 'pads.done')}
          </p>
          <Show when={missed()}>
            <p>{props.i18n.t('pads.nothing')}</p>
          </Show>
        </Show>
      </div>
    </Screen>
  );
}
