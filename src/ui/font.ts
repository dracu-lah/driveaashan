/** Stored with the game, loaded after the language tap. Both files are needed for the language buttons. */
const FILES = [
  ['baloo-latin', 'U+0020-007E, U+00A0-00FF, U+2013-2014, U+2018-201D, U+2022, U+2026, U+2039-203A'],
  ['baloo-malayalam', 'U+0D00-0D7F, U+0964-0965, U+200C-200D, U+25CC, U+20B9'],
] as const;

let loading: Promise<void> | null = null;

/** Never rejects: without the file the phone's own font stays. */
export function loadFonts(base = import.meta.env.BASE_URL): Promise<void> {
  loading ??= Promise.allSettled(
    FILES.map(([name, unicodeRange]) => {
      const face = new FontFace('Baloo Chettan 2', `url(${base}fonts/${name}.woff2)`, { weight: '400 800', unicodeRange });
      document.fonts.add(face);
      return face.load();
    }),
  ).then(() => undefined);
  return loading;
}
