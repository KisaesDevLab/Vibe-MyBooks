// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

/**
 * What this version of MyBooks knows about license keys. A change here is a
 * change to the program: no environment variable, setting or file can add a
 * key that signs licenses.
 *
 * While `keys` is empty, MyBooks asks nobody for a license key: no trial
 * starts, nothing is read-only, no notice shows, and nothing is stored.
 *
 * To turn licensing on in a release, all in this file:
 *  1. add the production signing key's public half to `keys`;
 *  2. add the signed list of cancelled keys to `revocations`, if there is one;
 *  3. check `build`: a new major version needs its own number and date.
 */

import type { Build } from './vmf/index.js';

export interface Shipped {
  /** Who may sign a license key: its name (`kid`) and its public key, as base64url. */
  keys: Readonly<Record<string, string>>;
  /** The signed list of cancelled license keys (`VMFR1`), as text. */
  revocations: string | null;
  build: Build;
}

export const SHIPPED_LICENSING: Shipped = {
  keys: {},
  revocations: null,
  // Versions 0.x count as version 1. The date is its first release (v0.1.1).
  build: { major: 1, major_released_on: '2026-04-07' },
};
