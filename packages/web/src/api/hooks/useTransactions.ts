// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type {
  TransactionActivityResponse,
  Transaction, TransactionFilters, RelatedTransactionsResult,
  BulkUpdateTransactionsInput, BulkUpdateTransactionsResult,
} from '@kis-books/shared';
import { apiClient } from '../client';
import { todayLocalISO } from '../../utils/date';
import { activeCompanyId, publishTbChange } from '../../features/tb/workpaperShared';

export function useTransactions(filters?: TransactionFilters) {
  const params = new URLSearchParams();
  if (filters?.txnType) params.set('txnType', filters.txnType);
  if (filters?.status) params.set('status', filters.status);
  if (filters?.contactId) {
    const v = Array.isArray(filters.contactId) ? filters.contactId.join(',') : filters.contactId;
    if (v) params.set('contactId', v);
  }
  if (filters?.accountId) params.set('accountId', filters.accountId);
  // Backend supports a header-level tag filter (any line carries the tag);
  // it was previously dropped here so the Tag dropdown did nothing.
  if (filters?.tagId) params.set('tagId', filters.tagId);
  if (filters?.source) params.set('source', filters.source);
  if (filters?.basis) params.set('basis', filters.basis);
  if (filters?.startDate) params.set('startDate', filters.startDate);
  if (filters?.endDate) params.set('endDate', filters.endDate);
  if (filters?.search) params.set('search', filters.search);
  if (filters?.sortBy) params.set('sortBy', filters.sortBy);
  if (filters?.sortDir) params.set('sortDir', filters.sortDir);
  if (filters?.limit) params.set('limit', String(filters.limit));
  if (filters?.offset) params.set('offset', String(filters.offset));

  const qs = params.toString();
  return useQuery({
    queryKey: ['transactions', filters],
    queryFn: () => apiClient<{
      data: Transaction[];
      total: number;
      // Grand totals across the whole filtered set (void excluded). `amount`
      // for the single column; debit/credit when filtered by an account.
      totals?: { amount: string; debit: string; credit: string };
    }>(`/transactions${qs ? `?${qs}` : ''}`),
  });
}

export function useTransaction(id: string) {
  return useQuery({
    queryKey: ['transactions', id],
    queryFn: () => apiClient<{ transaction: Transaction }>(`/transactions/${id}`),
    enabled: !!id,
  });
}

// Payments applied to a bill, bills a payment paid, and the invoice-side
// equivalents. Keyed under ['transactions'] so posting a payment refreshes it.
export function useRelatedTransactions(id: string) {
  return useQuery({
    queryKey: ['transactions', id, 'related'],
    queryFn: () => apiClient<RelatedTransactionsResult>(`/transactions/${id}/related`),
    enabled: !!id,
  });
}

// Activity card: everything recorded about the transaction, oldest first.
// Keyed under ['transactions', id] so any transaction mutation refreshes it.
export function useTransactionActivity(id: string) {
  return useQuery({
    queryKey: ['transactions', id, 'activity'],
    queryFn: () => apiClient<TransactionActivityResponse>(`/transactions/${id}/activity`),
    enabled: !!id,
  });
}

export function useCreateTransaction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Record<string, unknown>) =>
      apiClient<{ transaction: Transaction }>('/transactions', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      // TB popout fast path (TB module 6B.3): GL changed in this browser.
      publishTbChange(activeCompanyId());
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
    },
  });
}

export function useUpdateTransaction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...input }: Record<string, unknown> & { id: string }) =>
      apiClient<{ transaction: Transaction }>(`/transactions/${id}`, {
        method: 'PUT',
        body: JSON.stringify(input),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      // TB popout fast path (TB module 6B.3): GL changed in this browser.
      publishTbChange(activeCompanyId());
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
    },
  });
}

export function useVoidTransaction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      apiClient(`/transactions/${id}/void`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      // TB popout fast path (TB module 6B.3): GL changed in this browser.
      publishTbChange(activeCompanyId());
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      // Voiding a bill-payment check here reopens the bills and vendor
      // credits it settled (server-side), so the A/P screens must refetch
      // rather than keep showing them paid.
      queryClient.invalidateQueries({ queryKey: ['bills'] });
      queryClient.invalidateQueries({ queryKey: ['vendor-credits'] });
      queryClient.invalidateQueries({ queryKey: ['bill-payments'] });
      queryClient.invalidateQueries({ queryKey: ['print-queue'] });
    },
  });
}

export function useDuplicateTransaction() {
  const queryClient = useQueryClient();
  return useMutation({
    // The copy is dated with the user's local day (the server's default is the UTC day).
    mutationFn: (id: string) =>
      apiClient<{ transaction: Transaction }>(`/transactions/${id}/duplicate`, {
        method: 'POST', body: JSON.stringify({ txnDate: todayLocalISO() }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      // An invoice copy is a real invoice: the invoice list shows it.
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
    },
  });
}

export function useBulkUpdateTransactions() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: BulkUpdateTransactionsInput) =>
      apiClient<BulkUpdateTransactionsResult>('/transactions/bulk-update', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => {
      // Category moves change denormalised account balances; invalidate both.
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      // TB popout fast path (TB module 6B.3): GL changed in this browser.
      publishTbChange(activeCompanyId());
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
    },
  });
}
