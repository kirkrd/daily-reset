import { readJson, writeJson } from './store';

/** Bump together with the `v1` key prefix when the stored data shape changes incompatibly. */
export const SCHEMA_VERSION = 1;

const KEY = 'schema';

/** Record the schema version the stored data was written with. */
export function ensureSchema(): void {
  const stored = readJson<{ version?: unknown } | null>(KEY, null);
  if (stored?.version !== SCHEMA_VERSION) writeJson(KEY, { version: SCHEMA_VERSION });
}
