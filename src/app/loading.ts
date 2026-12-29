/**
 * The wait for files, on the element of `index.html` that is also the first
 * paint: words when it takes long, and a way on when a file does not come.
 */

const WORDS_AFTER = 1000;
const SLOW_AFTER = 10_000;

export type Say = (key: string) => string;

type Choice = [label: string, run: () => void];

function parts() {
  const box = document.querySelector<HTMLDialogElement>('#loading')!;
  return { box, words: box.querySelector('p')!, actions: box.querySelector('.actions')! };
}

function offer(choices: Choice[]): void {
  const buttons = choices.map(([label, run]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', run);
    return button;
  });
  parts().actions.replaceChildren(...buttons);
  buttons[0]?.focus();
}

/** Says more the longer it lasts. Call the result when the wait is over. */
export function waiting(say: Say): () => void {
  const show = (key: string): void => {
    parts().box.classList.remove('quiet');
    parts().words.textContent = say(key);
  };
  const timers = [
    setTimeout(show, WORDS_AFTER, 'load.getting_ready'),
    setTimeout(() => {
      show('load.slow');
      offer([[say('ui.reload'), () => location.reload()]]);
    }, SLOW_AFTER),
  ];
  return () => timers.forEach(clearTimeout);
}

/** The wait ended in a failure: says so and offers the ways on. */
export function stopped(say: Say, choices: Choice[]): void {
  const { box, words } = parts();
  box.classList.remove('quiet');
  // On top of a HUD that is already built: nothing under a failure can be pressed.
  if (!box.matches(':modal')) {
    box.close();
    box.showModal();
  }
  words.textContent = say('load.stopped');
  offer(choices);
}

export function loaded(): void {
  const { box, words, actions } = parts();
  words.textContent = '';
  actions.replaceChildren();
  box.close();
}

let busy = false;

/**
 * Runs `task` after a tap. Nothing else can be tapped meanwhile, and a second
 * call is turned down. False when it was, or when the player gave up and went `back`.
 */
export async function loading(task: () => Promise<unknown>, say: Say, back: () => void): Promise<boolean> {
  if (busy) return false;
  busy = true;
  const { box } = parts();
  // Nothing to see unless it takes long.
  box.classList.add('quiet');
  box.showModal();
  try {
    for (let failures = 0; ; failures++) {
      const end = waiting(say);
      try {
        await task();
        end();
        loaded();
        return true;
      } catch {
        end();
      }
      const again = await new Promise<boolean>((choose) => {
        // A browser may keep a failed file as failed; then only a reload fetches it.
        const retry: Choice = failures ? [say('ui.reload'), () => location.reload()] : [say('ui.try_again'), () => choose(true)];
        stopped(say, [retry, [say('ui.back'), () => choose(false)]]);
      });
      if (!again) {
        loaded();
        busy = false;
        back();
        return false;
      }
      offer([]);
      parts().words.textContent = '';
    }
  } finally {
    busy = false;
  }
}
