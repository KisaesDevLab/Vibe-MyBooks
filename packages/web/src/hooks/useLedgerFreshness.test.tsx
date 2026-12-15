// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// useLedgerFreshness:
//   - a stamp change from elsewhere refetches ledger queries on screen,
//     but not identity/config (['me'], ['feature-flags'])
//   - after this tab's own mutation, the queries that mutation already
//     refetched are not fetched a second time; other ledger queries are
//   - overlapping own writes: a refresh caused by the first cannot hide the
//     second

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, waitFor, act } from '@testing-library/react';
import { MutationCache, QueryClient, QueryClientProvider, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

const { ledger } = vi.hoisted(() => ({ ledger: { stamp: 1 } }));

vi.mock('../api/client', () => ({
  apiClient: vi.fn(async () => ({ stamp: ledger.stamp })),
}));
vi.mock('../providers/CompanyProvider', () => ({
  useOptionalCompanyContext: () => ({ activeCompanyId: 'c1' }),
}));

import { noteOwnMutationResponse, useLedgerFreshness } from './useLedgerFreshness';

const fetchers = {
  transactions: vi.fn(async () => 'txns'),
  // Reports reflect the ledger: they return the stamp current at read time.
  reports: vi.fn(async () => ledger.stamp),
  me: vi.fn(async () => 'me'),
  flags: vi.fn(async () => 'flags'),
};

let postTxn: (() => Promise<void>) | null = null;
let postSlow: ((gate: Promise<void>) => Promise<void>) | null = null;

function Harness() {
  useLedgerFreshness();
  const qc = useQueryClient();
  useQuery({ queryKey: ['transactions', { limit: 50 }], queryFn: fetchers.transactions });
  useQuery({ queryKey: ['reports', 'pnl'], queryFn: fetchers.reports });
  useQuery({ queryKey: ['me'], queryFn: fetchers.me });
  useQuery({ queryKey: ['feature-flags'], queryFn: fetchers.flags });
  const m = useMutation({
    mutationFn: async () => {
      ledger.stamp += 1; // the server bumps the stamp when the write commits
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['transactions'] }),
  });
  postTxn = () => m.mutateAsync();
  // A write whose commit waits on `gate`, so two can overlap.
  const slow = useMutation({
    mutationFn: async (gate: Promise<void>) => {
      await gate;
      ledger.stamp += 1;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['transactions'] }),
  });
  postSlow = (gate) => slow.mutateAsync(gate);
  return null;
}

function setup() {
  const queryClient = new QueryClient({
    // As in App.tsx.
    mutationCache: new MutationCache({ onSuccess: noteOwnMutationResponse }),
    defaultOptions: { queries: { retry: false, staleTime: 0 }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <Harness />
    </QueryClientProvider>,
  );
  return queryClient;
}

const calls = () => ({
  transactions: fetchers.transactions.mock.calls.length,
  reports: fetchers.reports.mock.calls.length,
  me: fetchers.me.mock.calls.length,
  flags: fetchers.flags.mock.calls.length,
});

describe('useLedgerFreshness', () => {
  beforeEach(() => {
    ledger.stamp = 1;
    Object.values(fetchers).forEach((f) => f.mockClear());
  });

  it('refetches ledger queries, not identity/config, when another tab moves the stamp', async () => {
    const qc = setup();
    await waitFor(() => expect(calls()).toEqual({ transactions: 1, reports: 1, me: 1, flags: 1 }));
    await waitFor(() => expect(qc.getQueryData(['ledger-version', 'c1'])).toEqual({ stamp: 1 }));

    ledger.stamp = 2; // someone else wrote
    await act(() => qc.refetchQueries({ queryKey: ['ledger-version'] }));

    await waitFor(() => expect(calls()).toEqual({ transactions: 2, reports: 2, me: 1, flags: 1 }));
  });

  it("does not refetch again what this tab's own mutation already refreshed", async () => {
    const qc = setup();
    await waitFor(() => expect(calls()).toEqual({ transactions: 1, reports: 1, me: 1, flags: 1 }));
    await waitFor(() => expect(qc.getQueryData(['ledger-version', 'c1'])).toEqual({ stamp: 1 }));

    await act(async () => {
      await postTxn!();
    });
    // The hook reads the stamp right after the mutation and sees it moved.
    await waitFor(() => expect(qc.getQueryData(['ledger-version', 'c1'])).toEqual({ stamp: 2 }));
    // reports was not touched by the mutation, so the stamp change refreshes it.
    await waitFor(() => expect(calls().reports).toBe(2));
    // transactions: initial + the mutation's own invalidation, no third fetch.
    await new Promise((r) => setTimeout(r, 50));
    expect(calls()).toEqual({ transactions: 2, reports: 2, me: 1, flags: 1 });
  });

  it('overlapping own writes still leave every ledger query current', async () => {
    const qc = setup();
    await waitFor(() => expect(qc.getQueryData(['ledger-version', 'c1'])).toEqual({ stamp: 1 }));
    await waitFor(() => expect(qc.getQueryData(['reports', 'pnl'])).toBe(1));

    let open1!: () => void;
    let open2!: () => void;
    const gate1 = new Promise<void>((r) => (open1 = r));
    const gate2 = new Promise<void>((r) => (open2 = r));
    let p1!: Promise<void>;
    let p2!: Promise<void>;
    act(() => {
      p1 = postSlow!(gate1);
    });
    await new Promise((r) => setTimeout(r, 5));
    act(() => {
      p2 = postSlow!(gate2);
    });
    await new Promise((r) => setTimeout(r, 5));

    // First write commits; the stamp moves and reports refresh to it.
    await act(async () => {
      open1();
      await p1;
    });
    await waitFor(() => expect(qc.getQueryData(['reports', 'pnl'])).toBe(2));
    await new Promise((r) => setTimeout(r, 5));

    // Second write (submitted before that refresh) commits afterwards.
    await act(async () => {
      open2();
      await p2;
    });
    await waitFor(() => expect(qc.getQueryData(['ledger-version', 'c1'])).toEqual({ stamp: 3 }));
    await waitFor(() => expect(qc.getQueryData(['reports', 'pnl'])).toBe(3));
  });
});
