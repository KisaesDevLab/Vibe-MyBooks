// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import type { RelatedTransactionsResult, Transaction, TransactionActivityEvent } from '@kis-books/shared';
import { renderRoute } from '../../test-utils';
import { transactionsMocks } from '../../test-mocks';

const state: { txn: Partial<Transaction> | null; related: RelatedTransactionsResult; activity: TransactionActivityEvent[] } = {
  txn: null,
  related: { related: [], truncated: false },
  activity: [],
};

vi.mock('../../api/hooks/useTransactions', () => ({
  ...transactionsMocks(),
  useTransaction: () => ({ data: state.txn ? { transaction: state.txn } : undefined, isLoading: false, isError: false, refetch: vi.fn() }),
  useRelatedTransactions: () => ({ data: state.related, isLoading: false, isError: false, refetch: vi.fn() }),
  useTransactionActivity: () => ({ data: { events: state.activity }, isLoading: false, isError: false, refetch: vi.fn() }),
}));
vi.mock('../../providers/CompanyProvider', () => ({
  useCompanyContext: () => ({ activeCompanyId: 'company-1', activeCompanyName: 'Test Co', companies: [] }),
}));
vi.mock('../../api/hooks/usePortalQuestions', () => ({
  useCreateQuestion: () => ({ mutate: vi.fn(), isPending: false }),
}));
// AttachmentPanel has its own tests; here it would only add network noise.
vi.mock('../attachments/AttachmentPanel', () => ({
  AttachmentPanel: ({ attachableType }: { attachableType: string }) => <div data-testid="attachments">{attachableType}</div>,
}));

// The Tax Estimator card has its own tests (features/tax-estimator/register); here only its placement.
vi.mock('../tax-estimator/register/NonRecurringFlagCard', () => ({
  NonRecurringFlagCard: ({ transactionId }: { transactionId: string }) => <div data-testid="te-nonrecurring">{transactionId}</div>,
}));

import { TransactionDetail } from './TransactionDetail';

const base: Partial<Transaction> = {
  id: '11111111-1111-4111-8111-111111111111', tenantId: 't', status: 'posted', txnDate: '2026-09-10',
  taxAmount: '0', amountPaid: '0', lines: [],
};

const render = () => renderRoute(<TransactionDetail />, { route: `/transactions/${base.id}`, path: '/transactions/:id' });

beforeEach(() => {
  state.txn = null;
  state.related = { related: [], truncated: false };
  state.activity = [];
});
afterEach(() => vi.unstubAllGlobals());

describe('TransactionDetail', () => {
  it('offers Duplicate on an ordinary entry but not on a customer payment', () => {
    state.txn = { ...base, txnType: 'expense', total: '10.00' };
    const first = render();
    expect(screen.getByRole('button', { name: /duplicate/i })).toBeInTheDocument();
    first.unmount();
    state.txn = { ...base, txnType: 'customer_payment', total: '10.00' };
    render();
    expect(screen.queryByRole('button', { name: /duplicate/i })).toBeNull();
  });

  it('does not offer Duplicate on an AJE (the server refuses it; Adjusting Entries has its own)', () => {
    state.txn = { ...base, txnType: 'aje', total: '10.00' };
    render();
    expect(screen.queryByRole('button', { name: /duplicate/i })).toBeNull();
  });

  it.each(['credit_memo', 'customer_refund', 'bill', 'vendor_credit', 'bill_payment'] as const)(
    'does not offer Duplicate on a %s (entered on its own screen; the server refuses a copy)',
    (txnType) => {
      state.txn = { ...base, txnType, total: '10.00' };
      render();
      expect(screen.queryByRole('button', { name: /duplicate/i })).toBeNull();
    },
  );

  it('hosts the Tax Estimator non-recurring card for the transaction', () => {
    state.txn = { ...base, txnType: 'journal_entry', total: '10.00' };
    render();
    expect(screen.getByTestId('te-nonrecurring')).toHaveTextContent(base.id!);
  });

  it('shows a bill with its vendor, vendor invoice number and bill status', () => {
    state.txn = {
      ...base, txnType: 'bill', txnNumber: 'BILL-00012', contactName: 'Spire', vendorInvoiceNumber: '4394722222',
      dueDate: '2026-09-28', billStatus: 'paid', total: '68.9500', balanceDue: '0',
    };
    render();
    // Was "bill #BILL-00012": the label map had no entry for bills.
    expect(screen.getByRole('heading', { name: 'Bill #BILL-00012' })).toBeInTheDocument();
    expect(screen.getByText('Vendor:')).toBeInTheDocument();
    expect(screen.getByText('Spire')).toBeInTheDocument();
    expect(screen.getByText('Vendor invoice #:')).toBeInTheDocument();
    expect(screen.getByText('4394722222')).toBeInTheDocument();
    expect(screen.getByText('paid')).toBeInTheDocument();
  });

  it('shows a check with its payee, check number and the memo printed on it', () => {
    state.txn = {
      ...base, txnType: 'expense', contactName: 'City Water', total: '40.00',
      checkNumber: 1042, printStatus: 'printed', printedMemo: 'Acct 00-4471-A',
    };
    render();
    expect(screen.getByRole('heading', { name: 'Check #1042' })).toBeInTheDocument();
    expect(screen.getByText('Payee:')).toBeInTheDocument();
    expect(screen.getByText('Check #:')).toBeInTheDocument();
    expect(screen.getByText('Payment method:')).toBeInTheDocument();
    expect(screen.getByText('Acct 00-4471-A')).toBeInTheDocument();
  });

  it('shows a bill payment with method, reference, bank account and the bill it paid', () => {
    state.txn = {
      ...base, txnType: 'bill_payment', contactName: 'Spire', total: '68.95', paymentMethod: 'ach', referenceNumber: 'ACH-7781',
      bankAccounts: [{ accountId: 'a', name: 'Cash in Bank - Operating', accountNumber: '1060', side: 'from' }],
    };
    state.related = {
      truncated: false,
      related: [{
        id: '22222222-2222-4222-8222-222222222222', txnType: 'bill', txnNumber: 'BILL-00012', txnDate: '2026-09-10', status: 'posted',
        contactName: 'Spire', total: '68.95', relation: 'paid_bill', appliedAmount: '68.95', checkNumber: null,
        paymentMethod: null, referenceNumber: null, vendorInvoiceNumber: '4394722222', attachmentCount: 1,
      }],
    };
    render();
    expect(screen.getByText('ACH')).toBeInTheDocument();
    expect(screen.getByText('ACH-7781')).toBeInTheDocument();
    expect(screen.getByText('Cash in Bank - Operating (1060)')).toBeInTheDocument();
    const link = screen.getByRole('link', { name: 'Bill #BILL-00012' });
    expect(link).toHaveAttribute('href', '/bills/22222222-2222-4222-8222-222222222222');
    expect(screen.getByText('Bill paid')).toBeInTheDocument();
  });

  it("looks for an AJE's attachments where they are stored", () => {
    state.txn = { ...base, txnType: 'aje', ajeNumber: 3 };
    render();
    expect(screen.getByTestId('attachments')).toHaveTextContent('journal_entry');
  });

  it('reports a failed Transaction Report instead of leaving a blank tab open', async () => {
    state.txn = { ...base, txnType: 'bill', txnNumber: 'BILL-1' };
    const tab = { document: { title: '' }, location: { href: '' }, close: vi.fn() };
    vi.stubGlobal('open', vi.fn(() => tab));
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false, status: 500, json: async () => ({ error: { message: 'Chromium failed to start' } }),
    }));
    render();
    fireEvent.click(screen.getByRole('button', { name: /^Transaction Report$/ }));
    await waitFor(() => expect(screen.getByText('Chromium failed to start')).toBeInTheDocument());
    expect(tab.close).toHaveBeenCalled();
  });

  it('shows the activity log at the bottom, oldest first, with who did each step', () => {
    state.txn = { ...base, txnType: 'expense', total: '8.7500' };
    state.activity = [
      { at: '2026-07-07T21:27:00.000Z', kind: 'imported', title: 'Imported from a bank file', detail: '“SLACK”', actor: null },
      { at: '2026-07-07T21:37:00.000Z', kind: 'created', title: 'Posted from the bank feed', detail: '$8.75', actor: 'Kurt Krueger' },
      { at: '2026-09-29T20:44:00.000Z', kind: 'reviewed', title: 'Marked reviewed in Close Review', detail: null, actor: 'Jane Doe' },
    ];
    render();
    expect(screen.getByRole('heading', { name: 'Activity' })).toBeInTheDocument();
    const items = screen.getAllByRole('listitem').map((li) => li.textContent ?? '');
    const log = items.filter((t) => /Imported from a bank file|Posted from the bank feed|Marked reviewed/.test(t));
    expect(log[0]).toContain('Imported from a bank file');
    expect(log[0]).toContain('Automatic');
    expect(log[1]).toContain('by Kurt Krueger');
    expect(log[2]).toContain('by Jane Doe');
  });

  it('collapses a long history to the newest entries', () => {
    state.txn = { ...base, txnType: 'expense', total: '1.0000' };
    state.activity = Array.from({ length: 11 }, (_, i) => ({
      at: new Date(Date.UTC(2026, 0, i + 1)).toISOString(), kind: 'edited' as const, title: `Edit ${i + 1}`, detail: null, actor: 'A',
    }));
    render();
    expect(screen.queryByText('Edit 1')).not.toBeInTheDocument();
    expect(screen.getByText('Edit 11')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show 3 earlier entries' }));
    expect(screen.getByText('Edit 1')).toBeInTheDocument();
  });

  it('says so when nothing is recorded', () => {
    state.txn = { ...base, txnType: 'expense', total: '1.0000' };
    render();
    expect(screen.getByText('No activity recorded for this transaction.')).toBeInTheDocument();
  });
});
