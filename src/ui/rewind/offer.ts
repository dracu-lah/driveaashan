/** Which ways on a mistake card shows: after repeated misses one offer, and the others behind "More". */
export type Offer = 'bigger' | 'watch' | 'help' | 'later';

interface OfferFacts {
  /** Which rewind of this scene, from 1. */
  count: number;
  contact?: boolean;
  watch?: boolean;
  help?: boolean;
  /** The controls are already the bigger ones. */
  larger?: boolean;
}

/** What is offered at the 2nd, 3rd, 4th miss and after, the most useful first. */
const WANTED: Offer[][] = [['watch', 'bigger'], ['watch', 'bigger'], ['help', 'watch', 'bigger'], ['later']];

export function offers(facts: OfferFacts): { offer?: Offer; rest: Offer[] } {
  const { count } = facts;
  const there: Record<Offer, boolean> = {
    bigger: count >= 2 && Boolean(facts.contact) && !facts.larger,
    watch: count >= 2 && Boolean(facts.watch),
    help: count >= 4 && Boolean(facts.help),
    later: count >= 4,
  };
  const offer = count < 2 ? undefined : WANTED[Math.min(count, 5) - 2]!.find((o) => there[o]);
  return { offer, rest: (Object.keys(there) as Offer[]).filter((o) => there[o] && o !== offer) };
}
