// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// The copied key checker gives the library's own answer for every shared
// vector, and what this version ships is fit to ship.

import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SHIPPED_LICENSING } from '../../src/license/shipped.js';
import { asksForKey, licensing } from '../../src/license/state.js';
import { isDate } from '../../src/license/vmf/date.js';
import type { Build, KeyPayload, Product } from '../../src/license/vmf/model.js';
import {
  licensedTo, lineFor, newerKey, proAllowed, seatState, trialState, type SeatInput, type TrialInput,
} from '../../src/license/vmf/rules.js';
import { decodeBase64url, verifyKey, verifyRevocations } from '../../src/license/vmf/verify.js';

const VECTORS = path.join(import.meta.dirname, 'vectors');
const files = readdirSync(VECTORS).sort();

interface Vector {
  name: string;
  kind: string;
  trusted_keys: Record<string, string>;
  input: Record<string, unknown>;
  expected: unknown;
}
const load = (file: string): Vector => JSON.parse(readFileSync(path.join(VECTORS, file), 'utf8')) as Vector;

function run({ kind, input, trusted_keys: trustedKeys }: Vector): unknown {
  const text = (k: string) => input[k] as string;
  const good = (key: string): KeyPayload => {
    const r = verifyKey(key, { trustedKeys });
    if (!r.ok) throw new Error(r.reason);
    return r.payload;
  };
  switch (kind) {
    case 'key': {
      const list = input['revocations'] ? verifyRevocations(text('revocations'), trustedKeys) : null;
      if (list && !list.ok) throw new Error(list.reason);
      const r = verifyKey(text('key'), { trustedKeys, ...(list ? { revocations: list.list } : {}) });
      if (!r.ok) return r;
      const line = input['product'] ? lineFor(r.payload, input['product'] as Product) : null;
      return {
        ok: true, payload: r.payload, licensed_to: licensedTo(r.payload),
        ...(input['product'] ? { line } : {}),
        ...(input['build'] ? { pro_allowed: !!line && proAllowed(line, input['build'] as Build) } : {}),
      };
    }
    case 'revocations': return verifyRevocations(text('list'), trustedKeys);
    case 'newer_key': return { newer: newerKey(good(text('a')), good(text('b'))) };
    case 'seat_state': return seatState(input as unknown as SeatInput);
    case 'trial_state': return trialState(input as unknown as TrialInput);
    default: throw new Error(`unknown kind ${kind}`);
  }
}

describe('license key vectors', () => {
  it('has all of them', () => expect(files).toHaveLength(106));
  it.each(files)('%s', (file) => {
    const v = load(file);
    expect(`${v.name}.json`).toBe(file);
    expect(JSON.parse(JSON.stringify(run(v)))).toStrictEqual(v.expected);
  });
});

const SRC = path.resolve(import.meta.dirname, '../../src');
const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));

describe('what this version ships', () => {
  const testKeys = new Set(files.flatMap((f) => Object.entries(load(f).trusted_keys ?? {}).flat()));

  it('asks nobody for a key yet', () => {
    expect(SHIPPED_LICENSING.keys).toEqual({});
    expect(SHIPPED_LICENSING.revocations).toBeNull();
    expect(asksForKey(licensing(SHIPPED_LICENSING, () => { throw new Error('no warning expected'); }))).toBe(false);
  });

  // Holds now and once a production key is added.
  it('trusts no key made for tests', () => {
    expect([...testKeys]).toEqual(expect.arrayContaining(['ktest', 'kother']));
    const { keys, revocations, build } = SHIPPED_LICENSING;
    for (const [kid, key] of Object.entries(keys)) {
      expect(testKeys.has(kid) || testKeys.has(key) || /test/i.test(kid), kid).toBe(false);
      expect(decodeBase64url(key), kid).toHaveLength(32);
    }
    if (revocations) expect(verifyRevocations(revocations, keys)).toMatchObject({ ok: true });
    expect(isDate(build.major_released_on)).toBe(true);
  });

  it('has no way in for another key: no test key in the source, and no environment in the license code', () => {
    for (const file of walk(SRC)) {
      if (/\.test\.ts$/.test(file)) continue;
      const text = readFileSync(file, 'utf8');
      for (const k of testKeys) expect(text.includes(k), `${file}: ${k}`).toBe(false);
      if (file.includes(`${path.sep}license${path.sep}`)) expect(text, file).not.toMatch(/process\.env/);
    }
    // server.ts, the only caller, passes the path of the key file and nothing else.
    expect(readFileSync(path.join(SRC, 'server.ts'), 'utf8')).toContain("{ keyFile: process.env['VIBE_LICENSE_FILE'] }");
  });
});
