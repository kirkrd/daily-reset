import type { Interval } from '../routine/types';

/**
 * Vibration as progressive enhancement. iOS Safari has no Vibration API, so this
 * is a no-op there; nothing in the app may depend on it.
 */
export class Haptics {
  private enabled = true;

  static get supported(): boolean {
    return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
  }

  configure(enabled: boolean): void {
    this.enabled = enabled;
  }

  sessionStart(): void {
    this.vibrate([30, 60, 30]);
  }

  intervalStart(interval: Interval): void {
    this.vibrate(interval.type === 'active' ? 40 : 15);
  }

  complete(): void {
    this.vibrate([60, 80, 60, 80, 120]);
  }

  private vibrate(pattern: number | number[]): void {
    if (!this.enabled || !Haptics.supported) return;
    try {
      navigator.vibrate(pattern);
    } catch {
      /* blocked without a recent user gesture — ignore */
    }
  }
}
