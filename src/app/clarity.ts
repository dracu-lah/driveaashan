/**
 * The optional Microsoft Clarity recording. Only a build that was given a project ID has it
 * (tools/site/visitors.ts), and nothing is loaded before the visitor says yes.
 */
import { asksNotToBeTracked, isFriendsLink } from './visitorCount.ts';

declare const CLARITY_ID: string;

export const RECORDING = CLARITY_ID !== '';
export const ANSWER_KEY = 'driveaashan.clarity';
export const CLARITY_TAG = 'https://www.clarity.ms/tag/';

export type Answer = 'yes' | 'no' | null;
type Clarity = { (...args: unknown[]): void; q?: unknown[] };
export type Win = Window & { clarity?: Clarity };

/** Set once this page must not be recorded again. */
let hushed = false;

export function answer(win: Win = window): Answer {
  try {
    const kept = win.localStorage.getItem(ANSWER_KEY);
    return kept === 'yes' || kept === 'no' ? kept : null;
  } catch {
    return null;
  }
}

/** A browser that asks not to be tracked is never asked, and never recorded. */
export const mayRecord = (win: Win = window): boolean => !asksNotToBeTracked(win);
export const mayAsk = (win: Win = window): boolean => mayRecord(win) && win.navigator.onLine !== false && answer(win) === null;

/** Ends the recording for the rest of this page load: a friends link or a friend's drive is on the screen. */
export function hushClarity(win: Win = window): void {
  hushed = true;
  win.clarity?.('stop');
}

export function loadClarity(id: string, win: Win = window): void {
  if (hushed || win.clarity || answer(win) !== 'yes' || !mayRecord(win) || win.navigator.onLine === false) return;
  // Clarity records the address, and a friends link holds where a car went.
  if (isFriendsLink(win.location.hash)) return;
  const clarity: Clarity = (...args) => void (clarity.q ??= []).push(args);
  win.clarity = clarity;
  // All text is blanked; typed text always is.
  win.document.documentElement.setAttribute('data-clarity-mask', 'true');
  clarity('consentv2', { ad_Storage: 'denied', analytics_Storage: 'granted' });
  // A link pasted into an open page. Listening first, this runs before Clarity reads the new address.
  win.addEventListener('hashchange', () => isFriendsLink(win.location.hash) && hushClarity(win));
  const add = () => {
    const script = win.document.createElement('script');
    script.async = true;
    script.src = CLARITY_TAG + id;
    win.document.body.append(script);
  };
  if (win.document.readyState === 'complete') add();
  else win.addEventListener('load', add, { once: true });
}

/** Clarity may set its cookies on a parent domain, so each one is tried. */
function forgetCookies(win: Win): void {
  const parts = win.location.hostname.split('.');
  const domains = ['', ...parts.map((_, at) => `; domain=.${parts.slice(at).join('.')}`)];
  for (const name of ['_clck', '_clsk']) {
    for (const domain of domains) win.document.cookie = `${name}=; Max-Age=0; path=/${domain}`;
  }
}

export function choose(id: string, yes: boolean, win: Win = window): void {
  try {
    win.localStorage.setItem(ANSWER_KEY, yes ? 'yes' : 'no');
  } catch {
    // Nothing can be kept here, so the question comes again.
  }
  if (yes) return loadClarity(id, win);
  win.clarity?.('consent', false);
  if (win.clarity) hushClarity(win);
  forgetCookies(win);
}

/** For the start of a page: records it if the visitor has said yes before. */
export function recordPage(): void {
  if (CLARITY_ID) loadClarity(CLARITY_ID);
}

export function sayYesOrNo(yes: boolean): void {
  if (CLARITY_ID) choose(CLARITY_ID, yes);
}
