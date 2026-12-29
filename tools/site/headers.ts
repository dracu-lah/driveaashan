/**
 * The `_headers` file of Cloudflare's static assets, written beside the pages by
 * `build.ts`. Without a rule an asset is served as "max-age=0, must-revalidate".
 */

/** The same address as `BEACON` in src/app/visitorCount.ts, which only a bundle can load. */
export const BEACON_URL = 'https://static.cloudflareinsights.com/beacon.min.js';

/** Where Clarity loads from and reports to (learn.microsoft.com/en-us/clarity/setup-and-installation/clarity-csp). */
const CLARITY_HOSTS = ['https://*.clarity.ms', 'https://c.bing.com'];

/**
 * The pages carry their styles inside, and screens set style attributes; scripts are files only.
 * A build that counts or records also lets in that service, and lets it report
 * (developers.cloudflare.com/web-analytics/faq).
 */
function policy(counting: boolean, recording: boolean): string {
  const clarity = recording ? CLARITY_HOSTS : [];
  const reports = [...(counting ? ['https://cloudflareinsights.com'] : []), ...clarity];
  return [
    "default-src 'self'",
    ["script-src 'self'", ...(counting ? [BEACON_URL] : []), ...clarity.slice(0, 1)].join(' '),
    ...(reports.length ? [["connect-src 'self'", ...reports].join(' ')] : []),
    "style-src 'self' 'unsafe-inline'",
    ["img-src 'self' data:", ...clarity].join(' '),
    "font-src 'self' data:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; ');
}

export const POLICY = policy(false, false);

const EVERYWHERE: Record<string, string> = {
  'Content-Security-Policy': POLICY,
  'Strict-Transport-Security': 'max-age=31536000',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), geolocation=(), microphone=(), payment=(), usb=()',
};

/** Vite puts a hash of the content in every name under these. */
const HASHED = ['/assets/*', '/play/assets/*'];
/** Addresses that must always be asked about again, so a new version is seen. */
const FRESH = ['/', '/index.html', '/play/', '/play/index.html', '/play/sw.js'];

const rule = (path: string, headers: Record<string, string>): string =>
  `${path}\n${Object.entries(headers).map(([name, value]) => `  ${name}: ${value}`).join('\n')}\n`;

export function headersFile(beta: boolean, counting = false, recording = false): string {
  const everywhere = { ...EVERYWHERE, 'Content-Security-Policy': policy(counting, recording) };
  return [
    rule('/*', beta ? { ...everywhere, 'X-Robots-Tag': 'noindex' } : everywhere),
    ...HASHED.map((path) => rule(path, { 'Cache-Control': 'public, max-age=31536000, immutable' })),
    ...FRESH.map((path) => rule(path, { 'Cache-Control': 'no-cache' })),
  ].join('\n');
}
