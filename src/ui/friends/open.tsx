import { createSignal, flush } from 'solid-js';
import { render } from '@solidjs/web';
import { hushClarity } from '../../app/clarity.ts';
import { openModal } from '../parts/modal.ts';
import { Sheet, type SheetView } from './Sheet.tsx';

export interface OpenSheet {
  /** Another view in the same dialog; the focus goes to its first step. */
  show(view: SheetView): void;
  /** The same view with something changed, the focus left alone. */
  change(view: SheetView): void;
  close(): void;
}

/** One dialog over `parent`, which must be inside `.vd-ui`. */
export function openSheet(parent: HTMLElement, first: SheetView, backLabel: () => string): OpenSheet {
  // These screens hold friends links, a QR code and drawings of drives: none of it is recorded.
  hushClarity();
  const root = document.createElement('div');
  parent.append(root);
  const [view, setView] = createSignal<SheetView>(first);
  const dispose = render(() => <Sheet view={view()} backLabel={backLabel()} />, root);
  flush();
  const dialog = root.querySelector('dialog')!;
  openModal(dialog);
  return {
    show(next) {
      setView(next);
      flush();
      dialog.querySelector('.screen-body')!.scrollTop = 0;
      (dialog.querySelector<HTMLElement>('.btn.primary:not([disabled])') ?? dialog.querySelector<HTMLElement>('button'))?.focus({ preventScroll: true });
    },
    change(next) {
      setView(next);
      flush();
    },
    close() {
      dialog.close();
      dispose();
      root.remove();
    },
  };
}
