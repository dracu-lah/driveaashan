/** Send a bay, open a friend's link, and the results kept from them. */
import { encode } from 'uqr';
import { answer, judge, playable, sameQuestions, setupOf } from '../../app/challenge.ts';
import type { Attempt, Setup } from '../../app/attempt.ts';
import { openBoard, type Kept } from '../../friends/board.ts';
import { isCard, type CardFacts, type CardId } from '../../friends/cards.ts';
import { cutLink, readLink, writeLink, type QuizLink, type RunLink } from '../../friends/link.ts';
import { nameOf, suggestName } from '../../friends/names.ts';
import type { Score } from '../../friends/score.ts';
import type { Flow } from './flow.ts';
import type { SheetView } from './Sheet.tsx';
import { cardName, cardPicks, planView, t, table, winner } from './words.ts';

/** More modules than this are too small to be read off a phone. */
const QR_LIMIT = 800;

interface Theirs {
  run: RunLink;
  score: Score;
  fragment: string;
}

export function linkFlow(flow: Flow) {
  const { i18n } = flow.game;
  const board = openBoard(localStorage);
  let nickname: number | null = null;
  const own = (): number => (nickname ??= suggestName(Math.random, []));
  const newSeed = (): number => Math.floor(Math.random() * 2 ** 32);
  /** A link carries only a number, so the name it gives is said as a friend's. */
  const who = (id: number, again = 1): string => t(i18n, 'friend', { name: nameOf(id, i18n.lang) + (again > 1 ? ` ${again}` : '') });
  const mySetup = (card: CardId, seed = newSeed()): Setup => ({
    card, seed, vehicle: 'small', gearbox: flow.gearbox(),
  });
  const setupLine = ({ card, vehicle, gearbox }: Setup): string => `${cardName(i18n, card)} · ${t(i18n, `car_${vehicle}`)} · ${t(i18n, `gear_${gearbox}`)}`;

  function cards(): void {
    flow.show({ title: t(i18n, 'send'), lines: [t(i18n, 'how_any')], picks: cardPicks(i18n, (card) => void drive(mySetup(card))), actions: [], back: flow.panel });
  }

  /** Drives a bay; with `theirs`, the first finished try is the one compared. */
  async function drive(setup: Setup, theirs?: Theirs, first?: Attempt, follow = false): Promise<void> {
    let tried = await flow.drive(setup, follow ? theirs?.run.points : undefined);
    if (tried === 'dropped') return;
    // Once a try has counted, leaving a later one goes back to the comparison.
    if (!tried) {
      if (!first) return theirs ? void invited(theirs) : flow.panel();
      tried = first;
    }
    const current = flow.claim();
    const facts = await flow.facts(setup);
    if (!current()) return;
    const counted = first ?? (tried.finished ? tried : undefined);
    if (!counted) {
      return flow.show({
        title: t(i18n, 'stopped'),
        // Why there is nothing to send or compare yet, and where the car was left.
        lines: [t(i18n, `how_${setup.card}`), t(i18n, theirs ? 'stopped_compare' : 'stopped_link')],
        plan: planView(i18n, setup.card, facts, [{ points: tried.way.points }]),
        actions: [{ label: t(i18n, 'try_again'), primary: true, onPress: () => void drive(setup, theirs) }],
        back: theirs ? () => void invited(theirs) : flow.panel,
      });
    }
    if (theirs) compared(setup, theirs, counted, facts);
    else send(setup, counted, facts, () => void drive(setup));
  }

  interface Shared {
    title: string;
    label: string;
    words: string;
    fragment: string;
    lines?: string[];
    plan?: SheetView['plan'];
    again?: () => void;
    back?: () => void;
  }

  /** The words that will be sent, with copy, share and a QR code. */
  function share({ title, label, words, fragment, lines = [], plan, again, back = flow.panel }: Shared): void {
    const url = `${location.origin}${location.pathname}${fragment}`;
    const text = `${words} ${url}`;
    const sheet = (said?: string, qr?: boolean[][]): SheetView => ({
      title,
      lines: [...lines, ...(said ? [said] : [])],
      // The QR code takes the place of the words: both do not fit a short screen.
      input: qr ? undefined : { label, value: text, readOnly: true, onText() {} },
      qr,
      plan: qr ? undefined : plan,
      back,
      actions: [
        ...(again ? [{ label: t(i18n, 'try_again'), onPress: again }] : []),
        ...(url.length <= QR_LIMIT ? [{ label: t(i18n, 'qr'), onPress: () => flow.change(sheet(said, qr ? undefined : encode(url, { border: 0 }).data)) }] : []),
        ...(navigator.share ? [{ label: t(i18n, 'share'), onPress: () => void navigator.share({ text }).catch(() => {}) }] : []),
        {
          label: t(i18n, 'copy'),
          primary: true,
          onPress: () =>
            void Promise.resolve()
              .then(() => navigator.clipboard.writeText(text))
              .then(
                () => flow.change(sheet(t(i18n, 'copied'), qr)),
                () => flow.change(sheet(t(i18n, 'not_copied'), qr)),
              ),
        },
      ],
    });
    flow.show(sheet());
  }

  function send(setup: Setup, tried: Attempt, facts: CardFacts, again: () => void, back: () => void = flow.panel): void {
    const { fragment, invitation } = answer(setup, tried, facts, own());
    if (!fragment) return back();
    const { touches, corrections } = flow.score(tried, facts);
    const card = cardName(i18n, setup.card);
    share({
      title: t(i18n, 'send'),
      label: card,
      words: invitation ? t(i18n, 'words_bay', { card }) : t(i18n, touches ? 'words' : 'words_clean', { card, touches, corrections }),
      fragment,
      lines: invitation ? [t(i18n, 'too_long')] : [],
      plan: planView(i18n, setup.card, facts, [{ points: tried.way.points }]),
      again,
      back,
    });
  }

  /** The bay alone, with no way driven: from the results of a parking level. */
  function sendBay(card: CardId): void {
    const fragment = writeLink({ kind: 'invite', nickname: own(), bays: [{ card, seed: newSeed() }] })!;
    const name = cardName(i18n, card);
    share({ title: t(i18n, 'send'), label: name, words: t(i18n, 'words_bay', { card: name }), fragment });
  }

  function sendQuiz(answers: QuizLink['answers']): void {
    const fragment = writeLink({ kind: 'quiz', nickname: own(), answers });
    if (!fragment) return flow.panel();
    const n = answers.length;
    share({ title: t(i18n, 'send_these'), label: i18n.t('friends.title'), words: t(i18n, 'quiz_words', { n }), fragment });
  }

  function compared(setup: Setup, theirs: Theirs, mine: Attempt, facts: CardFacts, kept = false, said?: string): void {
    const score = flow.score(mine, facts);
    const names: [string, string] = [t(i18n, 'you'), who(theirs.run.nickname)];
    const again = () => compared(setup, theirs, mine, facts, kept);
    flow.show({
      title: cardName(i18n, setup.card),
      lines: [t(i18n, score.touches + theirs.score.touches ? 'together' : 'together_clean', { bays: 2, touches: score.touches + theirs.score.touches }), winner(i18n, names, score, theirs.score), ...(said ? [said] : [])],
      plan: planView(i18n, setup.card, facts, [{ name: names[0], points: mine.way.points }, { name: names[1], points: theirs.run.points }], setup.vehicle, flow.game.ui.reduced),
      planAction: { label: t(i18n, 'follow'), onPress: () => void drive(setup, theirs, mine, true) },
      table: table(i18n, names, [score, theirs.score]),
      actions: [
        { label: t(i18n, 'try_again'), onPress: () => void drive(setup, theirs, mine) },
        {
          label: t(i18n, kept ? 'is_kept' : 'keep'),
          disabled: kept,
          onPress() {
            const { card, seed, vehicle, gearbox } = setup;
            const stored = board.keep({
              card, seed, vehicle, gearbox, fingerprint: facts.fingerprint, nickname: theirs.run.nickname,
              theirs: theirs.score, mine: score, theirWay: theirs.fragment,
              myWay: answer(setup, mine, facts, own()).fragment ?? undefined,
            });
            compared(setup, theirs, mine, facts, stored, stored ? undefined : t(i18n, 'newer_board'));
          },
        },
        { label: t(i18n, 'send_back'), primary: true, onPress: () => send(setup, mine, facts, () => void drive(setup, theirs, mine), again) },
      ],
      back: flow.panel,
    });
  }

  async function invited(theirs: Theirs): Promise<void> {
    const setup = setupOf(theirs.run);
    const current = flow.claim();
    const facts = await flow.facts(setup);
    if (!current()) return;
    flow.show({
      title: t(i18n, 'sent', { name: who(theirs.run.nickname) }),
      lines: [setupLine(setup), t(i18n, `how_${setup.card}`), t(i18n, 'first_counts')],
      plan: planView(i18n, setup.card, facts, []),
      actions: [{ label: t(i18n, 'try'), primary: true, onPress: () => void drive(setup, theirs) }],
      back: flow.panel,
    });
  }

  function bad(why: string, play?: () => void, update = false): void {
    flow.show({
      title: t(i18n, 'paste'),
      lines: [t(i18n, `bad_${why}`)],
      actions: [
        ...(update ? [{ label: t(i18n, 'update'), onPress: () => flow.game.offline.update() }] : []),
        { label: t(i18n, 'play_bay'), primary: true, onPress: play ?? cards },
      ],
      back: flow.panel,
    });
  }

  function newer(): void {
    const { offline } = flow.game;
    offline.check();
    bad('newer', undefined, offline.updateReady);
    const current = flow.claim();
    // The service worker says several things before the update is there.
    const stop = offline.onChange(() => {
      if (current() && !offline.updateReady) return;
      stop();
      if (current()) bad('newer', undefined, true);
    });
    flow.cleanup(stop);
  }

  /** True when the link can be opened by somebody who has not chosen a language yet. */
  const good = (fragment: string): boolean => readLink(fragment).ok;

  async function receive(fragment: string): Promise<void> {
    const read = readLink(fragment);
    if (!read.ok) return read.reason === 'newer' ? newer() : bad(read.reason);
    const { link } = read;
    if (link.kind === 'quiz') return questions(link);
    if (link.kind === 'invite') {
      const bays = link.bays.filter((bay) => isCard(bay.card));
      // Every number is known, so a card this game does not offer has been withdrawn.
      if (!bays.length) return bad('old');
      return flow.show({
        title: t(i18n, 'sent', { name: who(link.nickname) }),
        picks: bays.map(({ card, seed }) => ({ label: cardName(i18n, card), onPress: () => void drive(mySetup(card as CardId, seed)) })),
        actions: [],
        back: flow.panel,
      });
    }
    if (!playable(link.card, link.vehicle)) return bad('old');
    const setup = setupOf(link);
    const current = flow.claim();
    const facts = await flow.facts(setup);
    if (!current()) return;
    const judged = judge(link, facts);
    if (!judged.ok) return bad(judged.why, () => void drive(setup));
    await invited({ run: link, score: judged.score, fragment });
  }

  async function questions(link: QuizLink): Promise<void> {
    const current = flow.claim();
    const pool = await flow.questions();
    if (!current()) return;
    const { questions: asked, picks, changed } = sameQuestions(link, pool);
    const said = changed === 1 ? [t(i18n, 'quiz_changed_one')] : changed ? [t(i18n, 'quiz_changed', { n: changed })] : [];
    if (!asked.length) return flow.show({ title: t(i18n, 'paste'), lines: said, actions: [], back: flow.panel });
    flow.show({
      title: t(i18n, 'sent_quiz', { name: who(link.nickname) }),
      lines: [t(i18n, 'quiz_count', { n: asked.length }), ...said],
      actions: [{ label: t(i18n, 'try'), primary: true, onPress: () => flow.quiz({ friend: { name: link.nickname, questions: asked, picks } }) }],
      back: flow.panel,
    });
  }

  function paste(): void {
    let text = '';
    flow.show({
      title: t(i18n, 'paste'),
      input: { label: t(i18n, 'paste'), onText: (value) => (text = value) },
      // Anything that holds no link reads as a cut one.
      actions: [{ label: t(i18n, 'open'), primary: true, onPress: () => void receive(cutLink(text) ?? '') }],
      back: flow.panel,
    });
  }

  function results(): void {
    const kept = board.list();
    if (!kept.length) return flow.panel();
    flow.show({
      title: t(i18n, 'kept'),
      picks: kept.map((entry, at) => ({
        label: `${who(entry.nickname, entry.again)} · ${isCard(entry.card) ? cardName(i18n, entry.card) : entry.card}`,
        note: winner(i18n, [t(i18n, 'you'), who(entry.nickname, entry.again)], entry.mine, entry.theirs),
        onPress: () => void one(entry, at),
      })),
      actions: [
        {
          label: t(i18n, 'delete_all'),
          onPress() {
            board.clear();
            flow.panel();
          },
        },
      ],
      back: flow.panel,
    });
  }

  async function one(entry: Kept, at: number): Promise<void> {
    const current = flow.claim();
    const names: [string, string] = [t(i18n, 'you'), who(entry.nickname, entry.again)];
    const view: SheetView = {
      title: isCard(entry.card) ? cardName(i18n, entry.card) : entry.card,
      lines: [winner(i18n, names, entry.mine, entry.theirs)],
      table: table(i18n, names, [entry.mine, entry.theirs]),
      actions: [
        {
          label: t(i18n, 'delete'),
          onPress() {
            board.remove(at);
            results();
          },
        },
      ],
      back: results,
    };
    if (playable(entry.card, entry.vehicle)) {
      const card = entry.card as CardId;
      const facts = await flow.facts({ card, seed: entry.seed, vehicle: entry.vehicle as Setup['vehicle'] });
      if (facts.fingerprint !== entry.fingerprint) view.lines!.push(t(i18n, 'older'));
      else {
        const ways = [entry.myWay, entry.theirWay].flatMap((way, i) => {
          const read = way ? readLink(way) : undefined;
          return read?.ok && read.link.kind === 'run' ? [{ name: names[i], points: read.link.points }] : [];
        });
        view.plan = planView(i18n, card, facts, ways, entry.vehicle as Setup['vehicle'], flow.game.ui.reduced);
      }
    }
    if (current()) flow.show(view);
  }

  return { cards, paste, results, receive, good, sendBay, sendQuiz, kept: () => board.list().length };
}
