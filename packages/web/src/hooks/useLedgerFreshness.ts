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
import { useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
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
 * When the response to this tab's most recent successful mutation arrived.
 * Set by the app QueryClient's MutationCache onSuccess (App.tsx), which runs
 * the moment a mutationFn resolves — before the mutation's own onSuccess
 * starts its invalidations. Module-level because the app has one QueryClient.
 */
let lastOwnWriteResponseAt: number | null = null;

/** MutationCache `onSuccess` hook: record that one of our own writes just landed. */
export function noteOwnMutationResponse(): void {
  lastOwnWriteResponseAt = Date.now();
}

/**
 * What to invalidate when the stamp moved.
 *
 * Only ledger-derived queries (see ledgerQueryScope): identity and config
 * cannot change because of a ledger write.
 *
 * `ownWriteResponseAt` is set when a write from THIS tab got its response
 * since the previous stamp reading. The server commits before it responds,
 * so any query whose latest fetch STARTED at or after that response already
 * reads the post-write ledger — in practice those are exactly the refetches
 * the mutation's own onSuccess just started. Those are skipped, which avoids
 * fetching them twice. Everything else is invalidated: queries fetched
 * earlier, fetches still in flight from before the write (they are
 * restarted), and queries never seen fetching. With overlapping writes the
 * latest response wins, so an earlier write's refresh cannot hide a later one.
 */
export function shouldInvalidateOnStampChange(
  queryKey: QueryKey,
  ownWriteResponseAt: number | null,
  lastFetchStartedAt: number | undefined,
): boolean {
  if (!isLedgerDerivedQueryKey(queryKey)) return false;
  if (ownWriteResponseAt == null || lastFetchStartedAt == null) return true;
  return lastFetchStartedAt < ownWriteResponseAt;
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
  // When each query's latest fetch started, by query hash (see
  // shouldInvalidateOnStampChange).
  const fetchStartedAt = useRef(new Map<string, number>());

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

  // Cache listeners run synchronously with the dispatch, so these times are
  // exact.
  useEffect(() => {
    const starts = fetchStartedAt.current;
    return queryClient.getQueryCache().subscribe((event) => {
      if (event.type === 'updated' && event.action.type === 'fetch') {
        starts.set(event.query.queryHash, Date.now());
      } else if (event.type === 'removed') {
        starts.delete(event.query.queryHash);
      }
    });
  }, [queryClient]);

  // When this tab's own mutation succeeds, read the stamp straight away, so
  // the stamp change is seen while the mutation's own refetches are fresh
  // and the window in which another tab's write could coincide with ours is
  // milliseconds rather than a whole poll interval.
  useEffect(() => {
    return queryClient.getMutationCache().subscribe((event) => {
      if (event.type !== 'updated' || event.action.type !== 'success') return;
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

    const own = lastOwnWriteResponseAt;
    const ownSincePrev = own != null && own >= prev.readAt ? own : null;
    seen.current = { companyId, stamp, readAt: dataUpdatedAt };
    const starts = fetchStartedAt.current;
    // Only ACTIVE queries actually refetch, so this costs the handful of
    // queries on the screen in front of the user, and only when the books
    // really moved.
    void queryClient.invalidateQueries({
      predicate: (q) => shouldInvalidateOnStampChange(q.queryKey, ownSincePrev, starts.get(q.queryHash)),
    });
  }, [stamp, dataUpdatedAt, activeCompanyId, queryClient]);
}
