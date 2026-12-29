/** The meeting on a chaya table, seen from above: move the pazhampori to where you would wait. */
import { createSignal } from 'solid-js';
import { AHEAD_M, BEHIND_M, judge, VERDICT_LINES, type Meet, type Spot, type Verdict } from '../../../app/chayaTable.ts';
import type { I18n } from '../../../app/i18n.ts';
import { Button } from '../../parts/Button.tsx';
import { Screen } from '../../parts/Screen.tsx';
import { Pazhampori, Spoon, Tumbler } from './pieces.tsx';
import './table.css';

const LENGTH = AHEAD_M + BEHIND_M;
/** One press of an arrow key, metres along and across. */
const STEPS: Record<string, [u: number, t: number]> = { ArrowUp: [1, 0], ArrowDown: [-1, 0], ArrowLeft: [0, -0.25], ArrowRight: [0, 0.25] };
const SLIDE_MS = 2400;
/** Table beside the tar, metres: a long vehicle may have its wheels off it. */
const VERGE = 1.2;

const clamp = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));

export function TableScreen(props: { i18n: I18n; meet: Meet; onBack(): void }) {
  /** Null until first moved: it lies where you were when you met. */
  const [spot, setSpot] = createSignal<Spot | null>(null);
  const [verdict, setVerdict] = createSignal<Verdict | null>(null);
  /** The same place as `spot`, readable at once by the handlers. */
  let moved: Spot | null = null;
  const at = (): Spot => moved ?? { u: 0, t: props.meet.t };
  let table!: HTMLElement;
  let tumbler!: HTMLElement;
  let grab: Spot | null = null;
  let slide: Animation | undefined;

  const across = (): number => props.meet.road.left + props.meet.road.right + VERGE * 2;
  const left = (t: number): number => ((t + props.meet.road.left + VERGE) / across()) * 100;
  const top = (u: number): number => ((AHEAD_M - u) / LENGTH) * 100;

  /** A footprint as a box on the table; `ahead` is the reach towards the top. */
  const box = (at: Spot, ahead: number, behind: number, width: number) => ({
    left: `${left(at.t - width / 2)}%`,
    width: `${(width / across()) * 100}%`,
    top: `${top(at.u + ahead)}%`,
    height: `${((ahead + behind) / LENGTH) * 100}%`,
  });
  const yours = () => box(spot() ?? { u: 0, t: props.meet.t }, props.meet.you.front, props.meet.you.rear, props.meet.you.width);
  const theirs = (at: Spot) => box(at, props.meet.other.rear, props.meet.other.front, props.meet.other.width);
  /** Where it stood when you met. */
  const met = (): Spot => props.meet.track.at(-1)!;

  function move(to: Spot): void {
    const { you, road } = props.meet;
    const half = you.width / 2;
    moved = {
      u: clamp(to.u, you.rear - BEHIND_M, AHEAD_M - you.front),
      t: clamp(to.t, Math.min(0, half - road.left), Math.max(0, road.right - half)),
    };
    slide?.cancel();
    setSpot(moved);
    setVerdict(null);
  }

  /** The pointer in table coordinates. */
  function under(event: PointerEvent): Spot {
    const bounds = table.getBoundingClientRect();
    return {
      u: AHEAD_M - ((event.clientY - bounds.top) / bounds.height) * LENGTH,
      t: ((event.clientX - bounds.left) / bounds.width) * across() - props.meet.road.left - VERGE,
    };
  }

  /** Judges the spot; then the tumbler goes by again, the way it came. */
  function wait(): void {
    const result = judge(props.meet, at());
    setVerdict(result);
    slide?.cancel();
    if (table.closest('[data-motion="off"]')) return;
    const frames = props.meet.track.map((where) => {
      const { left, top } = theirs(where);
      return { left, top };
    });
    if (frames.length > 1) slide = tumbler.animate(frames, { duration: SLIDE_MS, easing: 'linear' });
  }

  /** The arrows move the pazhampori from anywhere on this screen, ahead of the menu's own use of them. */
  function keys(element: HTMLElement): void {
    queueMicrotask(() => {
      const dialog = element.closest('dialog');
      dialog?.addEventListener(
        'keydown',
        (event) => {
          const step = STEPS[event.key];
          if (!step) return;
          event.preventDefault();
          event.stopPropagation();
          move({ u: at().u + step[0], t: at().t + step[1] });
        },
        { capture: true },
      );
    });
  }

  const t = (key: string): string => props.i18n.t(key);

  return (
    <Screen
      name="table"
      title={t('table.title')}
      onBack={() => props.onBack()}
      actions={
        <>
          <Button onPress={() => props.onBack()}>{t('ui.back')}</Button>
          <Button primary onPress={wait}>
            {t('table.wait')}
          </Button>
        </>
      }
    >
      <div class="chaya" ref={keys}>
        <div
          class="chaya-road"
          ref={(element) => (table = element)}
          onPointerDown={(event) => {
            const from = under(event);
            const on = (event.target as Element).closest('.chaya-you') !== null;
            grab = on ? { u: at().u - from.u, t: at().t - from.t } : { u: (props.meet.you.rear - props.meet.you.front) / 2, t: 0 };
            event.currentTarget.setPointerCapture(event.pointerId);
            move({ u: from.u + grab.u, t: from.t + grab.t });
          }}
          onPointerMove={(event) => {
            if (!grab) return;
            const to = under(event);
            move({ u: to.u + grab.u, t: to.t + grab.t });
          }}
          onPointerUp={() => {
            if (!grab) return;
            grab = null;
            wait();
          }}
          onPointerCancel={() => (grab = null)}
        >
          <div class="chaya-tar" style={{ left: `${left(-props.meet.road.left)}%`, right: `${100 - left(props.meet.road.right)}%` }} />
          <div class="chaya-spoon" style={{ left: `${left(0)}%` }}>
            <Spoon />
          </div>
          <div class="chaya-them" ref={(element) => (tumbler = element)} style={theirs(met())}>
            <Tumbler />
          </div>
          <button type="button" class="chaya-you" style={yours()} aria-label={t('table.piece')}>
            <Pazhampori />
          </button>
        </div>
        <div class="chaya-words">
          <p class="chaya-line" aria-live="polite">
            {t(verdict() ? VERDICT_LINES[verdict()!] : 'table.ask')}
          </p>
          <ul>
            <li>
              <Tumbler />
              {t('table.tumbler')}
            </li>
            <li>
              <Pazhampori />
              {t('table.pazhampori')}
            </li>
            <li>
              <Spoon />
              {t('table.spoon')}
            </li>
          </ul>
        </div>
      </div>
    </Screen>
  );
}
