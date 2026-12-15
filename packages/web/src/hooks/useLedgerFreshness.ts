// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Keeps open screens honest without polling the screens themselves.
//
// The problem this solves: a list left sitting open never refetched, so
// anything written elsewhere — another user posting, an approval in a second
// tab, the bank sync running in the worker — stayed invisible until the page
// was reloaded. Nothing caches at the HTTP layer, so a reload was the only
// thing that cleared it.
//
// The naive fix is to poll every list. That is exactly the lag we do not want:
// re-running a transaction query every few seconds costs real work whether or
// not anything changed. Instead this polls ONE integer.
//
// `gl_version_stamps` is bumped by database triggers on journal_lines and on
// the balance-relevant columns of transactions (migration 0144), so the number
// moves for every ledger write in the system including ones no browser can
// see. Reading it is a two-row indexed lookup. We refetch the real data only
// when the number actually moves.

import { useEffect, useRef } from 'react';
import { useQuery, useQueryClient, type Query } from '@tanstack/react-query';
import { apiClient } from '../api/client';
import { isLedgerDerivedQueryKey } from '../api/ledgerQueryScope';
import { useOptionalCompanyContext } from '../providers/CompanyProvider';

/**
 * How often to ask "did anything change?". The request is trivial, so this is
 * about how quickly a change should surface, not about cost. React Query
 * pauses the interval while the window is not focused (refetchIntervalInBackground
 * defaults to false), so a backgrounded tab costs nothing at all.
 */
const CHECK_MS = 20_000;

/**
 * What to invalidate when the stamp moved.
 *
 * Only ledger-derived queries (see ledgerQueryScope): identity and config
 * cannot change because of a ledger write.
 *
 * `ownMutationSubmittedAt` is set when a mutation in THIS tab succeeded since
 * the previous stamp reading. That mutation's own onSuccess already
 * invalidated (and refetched) what it touched, so refetching those again is a
 * wasted round trip. Skip any query whose data arrived after the mutation was
 * submitted, or that is fetching right now (the mutation's refetch): that data
 * already reflects the write. Everything older is still invalidated, so a write
 * from another tab in the same window — or a ledger query the mutation did not
 * think to invalidate — still refreshes.
 */
export function shouldInvalidateOnStampChange(
  query: Pick<Query, 'queryKey' | 'state'>,
  ownMutationSubmittedAt: number | null,
): boolean {
  if (!isLedgerDerivedQueryKey(query.queryKey)) return false;
  if (ownMutationSubmittedAt == null) return true;
  if (query.state.fetchStatus === 'fetching') return false;
  return query.state.dataUpdatedAt < ownMutationSubmittedAt;
}

export function useLedgerFreshness(): void {
  const queryClient = useQueryClient();
  // Optional on purpose: this hook rides along in the shell and must never
  // be the reason a tree fails to render.
  const activeCompanyId = useOptionalCompanyContext()?.activeCompanyId ?? null;

  // Last stamp we acted on, remembered per company so switching companies
  // does not read as "the ledger changed". `readAt` is when that reading
  // arrived, so we can tell whether an own mutation happened since.
  const seen = useRef<{ companyId: string | null; stamp: number; readAt: number } | null>(null);
  // The most recent mutation in this tab that succeeded: when it was
  // submitted (data newer than that may already include it) and when its
  // success landed (to tell whether it happened since the last reading).
  const lastOwnMutation = useRef<{ submittedAt: number; succeededAt: number } | null>(null);

  const { data, dataUpdatedAt } = useQuery({
    queryKey: ['ledger-version', activeCompanyId],
    queryFn: () => apiClient<{ stamp: number }>('/ledger-version'),
    refetchInterval: CHECK_MS,
    // Always ask the server; a cached answer defeats the whole point.
    staleTime: 0,
    // A blip here must never surface as an error to the user: the worst case
    // is the old behaviour, where a screen goes stale until it remounts.
    retry: false,
    refetchOnWindowFocus: true,
  });

  // When this tab's own mutation succeeds, read the stamp straight away.
  // The stamp then moves while the mutation's own refetches are still in
  // flight (or just done), so shouldInvalidateOnStampChange can skip them,
  // and the window in which another tab's write could hide behind ours is a
  // few milliseconds rather than a whole poll interval.
  useEffect(() => {
    return queryClient.getMutationCache().subscribe((event) => {
      if (event.type !== 'updated' || event.action.type !== 'success') return;
      lastOwnMutation.current = {
        submittedAt: event.mutation.state.submittedAt,
        succeededAt: Date.now(),
      };
      void queryClient.refetchQueries({ queryKey: ['ledger-version'], type: 'active' });
    });
  }, [queryClient]);

  const stamp = data?.stamp;

  useEffect(() => {
    if (stamp == null) return;
    const companyId = activeCompanyId ?? null;
    const prev = seen.current;

    // First reading for this company establishes the baseline. Invalidating
    // here would fire a pointless refetch storm on every page load.
    if (!prev || prev.companyId !== companyId) {
      seen.current = { companyId, stamp, readAt: dataUpdatedAt };
      return;
    }
    if (prev.stamp === stamp) {
      seen.current = { companyId, stamp, readAt: dataUpdatedAt };
      return;
    }

    const own = lastOwnMutation.current;
    const ownSincePrev = own != null && own.succeededAt >= prev.readAt ? own.submittedAt : null;
    seen.current = { companyId, stamp, readAt: dataUpdatedAt };
    // Only ACTIVE queries actually refetch, so this costs the handful of
    // queries on the screen in front of the user, and only when the books
    // really moved. cancelRefetch: false lets a refetch already in flight
    // finish instead of being restarted.
    void queryClient.invalidateQueries(
      { predicate: (q) => shouldInvalidateOnStampChange(q, ownSincePrev) },
      { cancelRefetch: false },
    );
  }, [stamp, dataUpdatedAt, activeCompanyId, queryClient]);
}
