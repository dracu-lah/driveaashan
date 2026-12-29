/** Shows the question or the choice on a page, in a build that records. */
import { answer, mayAsk, mayRecord, RECORDING, sayYesOrNo } from '../src/app/clarity.ts';

export function wireConsent(): void {
  if (!RECORDING) return;
  const boxes = [...document.querySelectorAll<HTMLElement>('[data-consent]')];
  const show = () => {
    for (const box of boxes) {
      const asking = box.dataset.consent === 'ask';
      // The privacy page has the choice itself, so the question is not put beside it.
      box.hidden = asking ? !mayAsk() || boxes.length > 1 : !mayRecord();
      if (asking) continue;
      for (const button of box.querySelectorAll('button')) button.ariaPressed = String(answer() === button.dataset.answer);
    }
  };
  for (const box of boxes) {
    for (const button of box.querySelectorAll('button')) {
      button.addEventListener('click', () => {
        sayYesOrNo(button.dataset.answer === 'yes');
        show();
      });
    }
  }
  show();
}
