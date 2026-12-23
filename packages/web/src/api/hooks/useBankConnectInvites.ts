// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Staff-side hooks for bank connection invites (BANK_CONNECT_INVITES_V1):
// list/create/resend/revoke against the authenticated /plaid/invites
// endpoints. The client-facing public flow uses raw fetch against
// /api/bank-connect (see features/public/BankConnectPage.tsx).

import { keepPreviousData, useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../client';

export interface BankConnectInviteRow {
  id: string;
  kind: 'connect' | 'repair';
  autoSent: boolean;
  recipientName: string;
  recipientEmail: string | null;
  recipientPhone: string | null;
  status: 'sent' | 'viewed' | 'connected' | 'expired' | 'revoked';
  /** 'link': nothing could be sent; staff were given the link to pass on. */
  sentVia: 'email' | 'sms' | 'both' | 'link';
  sentAt: string;
  expiresAt: string;
  viewedAt: string | null;
  connectedAt: string | null;
  connectedPlaidItemId: string | null;
  connectionsCount: number;
  createdByName: string | null;
}

export interface CreateInviteInput {
  recipientName: string;
  email?: string;
  phone?: string;
  companyId?: string;
  message?: string;
}

/**
 * What the invite routes say about delivery. `channels` lists what really
 * went out. With no mail server / text provider for any channel the invite
 * is still created: `delivered` is false and `link` carries the client's
 * link, once, for staff to send by hand. `link` is absent in every other case.
 */
export interface InviteDelivery {
  channels: Array<'email' | 'sms'>;
  notConfigured?: Array<'email' | 'sms'>;
  delivered?: boolean;
  link?: string;
}

const KEY = ['bank-connect-invites'];

export type InviteStatusFilter = 'open' | 'connected' | 'expired' | 'revoked';
export type InviteKindFilter = 'connect' | 'repair';

export interface BankConnectInviteFilters {
  limit?: number;
  offset?: number;
  status?: InviteStatusFilter;
  kind?: InviteKindFilter;
  search?: string;
}

export function useBankConnectInvites(opts: BankConnectInviteFilters = {}) {
  const limit = opts.limit ?? 50;
  const offset = opts.offset ?? 0;
  const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  if (opts.status) params.set('status', opts.status);
  if (opts.kind) params.set('kind', opts.kind);
  const search = opts.search?.trim();
  if (search) params.set('search', search);
  return useQuery({
    queryKey: [...KEY, limit, offset, opts.status ?? '', opts.kind ?? '', search ?? ''],
    queryFn: () => apiClient<{ invites: BankConnectInviteRow[]; total: number }>(
      `/plaid/invites?${params.toString()}`,
    ),
    // Keep the rows on screen while a filter change refetches, so the
    // filter bar doesn't vanish and remount under the user's cursor.
    placeholderData: keepPreviousData,
  });
}

export function useCreateBankConnectInvite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateInviteInput) =>
      apiClient<{ inviteId: string } & InviteDelivery>(
        '/plaid/invites', { method: 'POST', body: JSON.stringify(input) },
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useResendBankConnectInvite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiClient<InviteDelivery>(`/plaid/invites/${id}/resend`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useRevokeBankConnectInvite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiClient<{ revoked: boolean }>(`/plaid/invites/${id}/revoke`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}
