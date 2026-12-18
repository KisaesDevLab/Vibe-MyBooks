// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { Account, CreateAccountInput, UpdateAccountInput, AccountFilters, BulkUpdateAccountsInput } from '@kis-books/shared';
import { apiClient, API_BASE } from '../client';

export function useAccounts(filters?: AccountFilters) {
  const params = new URLSearchParams();
  if (filters?.accountType) {
    const t = Array.isArray(filters.accountType) ? filters.accountType.join(',') : filters.accountType;
    if (t) params.set('accountType', t);
  }
  if (filters?.isActive !== undefined) params.set('isActive', String(filters.isActive));
  if (filters?.search) params.set('search', filters.search);
  if (filters?.sortBy) params.set('sortBy', filters.sortBy);
  if (filters?.sortDir) params.set('sortDir', filters.sortDir);
  if (filters?.limit) params.set('limit', String(filters.limit));
  if (filters?.offset) params.set('offset', String(filters.offset));

  const qs = params.toString();
  return useQuery({
    // Keyed on the query string actually sent, not the filters object, so
    // equivalent calls (no filters vs {}, '' vs undefined search, an
    // accountType array vs the same comma list…) share one cache entry.
    // 'list' keeps this clear of ['accounts', id] and of the bare ['accounts']
    // key; prefix invalidation on ['accounts'] still covers it.
    queryKey: ['accounts', 'list', qs],
    queryFn: () => apiClient<{ data: Account[]; total: number }>(`/accounts${qs ? `?${qs}` : ''}`),
  });
}

export function useAccount(id: string) {
  return useQuery({
    queryKey: ['accounts', id],
    queryFn: () => apiClient<{ account: Account }>(`/accounts/${id}`),
    enabled: !!id,
  });
}

export function useCreateAccount() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateAccountInput) =>
      apiClient<{ account: Account }>('/accounts', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['accounts'] }),
  });
}

export function useUpdateAccount() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...input }: UpdateAccountInput & { id: string }) =>
      apiClient<{ account: Account }>(`/accounts/${id}`, {
        method: 'PUT',
        body: JSON.stringify(input),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['accounts'] }),
  });
}

export function useBulkUpdateAccounts() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: BulkUpdateAccountsInput) =>
      apiClient<{ updated: number; accounts: Account[] }>('/accounts/bulk', {
        method: 'PUT',
        body: JSON.stringify(input),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['accounts'] }),
  });
}

export function useDeactivateAccount() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiClient<{ account: Account }>(`/accounts/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['accounts'] }),
  });
}

export function useMergeAccounts() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { sourceId: string; targetId: string }) =>
      apiClient('/accounts/merge', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['accounts'] }),
  });
}

export function useExportAccounts() {
  return useMutation({
    mutationFn: async () => {
      const res = await fetch(`${API_BASE}/accounts/export`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('accessToken')}` },
      });
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'chart-of-accounts.csv';
      a.click();
      URL.revokeObjectURL(url);
    },
  });
}

export interface ImportAccountsResult {
  imported: number;
  updated: number;
  skipped: Array<{ row: number; accountNumber: string | null; name: string; reason: string }>;
}

export function useImportAccounts() {
  const queryClient = useQueryClient();
  return useMutation<ImportAccountsResult, Error, {
    accounts: Array<{ name: string; accountNumber?: string; accountType: string; detailType?: string }>;
    updateExisting?: boolean;
  }>({
    mutationFn: (payload) =>
      apiClient('/accounts/import', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['accounts'] }),
  });
}
