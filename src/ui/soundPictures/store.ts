import { createSignal, flush } from 'solid-js';
import type { ChipKey } from '../../audio/sounds.ts';

/** A chip stays this long after its sound ends. */
const HOLD = 3;

export interface Chip {
  key: ChipKey;
  text: string;
}

/** Which chips are up and until when. `SoundPictures` draws `list`. */
export function createChipStore(text: (key: ChipKey) => string) {
  const [list, setList] = createSignal<Chip[]>([]);
  /** One chip for each vehicle, whether it is heard by its horn or its engine. */
  const shown = new Map<string, { chip: Chip; until: number }>();
  let enabled = true;
  let last = 0;

  const draw = (): void => {
    setList([...shown.values()].map(({ chip }) => chip));
    flush();
  };
  const clear = (): void => {
    if (!shown.size) return;
    shown.clear();
    draw();
  };

  return {
    list,
    /** `time` is `World.time`, so a pause keeps the chips. */
    show(chips: ChipKey[], time: number): void {
      if (time < last) clear();
      last = time;
      if (!enabled) return;
      let changed = false;
      for (const key of chips) {
        const [, family, vehicle, side] = key.split('.');
        const of = family === 'horn' || family === 'engine' ? vehicle! : key.startsWith('chip.gravel') ? 'gravel' : key;
        let held = shown.get(of);
        // A new place replaces the old one; in the same place the horn says more than the engine.
        if (!held || (held.chip.key !== key && (family !== 'engine' || held.chip.key.split('.')[3] !== side))) {
          held = { chip: { key, text: text(key) }, until: 0 };
          shown.set(of, held);
          changed = true;
        }
        held.until = time + HOLD;
      }
      for (const [key, { until }] of shown) {
        if (time < until) continue;
        shown.delete(key);
        changed = true;
      }
      if (changed) draw();
    },
    setEnabled(value: boolean): void {
      enabled = value;
      if (!value) clear();
    },
    clear,
  };
}
