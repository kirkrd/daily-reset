import type { Interval } from '../routine/types';

/**
 * Synthesised sound cues (Web Audio API, no audio files).
 *
 * iOS notes: an AudioContext only produces sound after it is resumed inside a user gesture,
 * so call unlock() from the Start / Resume tap handlers. iOS can also suspend the context
 * when the app is backgrounded, and the hardware mute switch silences Web Audio entirely.
 */
export class SoundCues {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private enabled = true;
  private volume = 0.7;

  configure(enabled: boolean, volume: number): void {
    this.enabled = enabled;
    this.volume = volume;
    if (this.master && this.ctx) this.master.gain.setValueAtTime(this.gain(), this.ctx.currentTime);
  }

  /** Must be called synchronously from a user gesture. */
  unlock(): void {
    if (!this.enabled) return;
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    if (!this.ctx) {
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.gain();
      this.master.connect(this.ctx.destination);
      // A silent buffer played inside the gesture fully unlocks output on older iOS versions.
      const src = this.ctx.createBufferSource();
      src.buffer = this.ctx.createBuffer(1, 1, 22050);
      src.connect(this.ctx.destination);
      src.start(0);
    }
    if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {});
  }

  /** First interval of a session: a short rising pair. */
  sessionStart(): void {
    this.tone(523.25, 0.16, 0.6);
    this.tone(783.99, 0.22, 0.6, 0.14);
  }

  preparationTick(): void {
    this.tone(660, 0.09, 0.5);
  }

  countdownTick(): void {
    this.tone(520, 0.06, 0.35);
  }

  intervalStart(interval: Interval): void {
    switch (interval.type) {
      case 'active':
        this.tone(880, 0.14, 0.8);
        break;
      case 'rest':
        this.tone(440, 0.14, 0.6);
        break;
      case 'breathing':
        if (interval.breath === 'out') this.glide(587, 392, 0.45, 0.5);
        else if (interval.breath === 'in') this.glide(392, 587, 0.45, 0.5);
        else this.tone(494, 0.2, 0.5);
        break;
      case 'recovery':
        this.tone(330, 0.4, 0.5);
        break;
    }
  }

  complete(): void {
    [523.25, 659.25, 783.99].forEach((f, i) => this.tone(f, 0.35, 0.6, i * 0.16));
  }

  private gain(): number {
    // Perceived loudness is roughly logarithmic; squaring makes the slider feel linear.
    return this.volume * this.volume;
  }

  private ready(): AudioContext | null {
    if (!this.enabled || !this.ctx || !this.master || this.volume === 0) return null;
    if (this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  private tone(freq: number, duration: number, level: number, delay = 0): void {
    this.glide(freq, freq, duration, level, delay);
  }

  private glide(from: number, to: number, duration: number, level: number, delay = 0): void {
    const ctx = this.ready();
    if (!ctx || !this.master) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(from, t0);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, t0 + duration);
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(level, t0 + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(env).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }
}
