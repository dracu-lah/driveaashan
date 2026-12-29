/** The clutch pad and its key, with stand-ins for the window and the element. */
import { expect, test, vi } from 'vitest';
import { createInput } from '../../../src/input/index.ts';

const DT = 1 / 60;

// The keyboard asks whether a key was typed into a field.
vi.stubGlobal('Element', class {});

function fake() {
  const target = Object.assign(new EventTarget(), { document: Object.assign(new EventTarget(), { visibilityState: 'visible' }) });
  const element = Object.assign(new EventTarget(), {
    style: {} as Record<string, string>, dataset: {} as Record<string, string>, setPointerCapture() {}, setAttribute() {}, removeAttribute() {},
  });
  const input = createInput({ window: target as unknown as Window });
  input.attach(element as unknown as HTMLElement, 'clutch');
  const fire = (on: EventTarget, type: string, extra: object): void =>
    void on.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { button: 0, pointerId: 1, ...extra }));
  const read = (seconds: number): number => {
    for (let i = 1; i < seconds / DT; i++) input.read(DT);
    return input.read(DT).clutch;
  };
  return { target, element, input, fire, read };
}

test('a thumb puts the clutch down, slides it up and lets it go', () => {
  const { element, fire, read } = fake();
  fire(element, 'pointerdown', { clientY: 200 });
  expect(read(DT)).toBe(1);
  // 60 px of the middle stretch is half of the bite's share of the pedal.
  fire(element, 'pointermove', { clientY: 120 });
  expect(read(DT)).toBeCloseTo(0.575);
  fire(element, 'pointermove', { clientY: 20 });
  expect(read(DT)).toBe(0);
  fire(element, 'pointerup', {});
  expect(read(0.2)).toBe(0);
});

test('a touch the system takes away leaves the pedal down until a new attempt', () => {
  const { element, input, fire, read } = fake();
  fire(element, 'pointerdown', { clientY: 200 });
  fire(element, 'pointercancel', {});
  expect(read(1)).toBe(1);
  input.reset();
  expect(read(DT)).toBe(0);
});

test('the C key comes up slowly enough to move off', () => {
  const { target, fire, read } = fake();
  fire(target, 'keydown', { code: 'KeyC' });
  expect(read(DT)).toBe(1);
  fire(target, 'keyup', { code: 'KeyC' });
  expect(read(1)).toBeCloseTo(0.5, 1);
});

test('B keeps the pedal where it is after the thumb or the clutch key goes', () => {
  const { target, fire, read } = fake();
  fire(target, 'keydown', { code: 'KeyC' });
  fire(target, 'keyup', { code: 'KeyC' });
  const part = read(0.8);
  fire(target, 'keydown', { code: 'KeyB' });
  expect(read(3)).toBe(part);
  fire(target, 'keyup', { code: 'KeyB' });
  expect(read(3)).toBe(0);
});
