// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Printed checks, sending them back to the print queue, and the list of
// spoiled check numbers (Printed Checks page). All over routes the server
// already had: GET /checks, POST /checks/requeue, GET /checks/spoiled.

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../client';

export interface PrintedCheckRow {
  id: string;
  txnDate: string;
  amount: string | null;
  status: string;
  checkNumber: number | string | null;
  printStatus: string | null;
  payeeNameOnCheck: string | null;
  contactName: string | null;
  printedAt: string | null;
  printBatchId: string | null;
  bankAccountId: string | null;
}

export interface PrintedChecksFilters {
  bankAccountId: string;
  startDate?: string;
  endDate?: string;
  limit: number;
  offset: number;
}

export function usePrintedChecks(filters: PrintedChecksFilters) {
  const params = new URLSearchParams({ print_status: 'printed', bank_account_id: filters.bankAccountId });
  if (filters.startDate) params.set('start_date', filters.startDate);
  if (filters.endDate) params.set('end_date', filters.endDate);
  params.set('limit', String(filters.limit));
  params.set('offset', String(filters.offset));
  return useQuery({
    queryKey: ['checks', 'printed', filters],
    queryFn: () => apiClient<{ data: PrintedCheckRow[]; total: number }>(`/checks?${params.toString()}`),
    enabled: !!filters.bankAccountId,
  });
}

export interface SpoiledCheckNumber {
  checkNumber: number;
  checkId: string;
  bankAccountId: string;
  reason: 'requeue' | 'reprint' | 'edit_reprint';
  spoiledAt: string;
  spoiledBy: string | null;
  spoiledByName: string | null;
  txnDate: string | null;
}

export function useSpoiledCheckNumbers(bankAccountId: string) {
  return useQuery({
    queryKey: ['checks', 'spoiled', bankAccountId],
    queryFn: () => apiClient<{ data: SpoiledCheckNumber[] }>(`/checks/spoiled?bank_account_id=${encodeURIComponent(bankAccountId)}`),
    enabled: !!bankAccountId,
  });
}

export interface RequeueResult {
  checks: Array<{ id: string; spoiledCheckNumber: number | null; bankAccountId: string | null }>;
  skipped: Array<{ id: string; reason: 'void' | 'deleted' }>;
}

/** Send printed checks back to the print queue. Nothing is voided; each old number is recorded as spoiled. */
export function useRequeueChecks() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (checkIds: string[]) =>
      apiClient<RequeueResult>('/checks/requeue', { method: 'POST', body: JSON.stringify({ checkIds }) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['checks'] });
      queryClient.invalidateQueries({ queryKey: ['print-queue'] });
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
    },
  });
}
