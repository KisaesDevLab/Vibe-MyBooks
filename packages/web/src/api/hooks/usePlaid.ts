// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { PlaidItem, PlaidAccount, PlaidItemActivity } from '@kis-books/shared';
import { apiClient } from '../client';

export function usePlaidItems() {
  return useQuery({
    queryKey: ['plaid', 'items'],
    queryFn: () => apiClient<{ items: PlaidItem[] }>('/plaid/items'),
  });
}

export function usePlaidItemDetail(itemId: string) {
  return useQuery({
    queryKey: ['plaid', 'items', itemId],
    queryFn: () => apiClient<{ item: PlaidItem; accounts: PlaidAccount[] }>(`/plaid/items/${itemId}`),
    enabled: !!itemId,
  });
}

export function useCreateLinkToken() {
  return useMutation({
    mutationFn: () => apiClient<{ linkToken: string }>('/plaid/link-token', { method: 'POST' }),
  });
}

export interface ExchangeTokenInput {
  publicToken: string;
  institutionId?: string;
  institutionName?: string;
  accounts?: Array<{ id: string; name?: string; type?: string; subtype?: string; mask?: string }>;
  linkSessionId?: string;
  forceNew?: boolean;
}

export interface ExchangeTokenResult {
  item: PlaidItem;
  isExisting?: boolean;
  accounts?: PlaidAccount[];
  // True when one of the linked accounts is already connected under another
  // tenant on this system (name-hidden, privacy-safe). A warning, not a block.
  connectedElsewhere?: boolean;
}

export function useExchangeToken() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: ExchangeTokenInput) =>
      apiClient<ExchangeTokenResult>('/plaid/exchange', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['plaid'] }),
  });
}

export interface PlaidInstitutionCheckResult {
  exists: boolean;
  existingItemId?: string;
  accountCount?: number;
  hiddenCount?: number;
}

export function useCheckInstitution() {
  return useMutation({
    mutationFn: (institutionId: string) =>
      apiClient<PlaidInstitutionCheckResult>(`/plaid/check-institution?institutionId=${institutionId}`),
  });
}

// Tier 1: Unmap company from item
export function useUnmapCompany() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ itemId, deletePendingItems }: { itemId: string; deletePendingItems?: boolean }) =>
      apiClient(`/plaid/items/${itemId}/unmap-company`, { method: 'POST', body: JSON.stringify({ deletePendingItems }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['plaid'] }),
  });
}

// Tier 2: Delete entire connection
export function useRemovePlaidItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ itemId, deletePendingItems }: { itemId: string; deletePendingItems?: boolean }) =>
      // Query-string param: DELETE bodies are unreliable through proxies, and
      // the API reads deletePendingItems (the old deleteFeedItems body key was
      // silently ignored — opted-in pending feed items were never deleted).
      apiClient(`/plaid/items/${itemId}?deletePendingItems=${deletePendingItems ? 'true' : 'false'}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['plaid'] }),
  });
}

// Two-step mapping: assign account to company + COA + sync date
export function useAssignPlaidAccount() {
  const qc = useQueryClient();
  return useMutation({
    // No tenantId: the server maps into the client the user is signed in to
    // (it takes the tenant from the session only, on purpose).
    mutationFn: ({ accountId, coaAccountId, syncStartDate }: {
      accountId: string; coaAccountId: string; syncStartDate?: string | null;
    }) => apiClient(`/plaid/accounts/${accountId}/assign`, {
      method: 'POST',
      body: JSON.stringify({ coaAccountId, syncStartDate }),
    }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['plaid'] }),
  });
}

export function useUnmapPlaidAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (accountId: string) => apiClient(`/plaid/accounts/${accountId}/unmap`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['plaid'] }),
  });
}

export function useRemapPlaidAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ accountId, coaAccountId }: { accountId: string; coaAccountId: string }) =>
      apiClient(`/plaid/accounts/${accountId}/remap`, { method: 'PUT', body: JSON.stringify({ coaAccountId }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['plaid'] }),
  });
}

export function useUpdateSyncDate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ accountId, syncStartDate }: { accountId: string; syncStartDate: string | null }) =>
      apiClient(`/plaid/accounts/${accountId}/sync-date`, { method: 'PUT', body: JSON.stringify({ syncStartDate }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['plaid'] }),
  });
}

export function useTogglePlaidSync() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ accountId, enabled }: { accountId: string; enabled: boolean }) =>
      apiClient(`/plaid/accounts/${accountId}/sync-toggle`, { method: 'PUT', body: JSON.stringify({ enabled }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['plaid'] }),
  });
}

export interface PlaidAccountSuggestion {
  coaAccountId: string;
  coaAccountNumber?: string | null;
  coaAccountName: string;
  confidence: string;
}

export function usePlaidAccountSuggestions(accountId: string) {
  return useQuery({
    queryKey: ['plaid', 'suggestions', accountId],
    queryFn: () => apiClient<{ suggestions: PlaidAccountSuggestion[] }>(`/plaid/accounts/${accountId}/suggestions`),
    enabled: !!accountId,
  });
}

export interface PlaidSyncResult {
  added: number;
  modified: number;
  removed: number;
  /** Transactions dated before the mapping's sync start date — the
   *  cursor advanced past them, so only Full re-import recovers them. */
  skippedByStartDate?: number;
  /** True when Plaid accepted an on-demand institution refresh. */
  refreshRequested?: boolean;
  /** True when another sync ran within the last 30s and this one deferred. */
  skipped?: boolean;
}

export function useSyncPlaidItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (itemId: string) => apiClient<PlaidSyncResult>(`/plaid/items/${itemId}/sync`, { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['plaid'] });
      // New feed items may have landed — refresh the bank feed too.
      qc.invalidateQueries({ queryKey: ['bank-feed'] });
    },
  });
}

// Full re-import: resets the Plaid cursor and replays all history. Used
// to recover transactions deleted locally (a normal sync won't re-fetch
// already-delivered transactions). Invalidates the bank feed too.
export function useResyncPlaidItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (itemId: string) =>
      apiClient<{ added: number; modified: number; removed: number }>(`/plaid/items/${itemId}/resync`, { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['plaid'] });
      qc.invalidateQueries({ queryKey: ['bank-feed'] });
    },
  });
}

export function useCreateUpdateLinkToken() {
  return useMutation({
    mutationFn: (itemId: string) => apiClient<{ linkToken: string }>('/plaid/link-token/update', { method: 'POST', body: JSON.stringify({ itemId }) }),
  });
}

// Email/SMS the client of record a public "fix your bank login" link
// (repair invite, Plaid Link update mode). Server infers the recipient
// from the item's invite trail unless one is provided.
export function useSendRepairInvite() {
  return useMutation({
    mutationFn: (args: { itemId: string; recipientName?: string; email?: string; phone?: string; message?: string }) => {
      const { itemId, ...body } = args;
      // `link`: only when nothing could be sent (see InviteDelivery in useBankConnectInvites).
      return apiClient<{ inviteId: string; channels: Array<'email' | 'sms'>; notConfigured?: Array<'email' | 'sms'>; recipientName: string; delivered?: boolean; link?: string }>(
        `/plaid/items/${itemId}/send-repair-invite`,
        { method: 'POST', body: JSON.stringify(body) },
      );
    },
  });
}

export function usePlaidActivity(itemId: string) {
  return useQuery({
    queryKey: ['plaid', 'activity', itemId],
    queryFn: () => apiClient<{ activity: PlaidItemActivity[] }>(`/plaid/items/${itemId}/activity`),
    enabled: !!itemId,
  });
}

// Keep backward compatibility aliases
export { useAssignPlaidAccount as useMapPlaidAccount };
