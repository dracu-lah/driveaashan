/**
 * Whether there is a connection, so the parts that need one can hide.
 * `navigator.onLine` is only believed when it says no: a phone on a network
 * without internet still says yes, so the game's own host is asked.
 */
export interface Connection {
  /** False until the first answer. */
  readonly online: boolean;
  /** Asks again now. */
  check(): Promise<boolean>;
  /** Called on every change. Returns the way to stop listening. */
  onChange(listener: (online: boolean) => void): () => void;
}

const WAIT = 5000;

export function createConnection(url = `${import.meta.env.BASE_URL}manifest.webmanifest`): Connection {
  const listeners = new Set<(online: boolean) => void>();
  let online = false;
  let asked = 0;

  async function answers(): Promise<boolean> {
    if (!navigator.onLine) return false;
    try {
      // The service worker leaves HEAD alone, so this always goes to the network.
      const response = await fetch(url, { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(WAIT) });
      // A sign-in page of a public network answers with HTML.
      return response.ok && !response.redirected && !response.headers.get('content-type')?.includes('text/html');
    } catch {
      return false;
    }
  }

  async function check(): Promise<boolean> {
    const turn = ++asked;
    const answer = await answers();
    // A later question has the newer answer.
    if (turn === asked && answer !== online) {
      online = answer;
      for (const listener of listeners) listener(online);
    }
    return online;
  }

  // Nobody listening, nobody to tell: the host is not asked.
  const again = (): void => void (listeners.size && check());
  addEventListener('online', again);
  addEventListener('offline', again);
  addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') again();
  });

  return {
    get online() {
      return online;
    },
    check,
    onChange(listener) {
      listeners.add(listener);
      again();
      return () => listeners.delete(listener);
    },
  };
}
