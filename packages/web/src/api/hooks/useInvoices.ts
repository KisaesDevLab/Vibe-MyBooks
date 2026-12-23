// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { Transaction, CreateInvoiceInput, RecordPaymentInput, TransactionFilters } from '@kis-books/shared';
import { apiClient } from '../client';
import { todayLocalISO } from '../../utils/date';

export function useInvoices(filters?: TransactionFilters) {
  const params = new URLSearchParams();
  if (filters?.status) params.set('status', filters.status);
  if (filters?.contactId) {
    const v = Array.isArray(filters.contactId) ? filters.contactId.join(',') : filters.contactId;
    if (v) params.set('contactId', v);
  }
  if (filters?.invoiceStatus && filters.invoiceStatus.length > 0) params.set('invoiceStatus', filters.invoiceStatus.join(','));
  if (filters?.sortBy) params.set('sortBy', filters.sortBy);
  if (filters?.sortDir) params.set('sortDir', filters.sortDir);
  if (filters?.startDate) params.set('startDate', filters.startDate);
  if (filters?.endDate) params.set('endDate', filters.endDate);
  // ADR 0XX §5.2 — pass the header-level tag filter to the list endpoint.
  if (filters?.tagId) params.set('tagId', filters.tagId);
  if (filters?.search) params.set('search', filters.search);
  if (filters?.limit) params.set('limit', String(filters.limit));
  if (filters?.offset) params.set('offset', String(filters.offset));

  const qs = params.toString();
  return useQuery({
    queryKey: ['invoices', filters],
    queryFn: () => apiClient<{ data: Transaction[]; total: number }>(`/invoices${qs ? `?${qs}` : ''}`),
  });
}

export function useInvoice(id: string) {
  return useQuery({
    queryKey: ['invoices', id],
    queryFn: () => apiClient<{ invoice: Transaction }>(`/invoices/${id}`),
    enabled: !!id,
  });
}

export function useCreateInvoice() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateInvoiceInput) =>
      apiClient<{ invoice: Transaction }>('/invoices', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
    },
  });
}

export interface EmailInvoiceInput {
  id: string;
  to: string[];
  subject: string;
  body: string;
  pdfFileName: string;
  pdfBase64: string;
  /** One key per attempt: a repeat of the same request sends nothing more. */
  idempotencyKey?: string;
}

/**
 * Emails the invoice with its PDF attached (POST /invoices/:id/email). The
 * server marks a draft as sent only when the mail server accepts the
 * message; with no mail server it answers 400 SMTP_NOT_CONFIGURED and the
 * invoice is left as it was.
 */
export function useEmailInvoice() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, idempotencyKey, ...message }: EmailInvoiceInput) =>
      apiClient<{ invoice: Transaction }>(`/invoices/${id}/email`, {
        method: 'POST',
        body: JSON.stringify(message),
        ...(idempotencyKey ? { headers: { 'Idempotency-Key': idempotencyKey } } : {}),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['invoices'] }),
  });
}

export function useRecordPayment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ invoiceId, ...input }: { invoiceId: string } & RecordPaymentInput) =>
      apiClient(`/invoices/${invoiceId}/payment`, { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
    },
  });
}

export function useVoidInvoice() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      apiClient(`/invoices/${id}/void`, { method: 'POST', body: JSON.stringify({ reason }) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
    },
  });
}

export function useDuplicateInvoice() {
  const queryClient = useQueryClient();
  return useMutation({
    // The copy is dated with the user's local day (the server's default is the UTC day).
    mutationFn: (id: string) => apiClient<{ invoice: Transaction }>(`/invoices/${id}/duplicate`, {
      method: 'POST', body: JSON.stringify({ txnDate: todayLocalISO() }),
    }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['invoices'] }),
  });
}
