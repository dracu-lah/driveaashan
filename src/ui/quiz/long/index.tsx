import { createSignal, flush } from 'solid-js';
import { render } from '@solidjs/web';
import type { I18n } from '../../../app/i18n.ts';
import * as rules from '../../../app/longRound.ts';
import type { Question } from '../../../friends/questions.ts';
import { openModal } from '../../parts/modal.ts';
import { LongScreen, type LongView } from './LongScreen.tsx';

interface LongOptions {
  i18n: I18n;
  questions: ReadonlyMap<number, Question>;
  picture(question: Question): string | null;
  back(): void;
  /** A round with answers shown, over the questions that were missed. */
  practise(questions: number[]): void;
}

const TICK_MS = 250;

/** Opens the long round over `parent`. A round left half way is offered again. */
export function openLong(parent: HTMLElement, { i18n, questions, picture, back, practise }: LongOptions): void {
  const root = document.createElement('div');
  parent.append(root);
  const kept = rules.keptLong(localStorage, questions);
  const [view, setView] = createSignal<LongView>('intro');
  const [round, setRound] = createSignal<rules.LongRound | null>(kept);
  const [timed, setTimed] = createSignal(kept?.timed ?? true);

  const focusNext = () => {
    const dialog = root.querySelector('dialog')!;
    dialog.querySelector('.screen-body')!.scrollTop = 0;
    const first = dialog.querySelector<HTMLElement>('.quiz-option') ?? dialog.querySelector<HTMLElement>('.btn.primary');
    first?.focus({ preventScroll: true });
  };
  const save = (value: rules.LongRound | null) => {
    rules.keepLong(value, localStorage);
    setRound(value);
  };
  const show = (next: LongView) => {
    setView(next);
    flush();
    focusNext();
  };
  /** After a change of question, by hand or because the time ran out. */
  const moved = (value: rules.LongRound) => {
    save(value);
    show(value.done ? 'end' : 'ask');
  };

  // Time counts only while the question is in sight.
  let last = performance.now();
  const timer = setInterval(() => {
    const now = performance.now();
    const gone = Math.min((now - last) / 1000, 1);
    last = now;
    const current = round();
    if (view() !== 'ask' || document.hidden || !current?.timed) return;
    const after = rules.tick(current, gone);
    if (after.at !== current.at || after.done) return moved(after);
    save(after);
    flush();
  }, TICK_MS);
  const seen = () => (last = performance.now());
  document.addEventListener('visibilitychange', seen);

  const remove = () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', seen);
    dispose();
    root.remove();
  };
  const ask = (value: rules.LongRound) => {
    seen();
    save(value);
    show(value.done ? 'end' : 'ask');
  };

  const actions = {
    setTimed,
    start: () => ask(rules.newLong(rules.dealLong([...questions.values()], Math.random), timed())),
    resume: () => ask({ ...round()!, timed: timed() }),
    choose: (option: number) => {
      save(rules.pick(round()!, option));
      flush();
    },
    next: () => moved(rules.advance(round()!)),
    practise() {
      const missed = rules.longScore(round()!, questions).wrong.map((w) => w.question.n);
      rules.keepLong(null, localStorage);
      remove();
      practise(missed);
    },
    back() {
      if (view() === 'ask') return show('intro');
      // Leaving the results ends the round.
      if (view() === 'end') {
        save(null);
        return show('intro');
      }
      remove();
      back();
    },
  };

  const dispose = render(
    () => (
      <LongScreen
        {...actions}
        i18n={i18n}
        view={view()}
        round={round()}
        timed={timed()}
        open={rules.longAvailable([...questions.values()])}
        questions={questions}
        picture={picture}
        test={new URLSearchParams(location.search).has('test')}
      />
    ),
    root,
  );
  flush();
  const dialog = root.querySelector('dialog')!;
  dialog.addEventListener('keydown', (event) => {
    const digit = dialog.querySelectorAll<HTMLButtonElement>('.quiz-option')[Number(event.key) - 1];
    digit?.click();
    digit?.focus();
  });
  openModal(dialog);
}
