/**
 * The IDs of the two optional services, from the environment at build time.
 * Without them nothing is counted or recorded, so forks and local builds send nothing.
 */
export function countToken(value: string | undefined = process.env.VISITOR_COUNT_TOKEN): string {
  const token = value?.trim() ?? '';
  // A wrong token would be accepted in silence and count nothing, so the build stops.
  if (token && !/^[0-9a-f]{32}$/.test(token)) throw new Error('VISITOR_COUNT_TOKEN must be 32 characters, 0-9 and a-f');
  return token;
}

/** The project ID of Microsoft Clarity. */
export function clarityId(value: string | undefined = process.env.CLARITY_ID): string {
  const id = value?.trim() ?? '';
  if (id && !/^[a-z0-9]{8,16}$/.test(id)) throw new Error('CLARITY_ID must be 8 to 16 characters, 0-9 and a-z');
  return id;
}
