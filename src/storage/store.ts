/** Thin, failure-tolerant localStorage wrapper. Private mode or a full quota must never break a session. */

const PREFIX = 'daily-reset:v1:';

export function readJson<T>(key: string, fallback: T, storage: Storage | undefined = safeStorage()): T {
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(PREFIX + key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function writeJson(key: string, value: unknown, storage: Storage | undefined = safeStorage()): boolean {
  if (!storage) return false;
  try {
    storage.setItem(PREFIX + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function removeKey(key: string, storage: Storage | undefined = safeStorage()): void {
  try {
    storage?.removeItem(PREFIX + key);
  } catch {
    /* ignore */
  }
}

function safeStorage(): Storage | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
}
