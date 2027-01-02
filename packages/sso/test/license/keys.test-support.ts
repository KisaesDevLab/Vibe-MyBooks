// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// License keys for the tests, signed with key pairs made when they run.
// Nothing in the app can sign one.

import { generateKeyPairSync, sign } from 'node:crypto';
import { SHIPPED_LICENSING, type Shipped } from '../../src/license/shipped.js';
import { licensing, type Licensing } from '../../src/license/state.js';
import type { Line } from '../../src/license/vmf/index.js';

const pairs = { kfirst: generateKeyPairSync('ed25519'), kother: generateKeyPairSync('ed25519') };
type Kid = keyof typeof pairs;
const publicKey = (kid: Kid): string => pairs[kid].publicKey.export({ format: 'jwk' }).x!;

function signed(prefix: string, kid: Kid, payload: object): string {
  const text = prefix + Buffer.from(JSON.stringify({ kid, ...payload })).toString('base64url');
  return `${text}.${sign(null, Buffer.from(text), pairs[kid].privateKey).toString('base64url')}`;
}

export const FIRM = { id: 'firm_01MADEUP0000000000000000AA', name: 'Example CPA LLC' };
export const LINE: Line = { product: 'mybooks', level: 'pro', seats: 2, major: 1, free_majors_until: '2028-12-15' };
export const DEVELOPER: Line = { product: 'mybooks', level: 'developer', major: 1, free_majors_until: '2028-12-15' };

export const idOf = (n: number): string => `VMF-TEST-${String(n).padStart(4, '0')}`;

/** A key for a made-up firm. `n` ends its key_id and makes it newer than one with a lower `n`. */
export function keyFor(n: number, o: { kid?: Kid; lines?: Line[]; issued?: string; firm?: typeof FIRM } = {}): string {
  return signed('VMF1.', o.kid ?? 'kfirst', {
    key_id: idOf(n), seq: n, firm: o.firm ?? FIRM, issued: o.issued ?? '2027-01-01', entitlements: o.lines ?? [LINE],
  });
}

export const cancelledList = (...n: number[]): string =>
  signed('VMFR1.', 'kfirst', { issued: '2027-01-01', seq: 1, key_ids: n.map(idOf) });

/** A version that asks for a key and trusts the first of the two signers. */
export const asking = (o: Partial<Shipped> = {}): Shipped => ({ ...SHIPPED_LICENSING, keys: { kfirst: publicKey('kfirst') }, ...o });
export const askingRules = (o: Partial<Shipped> = {}): Licensing =>
  licensing(asking(o), (m) => { throw new Error(m); });
