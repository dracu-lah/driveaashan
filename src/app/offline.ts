/**
 * The installable app: registers the service worker and keeps what the menu can
 * offer, the browser's install and a new version that is waiting. Nothing here
 * shows or reloads by itself.
 */

/** Chromium only; not in the DOM types. */
interface InstallPrompt extends Event {
  prompt(): Promise<unknown>;
}

export interface Offline {
  readonly canInstall: boolean;
  readonly updateReady: boolean;
  install(): void;
  /** Switches to the new version and reloads. */
  update(): void;
  /** Registers the worker, which fetches every file. Not before the game has what it needs. */
  begin(): void;
  /** Looks for a new version on the host. */
  check(): void;
  onChange(listener: () => void): () => void;
}

export function createOffline(): Offline {
  const listeners = new Set<() => void>();
  const changed = (): void => listeners.forEach((listener) => listener());
  let prompt: InstallPrompt | null = null;
  let registration: ServiceWorkerRegistration | undefined;
  let ready = false;
  let asked = false;

  addEventListener('beforeinstallprompt', (event) => {
    // No banner of the browser's own over the game.
    event.preventDefault();
    prompt = event as InstallPrompt;
    changed();
  });
  addEventListener('appinstalled', () => {
    prompt = null;
    changed();
  });

  const workers = 'serviceWorker' in navigator ? navigator.serviceWorker : undefined;

  async function register(): Promise<void> {
    registration = await workers!.register(`${import.meta.env.BASE_URL}sw.js`, { updateViaCache: 'none' });
    const look = (): void => {
      // With no controller this is the first visit, not an update.
      if (registration!.waiting && workers!.controller) {
        ready = true;
        changed();
      }
    };
    const follow = (): void => registration!.installing?.addEventListener('statechange', look);
    registration.addEventListener('updatefound', follow);
    follow();
    look();
  }

  // The development server has no worker to register.
  const installable = workers && import.meta.env.PROD;
  let begun = false;
  function begin(): void {
    if (begun || !installable) return;
    begun = true;
    // Without the worker the game still plays, only not offline.
    void register().catch(() => {});
  }
  if (installable) {
    workers.addEventListener('controllerchange', () => {
      if (asked) location.reload();
    });
    // With a worker already in place the files are on the phone, so a new version is looked for at once.
    if (workers.controller) begin();
  }

  return {
    get canInstall() {
      return prompt !== null;
    },
    get updateReady() {
      return ready;
    },
    install() {
      // Each event allows one prompt.
      void prompt?.prompt();
      prompt = null;
      changed();
    },
    update() {
      asked = true;
      // None waiting means another window has switched already.
      if (registration?.waiting) registration.waiting.postMessage('skip-waiting');
      else location.reload();
    },
    begin,
    check() {
      void registration?.update().catch(() => {});
    },
    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
