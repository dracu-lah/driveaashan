/**
 * The optional visitor count: Cloudflare Web Analytics, which uses no cookies.
 * Only a build that was given a token has it (tools/site/visitors.ts).
 */
declare const VISITOR_COUNT_TOKEN: string;

/** The two addresses the security policy opens (tools/site/headers.ts). */
export const BEACON = 'https://static.cloudflareinsights.com/beacon.min.js';

export const COUNTING = VISITOR_COUNT_TOKEN !== '';

export function asksNotToBeTracked(win: Window): boolean {
  const nav = win.navigator as Navigator & { globalPrivacyControl?: boolean };
  const dnt = nav.doNotTrack ?? (win as Window & { doNotTrack?: string }).doNotTrack;
  return Boolean(nav.globalPrivacyControl) || dnt === '1' || dnt === 'yes';
}

export const isFriendsLink = (hash: string): boolean => /^#f\d/.test(hash);

export function loadBeacon(token: string, win: Window = window): void {
  if (asksNotToBeTracked(win) || win.navigator.onLine === false) return;
  // A friends link holds where a car went, and the beacon reports the page's address.
  if (isFriendsLink(win.location.hash)) return;
  const add = () => {
    const script = win.document.createElement('script');
    script.type = 'module';
    script.defer = true;
    script.src = BEACON;
    // `spa: false`: one count for each page load, none for changes of address inside the game.
    script.dataset.cfBeacon = JSON.stringify({ token, spa: false });
    win.document.body.append(script);
  };
  // After everything else, so it never delays the first drive.
  if (win.document.readyState === 'complete') add();
  else win.addEventListener('load', add, { once: true });
}

export function countVisit(): void {
  if (VISITOR_COUNT_TOKEN) loadBeacon(VISITOR_COUNT_TOKEN);
}
