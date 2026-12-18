// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// The sign-in's browser binding (login CSRF): the state on the start
// redirect, its cookie hash, and reading it back from a Cookie header.

import { describe, expect, it } from 'vitest';
import { STATE_COOKIE, readCookie, stateHash, stateOfRedirect } from './extension.js';

describe('single sign-on state binding', () => {
  it('reads the state off the redirect to the identity provider', () => {
    expect(stateOfRedirect('https://idp/authorize?client_id=x&state=abc123&nonce=n')).toBe('abc123');
    expect(stateOfRedirect('/mybooks/login')).toBeNull();
    expect(stateOfRedirect(undefined)).toBeNull();
  });

  it('hashes the state (the cookie never holds it) and finds the cookie among others', () => {
    const h = stateHash('abc123');
    expect(h).not.toContain('abc123');
    expect(h).toMatch(/^[\w-]{43}$/);
    expect(stateHash('abc123')).toBe(h);
    expect(stateHash('abc124')).not.toBe(h);
    expect(readCookie(`kb_refresh=r; ${STATE_COOKIE}=${h}; other=1`, STATE_COOKIE)).toBe(h);
    expect(readCookie(`x${STATE_COOKIE}=nope`, STATE_COOKIE)).toBeNull();
    expect(readCookie(undefined, STATE_COOKIE)).toBeNull();
  });
});
