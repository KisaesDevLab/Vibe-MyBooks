// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { ReceivePaymentInput, PendingDepositItem, Transaction } from '@kis-books/shared';
import { apiClient } from '../client';

export function useReceivePayment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ReceivePaymentInput) =>
      apiClient<{ transaction: Transaction }>('/payments/receive', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['accounts'] });
      queryClient.invalidateQueries({ queryKey: ['payments'] });
      queryClient.invalidateQueries({ queryKey: ['pending-deposits'] });
    },
  });
}

export interface OpenInvoice {
  id: string;
  invoiceNumber: string;
  txnDate: string;
  dueDate: string | null;
  total: string;
  amountPaid: string;
  balanceDue: string;
  /** The stored balance (4 places); sent back as expectedBalanceDue so a stale screen is refused. */
  balanceDueExact?: string;
}

/** A customer's open credit: an overpayment / unapplied payment, or a credit memo. */
export interface CustomerCredit {
  sourceId: string;
  kind: 'payment' | 'credit_memo';
  date: string;
  number: string | null;
  total: string;
  remaining: string;
  intendedInvoiceId?: string;
}

export function useCustomerCredits(customerId: string) {
  return useQuery({
    queryKey: ['payments', 'credits', customerId],
    queryFn: () => apiClient<{ data: CustomerCredit[]; total: number }>(`/payments/credits?customerId=${encodeURIComponent(customerId)}`),
    enabled: !!customerId,
  });
}

export interface ApplyCreditInput {
  credit: Pick<CustomerCredit, 'sourceId' | 'kind'>;
  date: string;
  applications: Array<{ invoiceId: string; amount: string; expectedBalanceDue?: string }>;
}

/**
 * Apply a customer's credit to invoices: POST /payments/:id/apply for a
 * payment's credit, POST /credit-memos/:id/apply for a credit memo. No money
 * moves; the credit and the invoices' balances go down.
 */
export function useApplyCredit() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ credit, date, applications }: ApplyCreditInput) =>
      apiClient<{ applied?: unknown; remaining?: string }>(
        `${credit.kind === 'credit_memo' ? '/credit-memos' : '/payments'}/${credit.sourceId}/apply`,
        { method: 'POST', body: JSON.stringify({ date, applications }) },
      ),
    // Awaited, so the caller sees the fresh open invoices and credits when the mutation settles.
    onSuccess: async () => {
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      await queryClient.invalidateQueries({ queryKey: ['payments'] });
    },
  });
}

export function useOpenInvoices(customerId: string) {
  return useQuery({
    queryKey: ['payments', 'open-invoices', customerId],
    queryFn: () => apiClient<{ invoices: OpenInvoice[] }>(`/payments/open-invoices/${customerId}`),
    enabled: !!customerId,
  });
}

export function usePaymentsForInvoice(invoiceId: string) {
  return useQuery({
    queryKey: ['payments', 'for-invoice', invoiceId],
    queryFn: () => apiClient<{ payments: Transaction[] }>(`/payments/for-invoice/${invoiceId}`),
    enabled: !!invoiceId,
  });
}

export function usePendingDeposits() {
  return useQuery({
    queryKey: ['pending-deposits'],
    queryFn: () => apiClient<{ paymentsClearingBalance: number; items: PendingDepositItem[] }>('/payments/pending-deposits'),
  });
}
