/** Makes the built game installable: the web app manifest, its tags and the service worker. */
import { resolve } from 'node:path';
import type { Plugin } from 'vite';
import { writeWorker } from './worker.ts';

const COLOUR = '#20242a';

const icon = (size: number, purpose: 'any' | 'maskable') => ({
  src: `./icons/${purpose === 'any' ? 'icon' : 'maskable'}-${size}.png`,
  sizes: `${size}x${size}`,
  type: 'image/png',
  purpose,
});

/** Addresses are relative to the manifest, so the app stays inside its own folder (play/). */
const MANIFEST = {
  id: './',
  name: 'DriveAashan',
  short_name: 'DriveAashan',
  lang: 'en',
  dir: 'ltr',
  start_url: './',
  scope: './',
  display: 'fullscreen',
  orientation: 'landscape',
  background_color: COLOUR,
  theme_color: COLOUR,
  categories: ['games', 'education'],
  icons: [icon(192, 'any'), icon(512, 'any'), icon(192, 'maskable'), icon(512, 'maskable')],
};

export function pwa(): Plugin {
  let out: string;
  return {
    name: 'pwa',
    apply: 'build',
    configResolved(config) {
      out = resolve(config.root, config.build.outDir);
    },
    transformIndexHtml: () => [
      { tag: 'link', attrs: { rel: 'manifest', href: './manifest.webmanifest' }, injectTo: 'head' },
      { tag: 'meta', attrs: { name: 'theme-color', content: COLOUR }, injectTo: 'head' },
      { tag: 'link', attrs: { rel: 'icon', href: './icons/icon-192.png' }, injectTo: 'head' },
      { tag: 'link', attrs: { rel: 'apple-touch-icon', href: './icons/maskable-192.png' }, injectTo: 'head' },
    ],
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'manifest.webmanifest', source: JSON.stringify(MANIFEST) });
    },
    // Last, when the public files are in place too.
    closeBundle: () => writeWorker(out),
  };
}
