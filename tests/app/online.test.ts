import { afterEach, describe, expect, it, vi } from 'vitest';
import { createConnection } from '../../src/app/online.ts';

const answer = (type: string, ok = true) => async () => ({ ok, redirected: false, headers: new Headers({ 'content-type': type }) });

function setup(onLine: boolean, fetch: () => Promise<unknown>) {
  vi.stubGlobal('navigator', { onLine });
  vi.stubGlobal('addEventListener', () => {});
  vi.stubGlobal('fetch', vi.fn(fetch));
  return createConnection('manifest.webmanifest');
}

describe('connection', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is off until the host answers, and tells the change', async () => {
    const connection = setup(true, answer('application/manifest+json'));
    const seen: boolean[] = [];
    connection.onChange((online) => seen.push(online));
    expect(connection.online).toBe(false);
    expect(await connection.check()).toBe(true);
    expect(seen).toEqual([true]);
  });

  it('does not believe a phone that says it is online', async () => {
    const failed = setup(true, () => Promise.reject(new TypeError('no network')));
    expect(await failed.check()).toBe(false);
    expect(await setup(true, answer('text/html; charset=utf-8')).check()).toBe(false);
    expect(await setup(true, answer('application/json', false)).check()).toBe(false);
  });

  it('leaves the host alone until somebody listens', () => {
    const connection = setup(true, answer('application/json'));
    expect(fetch).not.toHaveBeenCalled();
    connection.onChange(() => {});
    expect(fetch).toHaveBeenCalledOnce();
  });

  it('asks nothing when the phone says it is offline', async () => {
    const connection = setup(false, answer('application/json'));
    expect(await connection.check()).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });
});
