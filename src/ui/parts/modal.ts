/** Call once the dialog is filled and on the page, so focus lands on the next step. */
export function openModal(dialog: HTMLDialogElement): void {
  dialog.showModal();
  (dialog.querySelector<HTMLElement>('.btn.primary') ?? dialog.querySelector<HTMLElement>('button, input'))?.focus();
}

const ARROWS: Record<string, number> = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 };

const ITEMS = 'button:not([disabled]), input:not([disabled]):not([type="radio"]), input:checked, summary, a[href]';

function moveFocus(within: HTMLElement, step: number): void {
  const items = [...within.querySelectorAll<HTMLElement>(ITEMS)].filter((item) => item.getClientRects().length > 0);
  const at = items.indexOf(document.activeElement as HTMLElement);
  items[at < 0 ? 0 : (at + step + items.length) % items.length]?.focus();
}

/** A radio group uses all four arrows and a slider two; the menus keep up and down to move on. */
const usesArrow = (target: EventTarget | null, key: string): boolean =>
  target instanceof HTMLInputElement && (target.type === 'radio' || target.type === 'range') && (key === 'ArrowLeft' || key === 'ArrowRight');

/** Keys inside a menu dialog. Without `onBack`, Escape does nothing. `backs` adds keys that also go back. */
export function bindMenuKeys(element: HTMLDialogElement, onBack: () => void, backs: readonly string[] = []): void {
  // The driving keys listen on the window and would swallow Space and the arrows.
  element.addEventListener('keydown', (event) => {
    event.stopPropagation();
    const step = ARROWS[event.key];
    if (step && !usesArrow(event.target, event.key)) {
      event.preventDefault();
      moveFocus(element, step);
    }
    // Enter does not tick a box or a choice by itself.
    if (event.key === 'Enter' && event.target instanceof HTMLInputElement && !event.repeat) event.target.click();
    if (event.key !== 'Escape' && (event.repeat || !backs.includes(event.code))) return;
    event.preventDefault();
    onBack();
  });
  element.addEventListener('cancel', (event) => {
    event.preventDefault();
    onBack();
  });
}
