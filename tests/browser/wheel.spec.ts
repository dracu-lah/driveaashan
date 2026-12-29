/**
 * The wheel driven by touch alone: one thumb that stays on it and goes round, the other on a
 * pedal. It steers for itself from where the car is, as a driver's eyes would.
 */
import { type CDPSession, expect, type Page, test } from '@playwright/test';
import { pointOnPath, type Path } from '../../src/sim/path.ts';
import type { Vehicle } from '../../src/sim/types.ts';
import { aimSteer, steerInputFor } from '../../src/sim/vehicle/steering.ts';
import { record } from './levels/played.ts';

test.use({ viewport: { width: 640, height: 360 }, hasTouch: true, isMobile: true });

interface Car {
  u: number;
  /** The steering input that would hold the line, -1 to 1. */
  want: number;
  /** Metres from the line. */
  off: number;
  kmh: number;
}

/** A tenth of a second of the game, then where the car is. */
const passed = (page: Page, steps = 6) => page.evaluate((count) => (window as unknown as { pass(count: number): void }).pass(count), steps);

/** `line` is metres right of the centre at each station, joined up. */
async function see(page: Page, line: [u: number, t: number][]): Promise<Car> {
  const { path, player, vehicle, u } = await page.evaluate(() => {
    const { run } = (window as unknown as { session: { run: any } }).session;
    return { path: run.path as Path, player: run.world.player, vehicle: run.world.vehicle as Vehicle, u: run.progress.u as number };
  });
  const wanted = (at: number): number => {
    const next = line.findIndex(([from]) => from > at);
    if (next <= 0) return line.at(next)![1];
    const [[a, one], [b, two]] = [line[next - 1]!, line[next]!];
    return one + ((two - one) * (at - a)) / (b - a);
  };
  const ahead = { x: 0, y: 0, z: 0, heading: 0 };
  pointOnPath(path, u + 3.5, wanted(u + 3.5), ahead);
  const alpha = Math.atan2(ahead.x - player.x, player.z - ahead.z) - player.heading;
  const want = steerInputFor(vehicle, aimSteer(vehicle, alpha, Math.hypot(ahead.x - player.x, ahead.z - player.z)), player.speed);
  pointOnPath(path, u, wanted(u), ahead);
  const off = Math.abs((player.x - ahead.x) * Math.cos(ahead.heading) + (player.z - ahead.z) * Math.sin(ahead.heading));
  return { u, want, off, kmh: player.speed * 3.6 };
}

async function thumbs(page: Page, cdp: CDPSession) {
  const down = new Map<string, { id: number; x: number; y: number }>();
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', points = [...down.values()]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  const wheel = (await page.locator('.hud .control-steer').boundingBox())!;
  const [x, y, radius] = [wheel.x + wheel.width / 2, wheel.y + wheel.height / 2, wheel.width * 0.36];
  // The thumb lands low on the left, as a left thumb does.
  const land = 225;
  let turned = 0;
  const at = (degrees: number) => ({ x: x + radius * Math.sin((degrees * Math.PI) / 180), y: y - radius * Math.cos((degrees * Math.PI) / 180) });
  let most = 0;
  return {
    get most() {
      return most;
    },
    async hold(): Promise<void> {
      down.set('wheel', { id: 0, ...at(land) });
      await send('touchStart');
    },
    /** Round the hub to where the wheel asks for `want`, a finger's step at a time. */
    async turn(want: number): Promise<void> {
      const goal = Math.sign(want) * (2 + Math.min(1, Math.abs(want)) * 118);
      while (Math.abs(goal - turned) > 0.5) {
        turned += Math.max(-30, Math.min(30, goal - turned));
        down.set('wheel', { id: 0, ...at(land + turned) });
        await send('touchMove');
      }
      most = Math.max(most, Math.abs(turned));
    },
    async pedal(name: 'brake' | 'accelerator', on: boolean): Promise<void> {
      const held = down.get(name);
      if (on === Boolean(held)) return;
      if (held) {
        down.delete(name);
        await send('touchEnd', [held]);
        return;
      }
      const box = (await page.locator(`.hud .control-${name}`).boundingBox())!;
      down.set(name, { id: name === 'brake' ? 1 : 2, x: box.x + box.width / 2, y: box.y + box.height / 2 });
      await send('touchStart');
    },
  };
}

/** Opens a level and drives its first pass as recorded, until `until` says the thumbs may take over. */
async function open(page: Page, level: string, until: string): Promise<void> {
  const [first] = await record(level);
  // The warm-up of 1.1 is only braked to a stop: it is taken as passed.
  await page.addInitScript(() => localStorage.setItem('driveaashan.save', JSON.stringify({
    v: 1, lang: 'en', settings: {}, stars: {}, seenVariants: {}, finishedScenes: { '1.1': ['warmup'] }, tripLeg: 0,
  })));
  await page.goto(`/?test&level=${level}&variant=0`);
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.locator('canvas#view[data-ready]')).toBeAttached({ timeout: 60_000 });
  await page.evaluate(
    ([{ inputs, pathHelp }, done]) => {
      const game = window as unknown as { session: any; input: { read(dt: number): unknown } };
      const own = game.input.read;
      let next = 0;
      game.session.run.world.config.pathHelp = pathHelp;
      // The session waits for a touch before it steps.
      game.input.read = () => ({ ...inputs[next]!, brake: inputs[next++]!.brake || 0.001 });
      const finished = new Function('session', `return ${done}`) as (session: unknown) => boolean;
      const scene = game.session.sceneIndex;
      while (next < inputs.length && game.session.sceneIndex === scene && !finished(game.session)) game.session.step();
      game.input.read = own;
      // From here the test says when time passes, so the thumbs keep up on any computer.
      const step = game.session.step.bind(game.session);
      game.session.step = () => {};
      Object.assign(window, { pass: (count: number) => Array.from({ length: count }, step) });
    },
    [first!, until] as const,
  );
}

test('the weave of lesson 1.1, on the wheel and the pedals alone', async ({ page }) => {
  test.setTimeout(240_000);
  // The first pass of 1.1 is the drive to the first box.
  await open(page, '1.1', 'false');
  // It rolls on by itself, or stands and offers to carry on.
  for (let second = 0; second < 20 && (await page.evaluate('window.session.run.pass.id')) !== 'weave'; second++) {
    if (await page.evaluate("window.session.phase === 'done'")) await page.getByRole('button', { name: 'Carry on' }).click();
    else await passed(page, 60);
  }
  await expect.poll(() => page.evaluate('window.session.run.pass.id')).toBe('weave');
  await page.evaluate("window.session.run.world.config.pathHelp = 'off'");
  await expect(page.locator('.hud-hint')).toContainText('Turn the wheel');
  const hand = await thumbs(page, await page.context().newCDPSession(page));
  await hand.hold();
  const line: [number, number][] = [[92, -1.2], [100, 0], [106, -1.2], [112, -2.2], [120, -1.2]];
  let far = 0;
  let stood = false;
  for (let car: Car = await see(page, line); car.u < 143 && (await page.evaluate('window.session.run.pass.id')) === 'weave'; car = await see(page, line)) {
    await hand.turn(car.want);
    far = Math.max(far, car.off);
    // To a stand in the second box, then on.
    const braking: boolean = !stood && car.u > 126;
    stood ||= braking && car.kmh < 0.2;
    await hand.pedal('brake', braking && !stood);
    await hand.pedal('accelerator', !braking && car.kmh < 10);
    // Standing in the box it waits for the line that says to drive on.
    await passed(page, stood && car.kmh < 0.2 ? 210 : 6);
    if (await page.evaluate("window.session.phase !== 'driving' && window.session.phase !== 'ready'")) break;
  }
  console.log(`weave: ${far.toFixed(2)} m from the line at most, ${hand.most.toFixed(0)} degrees of wheel at most`);
  expect(far).toBeLessThan(0.6);
  await passed(page, 120);
  await expect
    .poll(() => page.evaluate("window.session.run.pass.id !== 'weave' || window.session.phase === 'done'"))
    .toBe(true);
  expect(await page.evaluate('window.session.run.world.mistakes')).toEqual([]);
});

test('the tight left turn of town 1, without lifting the thumb', async ({ page }) => {
  test.setTimeout(240_000);
  // Past the line, the signal given and the looks done: the corner itself is left.
  await open(page, 'town.1', 'session.run.progress.u > 72 && session.run.world.player.speed > 1');
  await page.evaluate("window.session.run.world.config.pathHelp = 'off'");
  const hand = await thumbs(page, await page.context().newCDPSession(page));
  await hand.hold();
  const line: [number, number][] = [[0, -1.1]];
  let far = 0;
  for (let car: Car = await see(page, line); car.u < 105; car = await see(page, line)) {
    await hand.turn(car.want);
    far = Math.max(far, car.off);
    await hand.pedal('brake', car.kmh > 12);
    await hand.pedal('accelerator', car.kmh < 9);
    await passed(page);
    if (await page.evaluate("window.session.phase !== 'driving' && window.session.phase !== 'ready'")) break;
  }
  console.log(`town turn: ${far.toFixed(2)} m from the line at most, ${hand.most.toFixed(0)} degrees of wheel at most`);
  await page.screenshot({ path: test.info().outputPath('town.png') });
  expect(far).toBeLessThan(0.6);
  expect(await page.evaluate<number>('window.session.run.progress.u')).toBeGreaterThanOrEqual(104);
  expect(await page.evaluate('window.session.run.world.mistakes')).toEqual([]);
});
