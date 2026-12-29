/**
 * The last device used (`data-input`, set by the pad menu), or before any press,
 * a mouse-like pointer, which comes with a keyboard.
 */
export function keyboardInUse(): boolean {
  const device = document.documentElement.dataset.input;
  if (device === 'keys') return true;
  return device !== 'pad' && device !== 'wheel' && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}
