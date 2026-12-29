/**
 * The first script: puts words on the loading picture if the game is slow to
 * come, and offers to try again if it does not.
 */
import en from '../../content/text/en/common.json';
import ml from '../../content/text/ml/common.json';
import { recordPage } from './clarity.ts';
import { stopped, waiting } from './loading.ts';
import { countVisit } from './visitorCount.ts';

function savedLang(): unknown {
  try {
    return JSON.parse(localStorage.getItem('driveaashan.save') ?? 'null')?.lang;
  } catch {
    return null;
  }
}

countVisit();
recordPage();

const lang = savedLang();
/** Before anybody has chosen, both languages. */
const say = (key: string): string => {
  const [english, malayalam] = [en, ml].map((lines) => (lines as Record<string, { text: string }>)[key]!.text);
  return lang === 'en' ? english! : lang === 'ml' ? malayalam! : `${english} · ${malayalam}`;
};

const end = waiting(say);
// The browser's own Escape would close the picture and show an empty page.
document.querySelector('#loading')!.addEventListener('cancel', (event) => event.preventDefault());
document.querySelector('#loading')!.addEventListener('keydown', (event) => event.stopPropagation());
void import('./main.ts').then(end, () => {
  end();
  stopped(say, [[say('ui.try_again'), () => location.reload()]]);
});
