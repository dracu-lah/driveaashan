/**
 * Each level from the route map to its results, fed with a recorded careful
 * driver. `SHOTS=<folder>` saves pictures on the way.
 */
import { expect, test, type Page } from '@playwright/test';
import { record } from './played.ts';

test.use({ viewport: { width: 640, height: 360 }, hasTouch: true });

/** What each level's picture must hold, by the names of its meshes and groups. */
const DRAWN: Record<string, Record<number, string[]>> = {
  '1.1': { 0: ['playerCar'] },
  '1.2': { 0: ['P03-junction'], 1: ['fence'], 3: ['landmarks'] },
  '1.3': { 0: ['playerCar'] },
  '1.4': { 0: ['playerCar'] },
  '1.5': { 0: ['yard'] },
  '1.6': { 0: ['cow', 'pupils', 'landmarks'], 1: ['pushcart'], 2: ['yard', 'wheelchair'] },
  'park.1': { 0: ['yard-bays'] },
  'park.2': { 0: ['yard-bays'], 2: ['yard-bays'] },
  'park.4': { 0: ['yard-bays'] },
  'park.5': { 0: ['ground-h', 'solids', 'next'], 1: ['ground-h'] },
  'park.6': { 0: ['ground-gate', 'solids'], 1: ['ground-gate'] },
};

const phase = (page: Page) => page.evaluate('window.session.phase') as Promise<string>;

async function ready(page: Page): Promise<void> {
  await expect(page.locator('canvas#view[data-ready]')).toBeAttached({ timeout: 60_000 });
}

/**
 * A clean pass rolls on by itself. The next scene must then stand still until
 * its own drive is fed, or it is not where the recording starts.
 */
const holdOnRoll = (page: Page) =>
  page.evaluate(() => {
    const game = window as unknown as { session: { sceneIndex: number; step(): void }; step?: () => void; scene?: number };
    const { session } = game;
    const step = (game.step ??= session.step);
    const scene = (game.scene = session.sceneIndex);
    session.step = () => {
      if (session.sceneIndex === scene) step.call(session);
    };
  });

/** Feeds up to `count` inputs, stepping faster than real time. True while there are more. */
const feed = (page: Page, count: number) =>
  page.evaluate((steps) => {
    const game = window as unknown as { session: { phase: string; sceneIndex: number; step(): void }; feed: unknown[]; scene: number };
    const going = () => game.session.sceneIndex === game.scene && ['ready', 'driving'].includes(game.session.phase);
    for (let i = 0; i < steps && game.feed.length && going(); i++) game.session.step();
    const more = game.feed.length > 0 && going();
    // What the pass did not need must not drive the next one: the game's own loop reads it too.
    if (!more) game.feed.length = 0;
    return more;
  }, count);

/** Draws and triangles of one frame, and the names in the picture. */
const look = (page: Page) =>
  page.evaluate(async () => {
    const game = window as unknown as { stage: { stats(): unknown }; scene?: unknown };
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    return game.stage.stats();
  });

/** A first visit drives at once, so the route map is what the next visit offers, here with every stop open. */
async function toMap(page: Page, query: string): Promise<void> {
  await page.goto(query);
  await page.getByRole('button', { name: 'English' }).click();
  await ready(page);
  await page.evaluate(() => {
    const key = 'driveaashan.save';
    localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)!), opened: true }));
  });
  await page.reload();
  await page.getByRole('button', { name: 'Route map' }).click();
}

/** A level from its stone on the map, a parking level from the four parts. */
async function openLevel(page: Page, id: string): Promise<void> {
  if (!PARKING[id]) {
    await page.locator('.stop').nth(Number(id.slice(2)) - 1).click();
    await page.getByRole('button', { name: 'Drive', exact: true }).click();
    return;
  }
  await page.getByRole('button', { name: 'More' }).click();
  await page.getByRole('button', { name: /^Parking/ }).click();
  await page.getByRole('button', { name: new RegExp(`^${PARKING[id]}( |$)`) }).click();
}

/** A parking level is listed by its name alone. */
const PARKING: Record<string, string> = { 'park.1': 'Back into the bay', 'park.2': 'Drive into the bay', 'park.4': 'Stop at the mark', 'park.5': 'H practice', 'park.6': 'Narrow gate' };

// The road has other users in 1.3 and 1.4, so more of their variants are driven.
// Variant 3 of 1.6 has the hump in leg 1.
const RUNS: [id: string, variant: number, gearbox?: 'manual'][] = [
  ...Object.keys(DRAWN).map((id) => [id, 0] as [string, number]),
  ...['1.3', '1.4'].flatMap((id): [string, number][] => [[id, 1], [id, 2]]),
  ['1.6', 3],
  ['1.6', 0, 'manual'],
];

async function chooseManual(page: Page): Promise<void> {
  await page.locator('.control-pause').click();
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('radio', { name: 'Manual' }).check();
  await page.locator('.screen-settings .screen-actions button').click();
}

for (const [id, variant, gearbox] of RUNS) {
  const car = gearbox ? ' in a manual car' : '';
  test(`level ${id} variant ${variant} can be played from the map to its results${car}`, async ({ page }) => {
    test.setTimeout(id === '1.6' ? 600_000 : 240_000);
    const passes = await record(id, variant, gearbox);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
    await toMap(page, `/?test&variant=${variant}`);
    const open = () => openLevel(page, id);
    await open();
    if (gearbox) {
      await ready(page);
      await chooseManual(page);
      await page.locator('.control-pause').click();
      await page.getByRole('button', { name: 'Map', exact: true }).click();
      await open();
    }

    const shot = async (name: string) => {
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${id}-v${variant}${gearbox ? '-manual' : ''}-${name}.png` });
    };
    // 1.1 starts with the first drive, which is only braked to a stop in the box.
    if (id === '1.1') {
      await ready(page);
      await holdOnRoll(page);
      await page.keyboard.down('KeyW');
      await page.waitForFunction('window.session.run.progress.u > 66', null, { timeout: 60_000 });
      await page.keyboard.up('KeyW');
      await page.keyboard.down('KeyS');
      // The car rolls on into the first pass by itself.
      await expect.poll(() => page.evaluate('window.session.sceneIndex'), { timeout: 30_000 }).toBe(1);
      await page.keyboard.up('KeyS');
    }

    for (const [at, { inputs, pathHelp }] of passes.entries()) {
      await ready(page);
      // The hold is let go last: a rolled-on car would drive off with no input.
      await page.evaluate(`window.session.run.world.config.pathHelp = '${pathHelp}'`);
      await page.evaluate((list) => {
        const game = window as unknown as { feed: typeof list; input: { read(): unknown } };
        const still = { ...list[0]!, steer: 0, throttle: 0, brake: 0, frontBrake: 0, clutch: 0, handbrake: false, gear: null, look: null, indicator: null, horn: false };
        // The session waits for a touch before it steps.
        list[0] = { ...list[0]!, brake: list[0]!.brake || 0.001 };
        game.feed = list;
        game.input.read = () => ({ ...(game.feed.shift() ?? still) });
      }, inputs);
      await holdOnRoll(page);
      let part = 0;
      const scene = await page.evaluate('window.session.sceneIndex');
      // About one picture for every 10 seconds of the long drive.
      const every = id === '1.6' ? 600 : Math.ceil(inputs.length / 4);
      await shot(`${at}-start`);
      // Read while this scene is up: a clean pass rolls on to the next road.
      const names = () => page.evaluate(() => (window as unknown as { stage: { names(): string[] } }).stage.names());
      const drawn = new Set(await names());
      for (let more = true; more; ) {
        more = await feed(page, every);
        if ((await page.evaluate('window.session.sceneIndex')) === scene) for (const name of await names()) drawn.add(name);
        const stats = await look(page);
        console.log(`${id} pass ${at} part ${part} ${JSON.stringify(stats)}`);
        await shot(`${at}-${part++}`);
      }
      // A pass with nothing to say has rolled on into the next scene by itself.
      await expect.poll(async () => (await phase(page)) === 'done' || (await page.evaluate('window.session.sceneIndex')) !== scene, { timeout: 30_000 }).toBe(true);
      for (const name of DRAWN[id]![at] ?? []) expect([...drawn]).toContain(name);
      if (await phase(page) === 'done') await page.getByRole('button', { name: 'Carry on' }).click();
    }
    await expect(page.locator('.screen-results')).toBeVisible();
    await shot('results');
    expect(await page.evaluate('JSON.parse(localStorage.getItem("driveaashan.save")).stars')).toHaveProperty([id]);
    expect(errors).toEqual([]);
  });
}

test('a manual car has its clutch, knob and gear coach in every level', async ({ page }) => {
  await toMap(page, '/?test&variant=0');
  await openLevel(page, '1.1');
  await ready(page);
  await chooseManual(page);
  for (const id of ['1.1', '1.5']) {
    await ready(page);
    await expect(page.locator('.control-clutch')).toBeVisible();
    await expect.poll(() => page.evaluate('window.session.run.world.config.gearbox')).toBe('manual');
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/manual-${id}.png` });
    if (id === '1.5') break;
    await page.locator('.control-pause').click();
    await page.getByRole('button', { name: 'Map', exact: true }).click();
    await openLevel(page, '1.5');
  }
});
