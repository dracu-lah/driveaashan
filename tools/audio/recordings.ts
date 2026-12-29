/** The build asks this, so the voice settings come back with the first recording. */
import { existsSync, readdirSync } from 'node:fs';

export const hasRecordings = (folder = 'public/audio/voice'): boolean =>
  existsSync(folder) && readdirSync(folder, { recursive: true }).some((name) => /\.(mp3|ogg|wav|m4a)$/.test(String(name)));
