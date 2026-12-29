/** Which quoted sources are past their time to be opened again. */
import { SOURCES, type SourceId } from './sources.ts';

/** Months between checks: the driving test and the fees change more often. */
const EVERY: Partial<Record<SourceId, number>> = { mvdTest: 2 };
const USUAL = 3;
/** Days past due after which the page must be checked again or removed. */
const GRACE = 30;

export function overdue(today: Date): SourceId[] {
  return (Object.keys(SOURCES) as SourceId[]).filter((id) => {
    const due = new Date(SOURCES[id].checked);
    due.setMonth(due.getMonth() + (EVERY[id] ?? USUAL));
    due.setDate(due.getDate() + GRACE);
    return today > due;
  });
}
