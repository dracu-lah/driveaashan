import { createSignal, flush } from 'solid-js';
import { render } from '@solidjs/web';
import type { I18n } from '../../app/i18n.ts';
import * as rules from '../../app/quiz.ts';
import { quizPool } from '../../app/quizData.ts';
import { suggestName } from '../../friends/names.ts';
import { createPictures } from '../../render/questionPicture.ts';
import { openModal } from '../parts/modal.ts';
import { openLong } from './long/index.tsx';
import { QuizScreen } from './QuizScreen.tsx';

/** The names of the last round, offered again until the game is closed. */
let lastPlayers: number[] | null = null;
/** Questions already asked since the game was opened. */
const seen = new Set<number>();

export interface QuizOptions {
  i18n: I18n;
  /** Called after a reveal with the number of players who were right. */
  cheer?(right: number): void;
  close(): void;
  /** A friend's round from a link: their questions, and their choices shown after one's own. */
  friend?: { name: number; questions: number[]; picks: number[] };
  /** Given where a finished round of one player can be sent on. */
  send?(answers: { question: number; rev: number; choice: number }[]): void;
  /** A round for one over these questions, to practise them. */
  practise?: number[];
}

/**
 * Opens the road questions over `parent`, which must be inside `.vd-ui`. A round
 * that a reload broke off goes on. Show the way here only if `quizAvailable()`.
 */
export function openQuiz(parent: HTMLElement, options: QuizOptions): void {
  const { i18n, cheer, close, send, friend: sent, practise } = options;
  const pool = quizPool();
  const questions = new Map(pool.map((q) => [q.n, q]));
  if (!pool.length) return close();
  const pictures = createPictures();
  const root = document.createElement('div');
  parent.append(root);

  const newNames = () => {
    const names: number[] = [];
    for (let i = 0; i < 2; i++) names.push(suggestName(Math.random, names));
    return names;
  };
  let friend = sent;
  if (practise) rules.keep(rules.newQuiz([suggestName(Math.random, [])], practise), sessionStorage);
  const [quiz, setQuiz] = createSignal<rules.Quiz | null>(
    friend ? rules.newQuiz([suggestName(Math.random, [friend.name])], friend.questions) : rules.kept(sessionStorage, questions),
  );
  const [players, setPlayers] = createSignal<number[]>(lastPlayers ?? newNames());
  const [count, setCount] = createSignal(rules.ROUND_LENGTHS[0]);

  const focusNext = () => {
    const dialog = root.querySelector('dialog')!;
    dialog.querySelector('.screen-body')!.scrollTop = 0;
    const first = dialog.querySelector<HTMLElement>('.quiz-option:not([disabled])') ?? dialog.querySelector<HTMLElement>('.btn.primary');
    first?.focus({ preventScroll: true });
  };
  const show = (value: rules.Quiz | null) => {
    // A friend's round comes back from its link, and must not replace one kept here.
    if (!friend) rules.keep(value, sessionStorage);
    setQuiz(value);
    flush();
    focusNext();
  };
  const deal = () => {
    const dealt = rules.deal(pool, Math.min(count(), pool.length), Math.random, seen);
    for (const n of dealt) seen.add(n);
    lastPlayers = players();
    show(rules.newQuiz(players(), dealt));
  };
  const remove = () => {
    dispose();
    root.remove();
    pictures.destroy();
  };
  const leave = () => {
    remove();
    close();
  };
  /** What is on screen: with the friend's choices once one's own are shown. */
  const shown = () => {
    const now = quiz();
    return now && friend && (now.phase === 'reveal' || now.phase === 'end') ? rules.withFriend(now, friend) : now;
  };
  const set = (names: number[]) => {
    setPlayers(names);
    flush();
  };

  const actions = {
    rename: (seat: number) => set(players().map((id, i) => (i === seat ? suggestName(Math.random, players()) : id))),
    add: () => set([...players(), suggestName(Math.random, players())]),
    remove(seat: number) {
      set(players().filter((_, i) => i !== seat));
      root.querySelector<HTMLElement>('.btn.primary')?.focus();
    },
    setCount,
    start: deal,
    ready: () => show(rules.ready(quiz()!)),
    choose(option: number) {
      const after = rules.choose(quiz()!, option);
      show(after);
      if (after.phase === 'reveal') cheer?.(after.picks[after.at].filter((pick) => pick === questions.get(after.questions[after.at])!.answer).length);
    },
    next: () => show(rules.next(quiz()!)),
    again() {
      setPlayers(quiz()!.players);
      friend = undefined;
      deal();
    },
    back() {
      const now = quiz();
      if (now && now.phase !== 'end') return show(rules.stop(now));
      if (now && !friend) return show(null);
      leave();
    },
  };

  const long = () => {
    const back = () => openQuiz(parent, { ...options, practise: undefined });
    remove();
    openLong(parent, {
      i18n,
      questions,
      picture: (question) => pictures.of(question),
      back,
      practise: (missed) => openQuiz(parent, { ...options, practise: missed }),
    });
  };

  const sendOn = () => {
    const { questions: asked, picks } = quiz()!;
    remove();
    rules.keep(null, sessionStorage);
    send!(asked.map((n, i) => ({ question: n, rev: questions.get(n)!.rev, choice: picks[i]![0]! })));
  };

  const dispose = render(
    () => (
      <QuizScreen
        {...actions}
        i18n={i18n}
        quiz={shown()}
        // A link holds no more than the longest ordinary round.
        send={send && quiz()?.players.length === 1 && quiz()!.questions.length <= Math.max(...rules.ROUND_LENGTHS) ? sendOn : undefined}
        long={long}
        players={players()}
        count={count()}
        questions={questions}
        picture={(question) => pictures.of(question)}
        test={new URLSearchParams(location.search).has('test')}
      />
    ),
    root,
  );
  flush();
  const dialog = root.querySelector('dialog')!;
  // The digits pick a choice; the arrows are the menus' own.
  dialog.addEventListener('keydown', (event) => {
    const digit = dialog.querySelectorAll<HTMLButtonElement>('.quiz-option:not([disabled])')[Number(event.key) - 1];
    digit?.click();
    digit?.focus();
  });
  openModal(dialog);
  if (quiz()) focusNext();
}
