import { flush } from 'solid-js';
import { render } from '@solidjs/web';
import { openModal } from '../parts/modal.ts';
import { RouteMap, type RouteMapProps } from './RouteMap.tsx';

export type { MapStop } from './RouteMap.tsx';

/** Shows the route map in `parent`. Call the result to take it away again. */
export function showRouteMap(parent: HTMLElement, props: RouteMapProps): () => void {
  const root = document.createElement('div');
  parent.append(root);
  const dispose = render(() => <RouteMap {...props} />, root);
  flush();
  const map = root.querySelector('dialog')!;
  openModal(map);
  (map.querySelector<HTMLElement>('.stop.next') ?? map.querySelector<HTMLElement>('.stop'))!.focus();
  return () => {
    for (const dialog of root.querySelectorAll('dialog')) dialog.close();
    dispose();
    root.remove();
  };
}
