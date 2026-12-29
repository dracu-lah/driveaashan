import { Buffer } from 'node:buffer';
import { expect, test, type Page } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';
import type { Fixture } from './fixtures/audio.ts';

declare const fixture: Fixture;

let server: ViteDevServer;
let url: string;

test.beforeAll(async () => {
  server = await createServer({ server: { port: 0 }, logLevel: 'error' });
  await server.listen();
  url = `${server.resolvedUrls!.local[0]}tests/browser/fixtures/audio.html`;
});
test.afterAll(() => server.close());

let errors: string[];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(url);
});
test.afterEach(() => expect(errors).toEqual([]));

const chips = (page: Page) => page.locator('.sound-pictures li');

async function tap(page: Page) {
  await page.getByRole('button', { name: 'English' }).click();
  // Every file in public/audio/fx/ decodes.
  await expect(page.locator('body')).toHaveAttribute('data-loaded', '18');
}

test('sound starts with the language tap and returns after a call', async ({ page }) => {
  expect(await page.evaluate(() => fixture.audio.player.context)).toBeNull();
  await tap(page);
  const state = () => page.evaluate(() => fixture.audio.player.context!.state);
  await expect.poll(state).toBe('running');

  await page.evaluate(() => fixture.audio.player.context!.suspend());
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect.poll(state).toBe('running');

  await page.evaluate(() => fixture.audio.player.context!.suspend());
  await page.getByRole('button', { name: 'English' }).click();
  await expect.poll(state).toBe('running');

  // A held pedal is allowed to make sound only as the finger lifts.
  await page.evaluate(() => fixture.audio.player.context!.suspend());
  await page.evaluate(() => document.dispatchEvent(new PointerEvent('pointerup')));
  await expect.poll(state).toBe('running');
});

test('the settings control vehicle sounds too', async ({ page }) => {
  await tap(page);
  const volumes = await page.evaluate(() => {
    fixture.audio.player.setVolumes({ vehicles: 0, voice: 0.5, funny: 1 });
    return (['vehicles', 'voice', 'funny'] as const).map((name) => fixture.audio.player.volume(name));
  });
  expect(volumes).toEqual([0, 0.5, 1]);
});

test('the engine follows rpm', async ({ page }) => {
  await tap(page);
  const rates: number[] = [];
  for (const rpm of [1500, 2500, 3500]) {
    await page.evaluate((value) => {
      fixture.world().player.rpm = value;
      fixture.run(0.1);
    }, rpm);
    // Pitch moves towards its target over the next audio blocks.
    await page.waitForTimeout(400);
    rates.push((await page.evaluate(() => fixture.audio.player.rate('engineMid')))!);
  }
  expect(rates[1]).toBeGreaterThan(rates[0]);
  expect(rates[2]).toBeGreaterThan(rates[1]);
});

test('"No answer" follows the horn by 3 s, with no chip for any reply', async ({ page }) => {
  await tap(page);
  const at = await page.evaluate(() => {
    const spec = { id: 'other', type: 'car', heading: 'oncoming', after: 'passPlayer', replyToHorn: 1 } as const;
    fixture.scene(true, [spec]);
    fixture.run(1);
    fixture.world().player.horn = true;
    const pressed = fixture.world().time;
    fixture.run(0.2);
    fixture.world().player.horn = false;
    fixture.world().actors = [fixture.actor({ type: 'car', speed: 0, horn: true, visible: false })];
    fixture.run(4, [{ type: 'hornReply', actor: 'other', audible: false }]);
    return fixture.noAnswerAt() - pressed;
  });
  expect(at).toBeCloseTo(3, 1);
  await expect(chips(page)).toHaveCount(0);
  expect(await page.evaluate(() => fixture.audio.player.played)).toEqual([]);

  await page.evaluate(() => {
    fixture.world().actors[0].horn = false;
    fixture.run(2);
    fixture.world().actors[0].horn = true;
    fixture.run(0.1, [{ type: 'hornReply', actor: 'other', audible: true }]);
  });
  await expect(chips(page)).toHaveCount(0);
  expect(await page.evaluate(() => fixture.audio.player.played)).toEqual(['hornCar']);
});

test('a heard reply or an open sight line cancels "No answer"', async ({ page }) => {
  const times = await page.evaluate(() =>
    ['reply', 'exit'].map((why) => {
      fixture.scene(true);
      fixture.world().player.horn = true;
      fixture.run(1);
      if (why === 'exit') fixture.world().sight.exitVisible = true;
      fixture.run(4, why === 'reply' ? [{ type: 'hornReply', actor: 'x', audible: true }] : []);
      return fixture.noAnswerAt();
    }),
  );
  expect(times).toEqual([-1, -1]);
});

test('a hidden engine ahead at a bend has no chip, elsewhere it has one', async ({ page }) => {
  const hidden = (bend: boolean, z: number) =>
    page.evaluate(
      ([b, at]) => {
        fixture.scene(b as boolean);
        fixture.world().actors = [fixture.actor({ visible: false, z: at as number })];
        fixture.run(0.1);
      },
      [bend, z],
    );
  await hidden(true, -20);
  await expect(chips(page)).toHaveCount(0);
  await hidden(true, 20);
  await expect(chips(page)).toHaveText(['Scooter, behind']);
  await hidden(false, -20);
  await expect(chips(page)).toHaveText(['Scooter, ahead']);
});

test('every informative sound has a visual twin, even with no sound at all', async ({ page }) => {
  // No tap: there is no audio context.
  await page.evaluate(() => {
    const world = fixture.world();
    world.player.speed = 8;
    world.player.brake = 1;
    world.player.t = -3;
    world.actors = [fixture.actor({ horn: true })];
    // Tyres squeal only once hard braking is held.
    fixture.run(0.5, [{ type: 'stall' }, { type: 'contact', with: 'bank', part: 'side' }]);
  });
  // One chip for the scooter: its horn says more than its engine.
  await expect(chips(page)).toHaveText([
    'Engine stopped',
    'Bump',
    'Scooter horn, ahead',
    'Gravel, left',
    'Tyres squealing',
  ]);
  expect(await page.evaluate(() => fixture.audio.player.context)).toBeNull();

  await page.evaluate(() => fixture.pictures.setEnabled(false));
  await expect(chips(page)).toHaveCount(0);
});

test('chips leave 3 s after the sound', async ({ page }) => {
  await page.evaluate(() => fixture.run(2.9, [{ type: 'stall' }]));
  await expect(chips(page)).toHaveText(['Engine stopped']);
  await page.evaluate(() => fixture.run(0.2));
  await expect(chips(page)).toHaveCount(0);
});

test('own sounds play, and missing voice files are silent', async ({ page }) => {
  await tap(page);
  const played = await page.evaluate(async () => {
    await fixture.audio.loadVoices('ml', ['missing.ogg']);
    fixture.audio.say('missing.ogg');
    const player = fixture.world().player;
    fixture.run(0.1);
    player.handbrake = true;
    player.gear = 2;
    player.indicator = 'left';
    fixture.run(0.1);
    player.speed = 5;
    for (let s = 0; s < 16; s += 0.5) {
      player.s = s;
      fixture.run(0.02);
    }
    return fixture.audio.player.played;
  });
  expect(played.filter((name) => name === 'hump')).toHaveLength(2);
  expect(played).toEqual(expect.arrayContaining(['handbrake', 'gear', 'indicator']));
});

test('the sounds page plays every sound, and a private clip replaces its own', async ({ page }) => {
  // A silent wav stands in for a recorded file, so nothing is written to the folder.
  const wav = Buffer.alloc(244);
  wav.write('RIFF');
  wav.writeUInt32LE(236, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24);
  wav.writeUInt32LE(16000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(200, 40);
  await page.route('**/sounds-private/index.json', (route) => route.fulfill({ json: ['faah.wav', 'stalled-1.wav', 'README.md'] }));
  await page.route('**/sounds-private/faah.wav', (route) => route.fulfill({ body: wav, contentType: 'audio/wav' }));
  await page.route('**/sounds-private/stalled-1.wav', (route) => route.fulfill({ body: wav, contentType: 'audio/wav' }));
  await page.goto(new URL('../pages/sounds.html', url).href);
  await expect(page.getByRole('row', { name: /^stalled/ })).toContainText('replaced by sounds-private/stalled-1.wav');
  await expect(page.getByRole('row', { name: /^faah/ })).toContainText('replaced by sounds-private/faah.wav');
  await expect(page.getByText('no licence row')).toHaveCount(0);
  const buttons = page.getByRole('button');
  await expect(buttons).toHaveCount(86);
  for (const button of await buttons.all()) await button.click();
});
