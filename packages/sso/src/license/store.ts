// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

/**
 * Where the install keeps its license: one JSON value in `system_settings`
 * (install-wide, so it is in the system backup and in no company's export),
 * and the optional key file, which is only read.
 *
 * Nothing here runs while the version asks for no key, so no row is written.
 */

import { readFile, stat } from 'node:fs/promises';
import { z } from 'zod/v4';
import type { StoredLicense } from './state.js';
import { isDate } from './vmf/index.js';

export const SETTING_KEY = 'vibe_license';
export const DEFAULT_KEY_FILE = '/run/vibe/license.vmf';
/** Longer than any key can be (a key's payload is under 4 KiB). */
export const MAX_KEY_TEXT = 8192;

const EMPTY: StoredLicense = { trial_started_on: null, key: null, seats: [], grace: {} };

const date = z.string().refine(isDate);
const storedSchema = z.object({
  trial_started_on: date.nullable(),
  key: z.object({ text: z.string(), saved_at: z.string(), saved_by: z.string() }).nullable(),
  seats: z.array(z.object({ user_id: z.string(), assigned_at: z.number().int().min(0) })),
  grace: z.record(z.string(), date),
});

/** Throws on a value it can't read, rather than replacing someone's key and seats with nothing. */
export function parseStored(value: string | undefined): StoredLicense {
  if (!value) return EMPTY;
  let json: unknown;
  try {
    json = JSON.parse(value);
  } catch {
    json = undefined;
  }
  const r = storedSchema.safeParse(json);
  if (!r.success) throw new Error(`the stored license (system_settings "${SETTING_KEY}") can't be read`);
  return r.data;
}

/**
 * The key file's text, or null when there is none. Read again each time, so a
 * new file counts at once. `problem` says a file is there but can't be read.
 */
export async function readKeyFile(path: string): Promise<{ text: string | null; problem: boolean }> {
  try {
    const s = await stat(path);
    // Docker makes a folder when the file to mount doesn't exist: that is "no file".
    if (!s.isFile()) return { text: null, problem: false };
    if (s.size > MAX_KEY_TEXT) return { text: null, problem: true };
    const text = await readFile(path, 'utf8');
    return { text: text.trim() === '' ? null : text, problem: false };
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    return { text: null, problem: code !== 'ENOENT' && code !== 'ENOTDIR' };
  }
}

/** The database part, on the engine's own tables (engine.ts). */
export interface LicenseDb<Tx> {
  read(): Promise<string | undefined>;
  /** Runs `change` with the row locked, and saves what it returns (undefined: no change). */
  update(change: (current: string, tx: Tx) => Promise<string | undefined>): Promise<void>;
}

export interface LicenseStore<Tx> {
  read(): Promise<StoredLicense>;
  /**
   * One change at a time across every API process. `change` returns the new
   * value, or undefined to leave it. `tx` is for an audit row that must be
   * saved together with the change.
   */
  update(change: (current: StoredLicense, tx: Tx) => Promise<StoredLicense | undefined> | StoredLicense | undefined): Promise<void>;
}

export function createStore<Tx>(db: LicenseDb<Tx>): LicenseStore<Tx> {
  return {
    read: async () => parseStored(await db.read()),
    update: (change) =>
      db.update(async (current, tx) => {
        const next = await change(parseStored(current), tx);
        return next === undefined ? undefined : JSON.stringify(next);
      }),
  };
}
