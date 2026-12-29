/** How long an enlarged mirror stays open. Times are game seconds, so a pause keeps it. */
export type MirrorId = 'leftMirror' | 'insideMirror' | 'rightMirror' | 'roadMirror';

export const MIRRORS: readonly MirrorId[] = ['leftMirror', 'insideMirror', 'rightMirror', 'roadMirror'];

const TAP_SECONDS = 2;
/** A press longer than this is a hold, so letting go closes the mirror. */
const HOLD_SECONDS = 0.4;

interface Open {
  since: number;
  until: number;
}

/** `single`: one at a time, so that opening one closes the other. */
export function createMirrors(single: () => boolean = () => false) {
  const open = new Map<MirrorId, Open>();
  const held = new Set<MirrorId>();
  let staysOpen = false;
  let time = 0;

  return {
    set staysOpen(value: boolean) {
      staysOpen = value;
    },
    /** A tap or key press. A second one closes. */
    look(id: MirrorId): void {
      if (open.delete(id)) return;
      if (single()) open.clear();
      open.set(id, { since: time, until: staysOpen ? Infinity : time + TAP_SECONDS });
    },
    /** `pressed` is whether the thumb is on each mirror's button now. */
    step(now: number, pressed: (id: MirrorId) => boolean): void {
      if (now < time) open.clear();
      time = now;
      for (const id of MIRRORS) {
        if (pressed(id)) {
          held.add(id);
          continue;
        }
        if (!held.delete(id)) continue;
        const state = open.get(id);
        if (state && !staysOpen && now - state.since > HOLD_SECONDS) open.delete(id);
      }
      for (const [id, state] of open) if (now >= state.until && !held.has(id)) open.delete(id);
    },
    isOpen: (id: MirrorId): boolean => open.has(id),
    clear(): void {
      open.clear();
      held.clear();
    },
  };
}
