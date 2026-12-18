// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { describe, it, expect } from 'vitest';
import { isLedgerDerivedQueryKey } from './ledgerQueryScope';

describe('isLedgerDerivedQueryKey', () => {
  it.each([
    [['transactions', { limit: 50 }]],
    [['reports', 'profit-loss', '2026-01-01']],
    [['accounts', 'list', 'isActive=true']],
    [['bank-feed', 'items']],
    [['dashboard', 'tax-estimates']],
    [['register', 'acct-1']],
    [['tb', 'assignments']],
    [['practice', 'close-review', 'findings']],
    // Unknown keys are refreshed: a missed exclusion costs one request,
    // a missed inclusion would leave books stale.
    [['widgets']],
    [['admin', 'tenants', 't1', 'retained-earnings']],
  ])('treats %j as ledger-derived', (key) => {
    expect(isLedgerDerivedQueryKey(key)).toBe(true);
  });

  it.each([
    [['ledger-version', 'c1']],
    [['me']],
    [['auth', 'me']],
    [['feature-flags']],
    [['firms']],
    [['firms', 'f1', 'tenants']],
    [['company']],
    [['company', 'settings']],
    [['company', 'users', 'u1', 'permissions']],
    [['practice', 'settings']],
    [['practice', 'portal', 'settings', 'company', 'c1']],
    [['branding-public']],
    [['tailscale', 'status']],
    [['ai', 'config']],
  ])('excludes identity/config key %j', (key) => {
    expect(isLedgerDerivedQueryKey(key)).toBe(false);
  });

  it('matches whole segments, not string prefixes', () => {
    expect(isLedgerDerivedQueryKey(['company-users'])).toBe(false); // listed itself
    expect(isLedgerDerivedQueryKey(['me-and-more'])).toBe(true);
    expect(isLedgerDerivedQueryKey(['practice', 'portal', 'contacts'])).toBe(true);
  });
});
