/** Plain TypeScript drives the panel, as game code will. */
import { mountPanel } from './solid.panel.tsx';

const log: string[] = [];
const root = document.querySelector<HTMLElement>('#root')!;
const start = () => mountPanel(root, { onPick: (name) => log.push(name), onCleanup: (what) => log.push(what) });

let panel = start();
(window as unknown as { panel: unknown }).panel = {
  log,
  add: (name: string) => panel.add(name),
  speed: (kmh: number) => panel.speed(kmh),
  unmount: () => panel.dispose(),
  mount: () => (panel = start()),
};
