/**
 * Pictures and video from the running game. Frames are taken as PNG and each
 * file is encoded from them once: nothing is made from an already packed file.
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { CDPSession, Page } from '@playwright/test';

export const MEDIA = resolve(import.meta.dirname, '../../site/media');

const ffmpeg = (...args: string[]) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args]);

const webp = (from: string, name: string, width: number, quality: number) =>
  ffmpeg('-i', from, '-vf', `scale=${width}:-2:flags=lanczos`, '-c:v', 'libwebp', '-quality', String(quality), '-compression_level', '6', join(MEDIA, `${name}.webp`));

/** A screenshot, stored as WebP at the given width. Returns the PNG it came from. */
export async function still(page: Page, frames: string, name: string, width: number, clear = false): Promise<string> {
  const png = join(frames, `${name}.png`);
  await page.screenshot({ path: png, omitBackground: clear });
  webp(png, name, width, 80);
  return png;
}

interface Frame {
  file: string;
  time: number;
}

interface Film {
  client: CDPSession;
  taken: Frame[];
}

export async function startFilm(page: Page, frames: string, name: string, width: number): Promise<Film> {
  const client = await page.context().newCDPSession(page);
  const taken: Frame[] = [];
  client.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    const file = join(frames, `${name}-${String(taken.length).padStart(5, '0')}.png`);
    writeFileSync(file, Buffer.from(data, 'base64'));
    taken.push({ file, time: metadata.timestamp! });
    void client.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  await client.send('Page.startScreencast', { format: 'png', maxWidth: width, maxHeight: width });
  return { client, taken };
}

/**
 * Stops and writes `name.webm`, `name.mp4` and the still `name.webp`. Frames come
 * only when the picture changes, so each keeps its own time on screen.
 * Returns the length in seconds.
 */
export async function endFilm({ client, taken }: Film, frames: string, name: string, width: number, poster = 0.45): Promise<number> {
  await client.send('Page.stopScreencast');
  // On a busy computer a frame can arrive after a later one, and a negative time stops ffmpeg.
  taken.sort((a, b) => a.time - b.time);
  const list = join(frames, `${name}.txt`);
  const lines = taken.map((frame, i) => `file '${frame.file}'\nduration ${((taken[i + 1]?.time ?? frame.time + 1.5) - frame.time).toFixed(3)}`);
  writeFileSync(list, `${lines.join('\n')}\nfile '${taken.at(-1)!.file}'\n`);
  const input = ['-f', 'concat', '-safe', '0', '-i', list, '-an', '-vf', `fps=24,scale=${width}:-2:flags=lanczos,format=yuv420p`];
  ffmpeg(...input, '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '48', '-row-mt', '1', join(MEDIA, `${name}.webm`));
  ffmpeg(...input, '-c:v', 'libx264', '-preset', 'slow', '-crf', '34', '-movflags', '+faststart', join(MEDIA, `${name}.mp4`));
  webp(taken[Math.floor(taken.length * poster)].file, name, width, 78);
  return Math.round(taken.at(-1)!.time - taken[0].time + 1.5);
}
