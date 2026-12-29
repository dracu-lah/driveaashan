/**
 * Test page only, never built into the game: the visual style.
 * `?screen=hud&lang=en|ml`; without `screen`, all of them.
 * The menus moved into the game: see them on `ui.html?screen=title|pause|results|rewind|settings`,
 * the route map and vehicle list in the game itself (`map.spec.ts`).
 */
import { render } from '@solidjs/web';
import type { Lang } from '../../../src/app/i18n.ts';
import '../../../src/ui/tokens.css';
import '../../../src/ui/parts/button.css';
import '../../../src/ui/parts/icon.css';
import '../../../src/ui/parts/mark.css';
import '../../../src/ui/parts/eave.css';
// Before the sample's own styles, which place these parts.
import '../../../src/ui/parts/band.css';
import '../../../src/ui/parts/board.css';
import '../../../src/ui/parts/lampStar.css';
import '../../../src/ui/parts/paper.css';
import '../../../src/ui/parts/plants.css';
import '../../../src/ui/parts/radioGroup.css';
import '../../../src/ui/parts/setRow.css';
import '../../../src/ui/parts/toggle.css';
import '../style/base.css';
import '../style/hud.css';
import { loadFonts } from '../../../src/ui/font.ts';
import { Gallery } from '../style/Gallery.tsx';
import { Hud } from '../style/screens/Hud.tsx';
import { createText } from '../style/text.ts';

const SCREENS = { hud: Hud };

const query = new URLSearchParams(location.search);
const lang: Lang = query.get('lang') === 'ml' ? 'ml' : 'en';
const Chosen = SCREENS[query.get('screen') as keyof typeof SCREENS];
const root = document.querySelector<HTMLElement>('#ui')!;
root.className = 'vd-ui st';
document.documentElement.lang = lang;
root.lang = lang;

if (Chosen) {
  const text = createText(lang);
  render(() => <Chosen text={text} />, root);
} else {
  render(() => <Gallery screens={Object.keys(SCREENS)} />, root);
}

const frame = document.querySelector<HTMLIFrameElement>('iframe.world');
const drawn = new Promise<void>((resolve) => {
  if (!frame) return resolve();
  const look = () => (frame.contentDocument?.body?.dataset.ready ? resolve() : setTimeout(look, 50));
  look();
});
void Promise.all([loadFonts(), drawn]).then(() => (document.body.dataset.ready = 'true'));
