/** Sound pictures: a labelled chip for each sound that carries information. On by default. */
import { createComponent, render } from '@solidjs/web';
import { chipFallback, type ChipKey } from '../../audio/sounds.ts';
import { SoundPictures } from './SoundPictures.tsx';
import { createChipStore } from './store.ts';

export function createSoundPictures(parent: HTMLElement, text: (key: ChipKey) => string = chipFallback) {
  const store = createChipStore(text);
  let list!: HTMLUListElement;
  // Disposing empties the element rendered into, so that is a box of its own and not `parent`.
  const box = document.createElement('div');
  const dispose = render(
    () =>
      createComponent(SoundPictures, {
        get chips() {
          return store.list();
        },
        ref: (element) => (list = element),
      }),
    box,
  );
  parent.append(list);

  return {
    show: store.show,
    setEnabled: store.setEnabled,
    clear: store.clear,
    destroy(): void {
      dispose();
      list.remove();
    },
  };
}
