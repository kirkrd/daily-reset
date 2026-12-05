import { readJson, writeJson } from './store';

export interface Settings {
  soundEnabled: boolean;
  /** 0..1 */
  volume: number;
  wakeLock: boolean;
  preparationSeconds: number;
  /** Reduce animations even when the OS doesn't ask for it. */
  reduceMotion: boolean;
  /** Vibration cues where the browser supports them (not on iOS). */
  vibration: boolean;
}

export const PREPARATION_OPTIONS = [0, 3, 5, 10, 15] as const;

export const DEFAULT_SETTINGS: Settings = {
  soundEnabled: true,
  volume: 0.7,
  wakeLock: true,
  preparationSeconds: 5,
  reduceMotion: false,
  vibration: true,
};

const KEY = 'settings';

export function loadSettings(): Settings {
  return sanitizeSettings(readJson<unknown>(KEY, null));
}

export function saveSettings(settings: Settings): void {
  writeJson(KEY, sanitizeSettings(settings));
}

export function sanitizeSettings(input: unknown): Settings {
  const s = { ...DEFAULT_SETTINGS };
  if (typeof input !== 'object' || input === null) return s;
  const v = input as Record<string, unknown>;
  if (typeof v.soundEnabled === 'boolean') s.soundEnabled = v.soundEnabled;
  if (typeof v.volume === 'number' && Number.isFinite(v.volume)) s.volume = Math.min(1, Math.max(0, v.volume));
  if (typeof v.wakeLock === 'boolean') s.wakeLock = v.wakeLock;
  if (typeof v.reduceMotion === 'boolean') s.reduceMotion = v.reduceMotion;
  if (typeof v.vibration === 'boolean') s.vibration = v.vibration;
  if (typeof v.preparationSeconds === 'number' && Number.isFinite(v.preparationSeconds)) {
    s.preparationSeconds = Math.min(60, Math.max(0, Math.round(v.preparationSeconds)));
  }
  return s;
}
