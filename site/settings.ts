/** What is still to be chosen. One place each. */
export const SITE = {
  /**
   * Where the site is served, with the trailing slash: canonical links, share tags and the sitemap.
   * `wrangler.jsonc` names the same host, and `tests/app/hosting.test.ts` fails if the two differ.
   */
  url: process.env.SITE_URL ?? 'https://driveaashan.nevil.dev/',
  /** A project e-mail address. Empty until one exists; the corrections page says so. */
  contact: '',
};
