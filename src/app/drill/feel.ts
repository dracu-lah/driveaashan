/**
 * What the driver feels as the clutch takes: the picture and the speed panel
 * tremble, the phone vibrates and a controller rumbles, where the browser can.
 */
import type { Settings } from '../save.ts';

/** Seconds between two pulses, and the length of one. */
const EVERY = 0.15;
const PULSE = 0.18;
/** CSS px at full feel. */
const SHAKE = 2;

export function createFeel(settings: Settings, reduced: () => boolean, parts: () => (HTMLElement | null)[]) {
  let time = 0;
  let next = 0;
  let shaking = false;

  return {
    /** Call once per step with `biteFeel`, 0 to 1. */
    step(feel: number, dt: number): void {
      time += dt;
      const shake = !reduced() && feel > 0.05;
      if (shake || shaking) {
        const y = shake ? (Math.sin(time * 71) * SHAKE * feel).toFixed(1) : '0';
        const x = shake ? (Math.sin(time * 53) * SHAKE * feel * 0.5).toFixed(1) : '0';
        for (const part of parts()) if (part) part.style.translate = shake ? `${x}px ${y}px` : '';
        shaking = shake;
      }
      if (!settings.vibration || feel < 0.2 || time < next) return;
      next = time + EVERY;
      navigator.vibrate?.(Math.round(feel * 40));
      for (const pad of navigator.getGamepads?.() ?? []) {
        void pad?.vibrationActuator?.playEffect('dual-rumble', {
          duration: PULSE * 1000, strongMagnitude: feel * 0.4, weakMagnitude: feel * 0.6,
        }).catch(() => {});
      }
    },
  };
}
