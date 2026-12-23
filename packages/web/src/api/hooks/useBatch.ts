// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import type { BatchPayload } from '../../features/transactions/batchPayload';
import { apiClient, API_BASE } from '../client';

// A row as parse-csv returns it (amounts are exact decimal strings).
interface BatchRow {
  rowNumber: number;
  date?: string;
  refNo?: string;
  contactName?: string;
  accountName?: string;
  memo?: string;
  amount?: number | string;
  debit?: number | string;
  credit?: number | string;
  description?: string;
  dueDate?: string;
  invoiceNo?: string;
}

interface ValidationResult {
  validCount: number;
  invalidCount: number;
  rows: Array<{
    rowNumber: number;
    status: 'valid' | 'invalid' | 'warning';
    resolvedContactId: string | null;
    resolvedAccountId: string | null;
    errors: Array<{ field: string; message: string; code?: string }>;
    newContact?: { displayName: string; contactType: string };
  }>;
}

interface SaveResult {
  savedCount: number;
  skippedCount?: number;
  createdContacts: Array<{ displayName: string; id: string }>;
  transactions: Array<{ id: string; txnNumber: string | null; rowNumber: number }>;
}

// Both request shapes (features/transactions/batchPayload.ts): the grouped
// one for the types the server saves in one transaction, the single-type
// one for invoices, bills, credit memos and customer payments.
export function useValidateBatch() {
  return useMutation({
    mutationFn: (input: BatchPayload) =>
      apiClient<ValidationResult>('/batch/validate', { method: 'POST', body: JSON.stringify(input) }),
  });
}

function invalidateAfterBatch(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: ['transactions'] });
  qc.invalidateQueries({ queryKey: ['accounts'] });
  qc.invalidateQueries({ queryKey: ['register'] });
  qc.invalidateQueries({ queryKey: ['invoices'] });
}

export function useSaveBatch() {
  const qc = useQueryClient();
  return useMutation({
    // idempotencyKey: grouped shape only (the server refuses it on the
    // single-type shape). A repeat of the same request with the same key
    // saves nothing more.
    mutationFn: ({ payload, idempotencyKey }: { payload: BatchPayload; idempotencyKey?: string }) =>
      apiClient<SaveResult>('/batch/save', {
        method: 'POST',
        body: JSON.stringify(payload),
        ...(idempotencyKey ? { headers: { 'Idempotency-Key': idempotencyKey } } : {}),
      }),
    onSuccess: () => invalidateAfterBatch(qc),
    // A single-type save can fail part way with some rows already saved.
    onError: () => invalidateAfterBatch(qc),
  });
}

// Suggest the category account to prefill when a contact is picked on a
// batch line. GET, but exposed as a mutation so it can be fired
// imperatively on selection (contact default → last-used category).
export function useSuggestAccountForContact() {
  return useMutation({
    mutationFn: (contactId: string) =>
      apiClient<{ accountId: string | null; source: 'default' | 'recent' | null }>(
        `/batch/suggest-account?contact_id=${encodeURIComponent(contactId)}`,
      ),
  });
}

export function useParseCsv() {
  return useMutation({
    mutationFn: async (input: { file: File; txnType: string }) => {
      const formData = new FormData();
      formData.append('file', input.file);
      formData.append('txn_type', input.txnType);
      const res = await fetch(`${API_BASE}/batch/parse-csv`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${localStorage.getItem('accessToken')}` },
        body: formData,
      });
      if (!res.ok) throw new Error('Parse failed');
      return res.json() as Promise<{ rows: BatchRow[]; count: number }>;
    },
  });
}
