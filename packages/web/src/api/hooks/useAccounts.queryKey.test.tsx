// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// useAccounts / useContacts key their list cache on the query string that is
// actually sent, so equivalent filter objects share one cache entry (and one
// request), and prefix invalidation on ['accounts'] / ['contacts'] still hits.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ReactNode } from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const { apiClient } = vi.hoisted(() => ({
  apiClient: vi.fn(async () => ({ data: [], total: 0 })),
}));
vi.mock('../client', () => ({ apiClient, API_BASE: '/api/v1', APP_BASE: '/' }));

import { useAccounts } from './useAccounts';
import { useContacts } from './useContacts';

function wrapperFor(qc: QueryClient) {
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
}

describe('accounts/contacts list query keys', () => {
  beforeEach(() => apiClient.mockClear());

  it('equivalent account filters share one cache entry', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 60_000 } } });
    const wrapper = wrapperFor(qc);
    const a = renderHook(() => useAccounts({ accountType: ['asset'], search: '' }), { wrapper });
    const b = renderHook(() => useAccounts({ search: undefined, accountType: 'asset' }), { wrapper });
    await waitFor(() => expect(a.result.current.isSuccess && b.result.current.isSuccess).toBe(true));
    expect(apiClient).toHaveBeenCalledTimes(1);
    expect(apiClient).toHaveBeenCalledWith('/accounts?accountType=asset');

    renderHook(() => useAccounts(), { wrapper });
    renderHook(() => useAccounts({}), { wrapper });
    await waitFor(() => expect(apiClient).toHaveBeenCalledTimes(2));

    // Prefix invalidation still reaches (and refetches) both list entries.
    await qc.invalidateQueries({ queryKey: ['accounts'] });
    expect(apiClient).toHaveBeenCalledTimes(4);
  });

  it('equivalent contact filters share one cache entry', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 60_000 } } });
    const wrapper = wrapperFor(qc);
    renderHook(() => useContacts({ contactType: 'vendor', isActive: true }), { wrapper });
    renderHook(() => useContacts({ isActive: true, search: '', contactType: 'vendor' }), { wrapper });
    await waitFor(() => expect(apiClient).toHaveBeenCalledTimes(1));
  });
});
