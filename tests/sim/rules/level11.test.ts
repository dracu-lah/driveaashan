/** The mistake rows of level 1.1 and the rows shared by all levels, each just over and just under. */
import { describe, expect, test } from 'vitest';
import { actors, fires, movingOff, rule } from './context.ts';

/** A scooter coming up from behind at 5 m/s, `seconds` from the back of the car. */
const scooter = (seconds: number) =>
  actors({ type: 'scooter', heading: 'same', pace: 5, front: 1.4, rear: 0.4, u: 50 - 0.5 - 1.4 - 5 * seconds });

describe('level 1.1', () => {
  test('moved off into someone less than 3 s away', () => {
    const of = rule('movedIntoRoadUser');
    expect(fires(of, { ...movingOff, actors: scooter(2.9) })?.result).toBe('rewind');
    expect(fires(of, { ...movingOff, actors: scooter(3.1) })).toBeNull();
    expect(fires(of, { prevMoved: 0.4, moved: 0.49, actors: scooter(1) })).toBeNull();
  });

  test('moved without any look in the 6 s before', () => {
    const of = rule('noLook');
    expect(fires(of, movingOff)?.result).toBe('rewind');
    expect(fires(of, { ...movingOff, looks: { last: { leftMirror: 4.1 } } })).toBeNull();
    expect(fires(of, { ...movingOff, looks: { last: { leftMirror: 3.9 } } })).not.toBeNull();
  });

  test('a missed shoulder look is only noted until an instructor approves it', () => {
    const looks = { last: { rightMirror: 9 } };
    expect(fires(rule('noShoulderLook'), { ...movingOff, looks })?.result).toBe('note');
    expect(fires(rule('noShoulderLook', { approvedBy: 'instructor' }), { ...movingOff, looks })?.result).toBe('rewind');
    expect(fires(rule('noShoulderLook'), { ...movingOff, looks: { last: { rightShoulder: 4.1 } } })).toBeNull();
    expect(fires(rule('noShoulderLook'), { ...movingOff, looks: { last: { rightShoulder: 3.9 } } })).not.toBeNull();
  });

  test('look rules ask only for the looks the vehicle has', () => {
    expect(fires(rule('noShoulderLook'), { ...movingOff, vehicleLooks: ['rightMirror'] })).toBeNull();
    expect(fires(rule('noLook'), { ...movingOff, vehicleLooks: [] })).toBeNull();
  });

  test('signalled before any mirror look', () => {
    const of = rule('signalBeforeLook', { then: 'note' });
    expect(fires(of, { signalled: true })?.result).toBe('note');
    expect(fires(of, { signalled: true, looks: { last: { insideMirror: 1 } } })).toBeNull();
  });

  test('a touch says which end swung', () => {
    const of = { type: 'contact', then: 'rewind', text: 'front', rearText: 'back' } as const;
    expect(fires(of, { contact: true })?.text).toBe('front');
    expect(fires(of, { contact: true, contactRear: true })?.text).toBe('back');
  });

  test('missed the stop box by more than 2 m', () => {
    const of = rule('missedStopBox', { then: 'note' });
    const box = { from: 60, to: 61 };
    const at = (front: number) => fires(of, { stopped: true, u: front - 3, prevU: front - 3 }, 1 / 60, box);
    expect(at(57.9)?.result).toBe('note');
    expect(at(58.1)).toBeNull();
    expect(fires(of, { prevU: 59.9, u: 60.1 }, 1 / 60, box)).not.toBeNull();
    expect(fires(of, { prevU: 59.7, u: 59.9 }, 1 / 60, box)).toBeNull();
  });
});

describe('shared', () => {
  const half = rule('rightHalf', { text: 'oncoming', elseText: 'keep' });
  const near = (seconds: number) => actors({ pace: 5, u: 53 + 3 + 5 * seconds });

  test('on the right half: more than 0.3 m past the centre for over 1.5 s', () => {
    expect(fires(half, { rightOfCentre: 0.31 }, 1.55)).toMatchObject({ result: 'note', text: 'keep' });
    expect(fires(half, { rightOfCentre: 0.31 }, 1.45)).toBeNull();
    expect(fires(half, { rightOfCentre: 0.29 }, 3)).toBeNull();
  });

  test('a rewind with an oncoming road user within 8 s', () => {
    expect(fires(half, { rightOfCentre: 1, actors: near(7.9) }, 1.6)).toMatchObject({ result: 'rewind', text: 'oncoming' });
    expect(fires(half, { rightOfCentre: 1, actors: actors({ pace: 5, u: 56 + 5 * 8.1 }) }, 1.55)?.result).toBe('note');
  });

  test('not on a one-car road, in a yard or while passing something stopped', () => {
    expect(fires(half, { rightOfCentre: 1, roadLeft: 1.9, roadRight: 1.9 }, 3)).toBeNull();
    expect(fires(half, { rightOfCentre: 1, inYard: true }, 3)).toBeNull();
    expect(fires(half, { rightOfCentre: 1, actors: actors({ ahead: 8 }) }, 3)).toBeNull();
  });

  test('harsh braking: over 5 m/s2 for more than 0.3 s with nothing in view', () => {
    const of = rule('harshBraking', { then: 'mention' });
    expect(fires(of, { slowing: 5.1 }, 0.35)?.result).toBe('mention');
    expect(fires(of, { slowing: 5.1 }, 0.3)).toBeNull();
    expect(fires(of, { slowing: 4.9 }, 2)).toBeNull();
    expect(fires(of, { slowing: 9, actors: actors({ visible: true }) }, 2)).toBeNull();
  });
});
