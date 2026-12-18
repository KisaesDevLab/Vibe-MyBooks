// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Which cached queries hold data the books can change.
//
// Two places refresh "the data on screen" in bulk: useLedgerFreshness (when
// the server's ledger stamp moves) and the header RefreshButton. Both used to
// invalidate EVERY query, which also refetched identity and configuration
// (the signed-in user, feature flags, firms, company settings, permissions…)
// that a ledger write can never change. Those are mounted on every screen, so
// every ledger change in any tab cost a burst of pointless requests.
//
// This is an EXCLUSION list on purpose. A query missing from it is still
// refreshed — the cost of a mistake is one wasted request. An inclusion list
// would fail the other way: a forgotten prefix leaves balances stale, which in
// a bookkeeping app is the worse failure.
//
// Entries are key PREFIXES matched segment by segment, so a mixed top-level
// namespace (practice, company…) can exclude just its config branches.

import type { QueryKey } from '@tanstack/react-query';

export const NON_LEDGER_QUERY_PREFIXES: readonly (readonly string[])[] = [
  // The freshness watcher itself (a feedback loop otherwise).
  ['ledger-version'],
  // Identity, sessions, sign-in methods.
  ['me'],
  ['auth'],
  ['auth-methods'],
  ['passkeys'],
  ['tfa'],
  ['api-keys'],
  ['oauth'],
  ['check-signatures'],
  // Feature flags, branding, firms and company-level configuration.
  ['feature-flags'],
  ['branding-public'],
  ['firms'],
  ['firm-invites'],
  ['company'],
  ['company-users'],
  ['tenant-settings'],
  ['tenant-creation-eligibility'],
  ['practice', 'settings'],
  ['practice', 'portal', 'settings'],
  ['check-settings'],
  ['invoice-template'],
  ['saved-filters'],
  ['report-catalog'],
  ['detail-types'],
  ['coa-template-options'],
  // Infrastructure: storage, backups, networking.
  ['storage'],
  ['storage-config'],
  ['storage-migration'],
  ['backup'],
  ['remote-backup'],
  ['tailscale'],
  // AI configuration and the assistant, help articles, screen share.
  ['ai'],
  ['chat'],
  ['knowledge'],
  ['share'],
  // Tax reference tables (rates, state rules), not client books.
  ['tax-parameters'],
  ['tax-state-rules'],
  ['tax-param-ai-checks'],
];

function startsWith(key: QueryKey, prefix: readonly string[]): boolean {
  if (key.length < prefix.length) return false;
  return prefix.every((segment, i) => key[i] === segment);
}

/** True when a ledger write could change this query's data. */
export function isLedgerDerivedQueryKey(key: QueryKey): boolean {
  return !NON_LEDGER_QUERY_PREFIXES.some((prefix) => startsWith(key, prefix));
}
