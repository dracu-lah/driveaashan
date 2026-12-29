/** A guide fact cannot be published without its words and a dated government source. */
import { expect, it } from 'vitest';
import { GUIDE_IDS, GUIDES, type Guide } from '../../site/guides/guides.ts';
import { SOURCES } from '../../site/guides/sources.ts';
import { overdue } from '../../site/guides/stale.ts';
import { siteLines } from '../../tools/site/text.ts';

const GOVERNMENT = /^https:\/\/([a-z]+\.)*(gov\.in|nic\.in)\//;

it('gives every fact a government source and a date it was checked', () => {
  const words = siteLines();
  for (const id of GUIDE_IDS) {
    const guide: Guide = GUIDES[id];
    for (const { facts, table, title } of guide.sections) {
      expect(words.en[title], title).toBeDefined();
      for (const fact of facts) {
        for (const key of table ? [fact.key, `${fact.key}.v`] : [fact.key]) expect(words.ml[key], key).toBeDefined();
        expect(fact.from.length, fact.key).toBeGreaterThan(0);
        for (const source of fact.from) {
          expect(SOURCES[source].url, source).toMatch(GOVERNMENT);
          expect(SOURCES[source].checked, source).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        }
      }
    }
  }
});

it('has opened every source recently enough', () => {
  expect(overdue(new Date('2027-01-15'))).toEqual([]);
  expect(overdue(new Date('2027-04-15'))).toContain('mvdTest');
  // From here on the clock decides: open the source again, then move its date.
  expect(overdue(new Date())).toEqual([]);
});
