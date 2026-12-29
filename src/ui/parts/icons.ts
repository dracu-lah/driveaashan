const svg = (body: string): string =>
  `<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

export const ICONS = {
  arrowLeft: svg('<path d="M14 6 4 16l10 10v-6h14v-8H14z" />'),
  arrowRight: svg('<path d="m18 6 10 10-10 10v-6H4v-8h14z" />'),
  sideMirrorLeft: svg('<path d="M4 12c0-4 3-6 8-6h10l2 18H9c-4 0-5-3-5-7zM24 20h5" />'),
  sideMirrorRight: svg('<path d="M28 12c0-4-3-6-8-6H10L8 24h15c4 0 5-3 5-7zM8 20H3" />'),
  insideMirror: svg('<path d="M16 3v7" /><rect x="3" y="10" width="26" height="13" rx="6" />'),
  roadMirror: svg('<circle cx="16" cy="12" r="9" /><path d="M16 21v8" />'),
  lookLeft: svg('<circle cx="19" cy="17" r="9" /><path d="M10 17H3l5-5M3 17l5 5" />'),
  lookRight: svg('<circle cx="13" cy="17" r="9" /><path d="M22 17h7l-5-5M29 17l-5 5" />'),
  horn: svg('<path d="M4 13h6l12-7v20l-12-7H4zM27 12v8" />'),
  view: svg('<path d="M2 16s5-9 14-9 14 9 14 9-5 9-14 9S2 16 2 16z" /><circle cx="16" cy="16" r="4" />'),
  viewLocked: svg('<path d="M2 16s5-9 14-9 14 9 14 9-5 9-14 9S2 16 2 16zM5 27 27 5" />'),
  handbrake: svg('<circle cx="16" cy="16" r="9" /><path d="M14 21V11h3a3 3 0 0 1 0 6h-3M4 7a15 15 0 0 0 0 18M28 7a15 15 0 0 1 0 18" />'),
  beam: svg('<path d="M14 8C6 8 4 13 4 16s2 8 10 8zM19 10h9M19 16h9M19 22h9" />'),
  pause: svg('<path d="M11 6v20M21 6v20" />'),
  brake: svg('<rect x="3" y="9" width="26" height="14" rx="4" /><path d="M10 13v6M16 13v6M22 13v6" />'),
  accelerator: svg('<rect x="10" y="3" width="12" height="26" rx="5" /><path d="M13 10h6M13 16h6M13 22h6" />'),
  star: svg('<path d="m16 3 4 9 9 1-7 6 2 10-8-5-8 5 2-10-7-6 9-1z" />'),
  lock: svg('<rect x="6" y="14" width="20" height="14" rx="4" fill="currentColor" /><path d="M10 14v-4a6 6 0 0 1 12 0v4" />'),
  tick: svg('<path d="m7 17 6 6L25 10" />'),
  // A toothed wheel in one piece: loose teeth round a circle look like a sun.
  gear: svg('<path fill="currentColor" fill-rule="evenodd" stroke-width="1.6" d="M13.4 6.7L13.8 3L18.2 3L18.6 6.7L20.7 7.6L23.6 5.2L26.8 8.4L24.4 11.3L25.3 13.4L29 13.8L29 18.2L25.3 18.6L24.4 20.7L26.8 23.6L23.6 26.8L20.7 24.4L18.6 25.3L18.2 29L13.8 29L13.4 25.3L11.3 24.4L8.4 26.8L5.2 23.6L7.6 20.7L6.7 18.6L3 18.2L3 13.8L6.7 13.4L7.6 11.3L5.2 8.4L8.4 5.2L11.3 7.6zM16 11.4a4.6 4.6 0 1 0 0 9.2 4.6 4.6 0 0 0 0-9.2z" />'),
  fullScreen: svg('<path d="M5 12V5h7M20 5h7v7M27 20v7h-7M12 27H5v-7" />'),
  fullScreenExit: svg('<path d="M12 5v7H5M27 12h-7V5M20 27v-7h7M5 20h7v7" />'),
  signLeft: svg('<path d="M14 6 4 16l10 10v-6h14v-8H14z" fill="currentColor" />'),
  signRight: svg('<path d="m18 6 10 10-10 10v-6H4v-8h14z" fill="currentColor" />'),
} as const;

export type IconName = keyof typeof ICONS;
