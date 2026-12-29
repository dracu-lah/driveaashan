/** Take turns: who, which bay, pass the phone, drive, compare. */
import { createCompany } from '../../app/company.ts';
import * as turns from '../../app/turns.ts';
import { CARD_IDS, type CardId } from '../../friends/cards.ts';
import { nameOf, suggestName } from '../../friends/names.ts';
import { nearest, type Score } from '../../friends/score.ts';
import type { Flow } from './flow.ts';
import { cardName, cardPicks, planView, t, table } from './words.ts';
import type { Attempt } from '../../app/attempt.ts';
import type { CardFacts } from '../../friends/cards.ts';

/** The names of the last contest, offered again until the game is closed. */
let lastPlayers: number[] | null = null;

const newSeed = (): number => Math.floor(Math.random() * 2 ** 32);

export function turnsFlow(flow: Flow) {
  const { i18n } = flow.game;
  const { settings } = flow.game.save.data;
  const company = createCompany({ chosen: () => settings.company, strength: () => settings.scolding });
  const names = (ids: number[]): string[] => ids.map((id) => nameOf(id, i18n.lang));

  function who(players = lastPlayers ?? newPlayers()): void {
    const change = (next: number[]) => who(next);
    flow.show({
      title: t(i18n, 'turns'),
      lines: [t(i18n, 'names')],
      picks: [
        ...players.map((id, seat) => ({
          label: nameOf(id, i18n.lang),
          onPress: () => change(players.map((old, i) => (i === seat ? suggestName(Math.random, players) : old))),
        })),
        ...(players.length < 4 ? [{ label: i18n.t('friends.add'), onPress: () => change([...players, suggestName(Math.random, players)]) }] : []),
        ...(players.length > 2
          ? [{ label: i18n.t('friends.remove', { name: nameOf(players.at(-1)!, i18n.lang) }), onPress: () => change(players.slice(0, -1)) }]
          : []),
      ],
      actions: [{ label: t(i18n, 'next'), primary: true, onPress: () => which(players) }],
      back: flow.panel,
    });
  }

  function newPlayers(): number[] {
    const players: number[] = [];
    for (let i = 0; i < 2; i++) players.push(suggestName(Math.random, players));
    return players;
  }

  function which(players: number[], rounds = 2): void {
    lastPlayers = players;
    const start = (card: CardId) => {
      const seeds = Array.from({ length: rounds }, newSeed);
      pass(turns.newContest(players, card, seeds));
    };
    flow.show({
      title: t(i18n, 'which'),
      picks: [
        ...cardPicks(i18n, start),
        { label: t(i18n, 'surprise'), onPress: () => start(CARD_IDS[Math.floor(Math.random() * CARD_IDS.length)]!) },
      ],
      actions: [{ label: t(i18n, 'rounds', { n: rounds }), onPress: () => which(players, (rounds % turns.ROUNDS.length) + 1) }],
      back: () => who(players),
    });
  }

  /** Hides bay and results until the next one has the phone. */
  function pass(contest: turns.Contest): void {
    turns.keepContest(contest, sessionStorage);
    if (turns.over(contest)) return void results(contest);
    const name = nameOf(contest.players[turns.seat(contest)]!, i18n.lang);
    const pad = navigator.getGamepads?.().some(Boolean);
    flow.show({
      title: i18n.t(pad ? 'friends.passPad' : 'friends.pass', { name }),
      // Where to park and how to finish, read before the phone is in the hands that drive.
      lines: [t(i18n, `how_${contest.card}`)],
      actions: [
        { label: t(i18n, 'goes_home'), onPress: () => leave(contest, name) },
        { label: t(i18n, 'hold', { name }), primary: true, hold: true, onPress: () => void drive(contest) },
      ],
      back: () => {
        turns.keepContest(null, sessionStorage);
        flow.panel();
      },
    });
  }

  /** Asked once: nobody is dropped by a stray tap. */
  function leave(contest: turns.Contest, name: string): void {
    flow.show({
      title: t(i18n, 'leave_ask', { name }),
      actions: [{ label: t(i18n, 'goes_home'), onPress: () => pass(turns.goHome(contest)) }],
      back: () => pass(contest),
    });
  }

  async function drive(contest: turns.Contest): Promise<void> {
    const setup = { card: contest.card, seed: contest.seeds[contest.round]!, vehicle: 'small' as const, gearbox: flow.gearbox() };
    const tried = await flow.drive(setup);
    if (tried === 'dropped') return;
    if (!tried) return pass(contest);
    const current = flow.claim();
    const facts = await flow.facts(setup);
    const score = flow.score(tried, facts);
    const near = facts.goal && nearest(tried.way.points, facts.goal, facts.aim.middle);
    const next = turns.record(contest, { score, points: tried.way.points, near });
    // Kept before it is shown, so that a reload cannot take the try back.
    turns.keepContest(next, sessionStorage);
    if (current()) own(contest, next, facts, tried, score);
  }

  /** What one try counted, shown to the one who drove it. */
  function own(contest: turns.Contest, next: turns.Contest, facts: CardFacts, tried: Attempt, score: Score): void {
    const name = nameOf(contest.players[turns.seat(contest)]!, i18n.lang);
    const onward = () => pass(next);
    flow.show({
      title: name,
      lines: [t(i18n, score.unfinished ? 'turn_out' : 'turn_in')],
      plan: planView(i18n, contest.card, facts, [{ points: tried.way.points }]),
      table: table(i18n, [name], [score]),
      actions: [{ label: t(i18n, 'next'), primary: true, onPress: onward }],
      back: onward,
    });
  }

  async function results(contest: turns.Contest): Promise<void> {
    const setup = { card: contest.card, seed: contest.seeds.at(-1)!, vehicle: 'small' as const };
    const facts = await flow.facts(setup);
    const all = names(contest.players);
    const { best, by, order, nearest: close } = turns.verdict(contest);
    const listed = (seats: number[]) => seats.map((seat) => all[seat]).join(', ');
    const said = by
      ? t(i18n, `by_${by}`, { name: all[best[0]!]! })
      : best.length
        ? t(i18n, 'draw_names', { names: listed(best) })
        : close.length
          ? t(i18n, 'nearest', { name: listed(close) })
          : t(i18n, 'nobody');
    // The last way of each, so those who went home early are still seen.
    const ways = contest.players.flatMap((_, seat) => {
      const last = contest.tries.findLast((row) => row[seat])?.[seat];
      return last ? [{ name: all[seat], points: last.points }] : [];
    });
    const end = (then: () => void) => () => {
      turns.keepContest(null, sessionStorage);
      then();
    };
    flow.show({
      title: cardName(i18n, contest.card),
      banner: said,
      lines: order.length ? [...(best.length ? [] : [t(i18n, 'nobody_in')]), t(i18n, 'order', { names: order.map((seat, i) => `${i + 1}. ${all[seat]}`).join('  ') })] : [],
      aside: best.length ? company.say('park') : undefined,
      say: (key) => i18n.t(key),
      plan: planView(i18n, contest.card, facts, ways),
      table: best.length ? table(i18n, all, turns.totals(contest)) : undefined,
      actions: [
        { label: t(i18n, 'another'), onPress: end(() => which(contest.players)) },
        { label: t(i18n, 'again'), primary: true, onPress: end(() => pass(turns.newContest(contest.players, contest.card, contest.seeds.map(newSeed)))) },
      ],
      back: end(flow.panel),
    });
  }

  return { who, resume: pass };
}
