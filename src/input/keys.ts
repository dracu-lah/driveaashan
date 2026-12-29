/**
 * Which key does what, by physical position (`KeyboardEvent.code`). The input,
 * the letters on the HUD buttons and the list on the pause screen all read this.
 * Ctrl, Alt and Meta are never used: Ctrl+W closes the tab.
 */
export const KEYS = {
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  go: ['KeyW', 'ArrowUp'],
  brake: ['KeyS', 'ArrowDown'],
  /** The rear brake on a two-wheeler with a pad for each brake. */
  handbrake: ['Space'],
  horn: ['KeyH'],
  view: ['KeyV'],
  /** Dipped or high beam, at night. */
  beam: ['KeyI'],
  pause: ['Escape', 'KeyP'],
  leftMirror: ['KeyQ'],
  rightMirror: ['KeyE'],
  insideMirror: ['KeyT'],
  roadMirror: ['KeyY'],
  signalLeft: ['KeyZ'],
  signalRight: ['KeyX'],
  /** Toggles reverse: with D in an automatic, with neutral by hand. */
  reverse: ['KeyR'],
  /** `gears[0]` is first gear, or D in an automatic. */
  gears: ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'],
  neutral: ['Digit0', 'KeyN'],
  gearUp: ['KeyF'],
  gearDown: ['KeyG'],
  /** C first: Shift pressed five times opens a Windows prompt, and a clutch is pumped. */
  clutch: ['KeyC', 'ShiftLeft'],
  holdClutch: ['KeyB'],
  /** Bus and lorry. Not B, which holds their clutch. */
  holdSpeed: ['KeyL'],
  door: ['KeyO'],
  /** The main button of a card, a result or the HUD. */
  confirm: ['Enter', 'NumpadEnter'],
} as const satisfies Record<string, readonly string[]>;

export type KeyAction = keyof typeof KEYS;

const NAMES: Record<string, string> = {
  Space: 'Space', Escape: 'Esc', Enter: 'Enter', NumpadEnter: 'Enter', ShiftLeft: 'Shift',
  ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓',
};

const keyName = (code: string): string => NAMES[code] ?? code.replace(/^(Key|Digit)/, '');

export const isKey = (action: KeyAction, code: string): boolean => (KEYS[action] as readonly string[]).includes(code);

/** The one key shown where there is room for one. */
export const mainKey = (action: KeyAction): string => keyName(KEYS[action][0]);

/** Every key of an action, for the list. */
export const allKeys = (action: KeyAction): string[] => [...new Set(KEYS[action].map(keyName))];
