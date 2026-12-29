/**
 * Asks every source the guides quote whether it is still there, and lists the
 * ones past their time to be read again. Needs the network, so it is run by
 * hand each month (`npm run check:links`), not with the tests.
 */
import { SOURCES } from '../../site/guides/sources.ts';
import { overdue } from '../../site/guides/stale.ts';

async function answer(url: string): Promise<string> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    return String(response.status);
  } catch (error) {
    return error instanceof Error ? ((error.cause as { code?: string } | undefined)?.code ?? error.name) : 'error';
  }
}

const urls = [...new Set(Object.values(SOURCES).map((source) => source.url))];
const results = await Promise.all(urls.map(async (url) => ({ url, status: await answer(url) })));
for (const { url, status } of results) console.log(`${status === '200' ? 'ok  ' : `FAIL ${status}`} ${url}`);
const late = overdue(new Date());
if (late.length) console.log(`Past due for reading again: ${late.join(', ')}`);
if (late.length || results.some((r) => r.status !== '200')) process.exitCode = 1;
