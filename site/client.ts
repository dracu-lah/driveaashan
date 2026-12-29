/**
 * The only script the pages run: it starts the recording when that costs the reader nothing they did not
 * ask for, and the visitor count and the recording if the build has them.
 */
import { recordPage } from '../src/app/clarity.ts';
import { countVisit } from '../src/app/visitorCount.ts';
import '../src/ui/tokens.css';
import '../src/ui/parts/button.css';
import '../src/ui/parts/eave.css';
import '../src/ui/parts/mark.css';
import '../src/ui/parts/consent.css';
import './base.css';
import { wireConsent } from './consent.ts';

import.meta.glob(['./ui/*.css', './guides/*.css'], { eager: true });

interface Connection {
  saveData?: boolean;
  effectiveType?: string;
}

const still = matchMedia('(prefers-reduced-motion: reduce)');
const connection = (navigator as Navigator & { connection?: Connection }).connection;
const costly = Boolean(connection?.saveData) || /2g|3g/.test(connection?.effectiveType ?? '');

function clip(frame: HTMLElement): void {
  const { clip: src, play = '', pause = '' } = frame.dataset;
  const video = document.createElement('video');
  const button = document.createElement('button');
  let held = false;
  video.muted = video.loop = video.playsInline = true;
  video.preload = 'none';
  video.setAttribute('aria-hidden', 'true');
  button.type = 'button';

  const show = () => {
    button.ariaLabel = video.paused ? play : pause;
    button.toggleAttribute('data-paused', video.paused);
  };
  const stop = () => video.pause();
  const start = () => void video.play().catch(show);
  video.addEventListener('play', show);
  video.addEventListener('pause', show);
  button.addEventListener('click', () => {
    held = !video.paused;
    if (held) stop();
    else start();
  });

  const watch = new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting) return stop();
      if (still.matches) return;
      if (!video.isConnected) {
        for (const type of ['webm', 'mp4']) {
          video.append(Object.assign(document.createElement('source'), { src: `${src}.${type}`, type: `video/${type}` }));
        }
        // The still stays underneath until there is a picture to replace it.
        video.poster = frame.querySelector('img')!.currentSrc;
        frame.append(video, button);
        show();
      }
      if (!held) start();
    },
    { threshold: 0.5 },
  );
  watch.observe(frame);
  still.addEventListener('change', () => still.matches && stop());
}

countVisit();
recordPage();
wireConsent();

if (!costly) document.querySelectorAll<HTMLElement>('[data-clip]').forEach(clip);
