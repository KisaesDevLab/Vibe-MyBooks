// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Bill page: a void bill shows only VOID, owes nothing and offers no Pay
// Bill; a refused void is explained in the box, which stays open.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent } from '@testing-library/react';
import { renderRoute } from '../../test-utils';
import { apMocks, contactsMocks, accountsMocks, companyMocks, tagsMocks, transactionsMocks } from '../../test-mocks';

const { state, voidMutate } = vi.hoisted(() => ({
  state: { bill: null as Record<string, unknown> | null, voidError: null as Error | null },
  voidMutate: vi.fn(),
}));

vi.mock('../../api/hooks/useAp', () => ({
  ...apMocks(),
  useBill: () => ({ data: { bill: state.bill }, isLoading: false, isError: false, refetch: vi.fn() }),
  useVoidBill: () => ({ mutate: voidMutate, isPending: false, isError: !!state.voidError, error: state.voidError, reset: vi.fn() }),
}));
vi.mock('../../api/hooks/useContacts', () => contactsMocks());
vi.mock('../../api/hooks/useAccounts', () => accountsMocks());
vi.mock('../../api/hooks/useCompany', () => companyMocks());
vi.mock('../../api/hooks/useTags', () => tagsMocks());
vi.mock('../../api/hooks/useTransactions', () => transactionsMocks());
vi.mock('../attachments/AttachmentPanel', () => ({ AttachmentPanel: () => null }));
vi.mock('../transactions/RelatedTransactionsCard', () => ({ RelatedTransactionsCard: () => null }));
vi.mock('../transactions/TransactionReportButton', () => ({ TransactionReportButton: () => null }));

import { BillDetailPage } from './BillDetailPage';

const bill = (extra: Record<string, unknown>) => ({
  id: 'b1', txnNumber: 'BILL-7', txnType: 'bill', txnDate: '2026-11-03', dueDate: '2026-12-03', status: 'posted', contactId: 'v1',
  contactName: 'Spire', memo: null, paymentTerms: 'net_30', total: '250.0000', amountPaid: '0', creditsApplied: '0',
  balanceDue: '250.0000', billStatus: 'unpaid', vendorInvoiceNumber: 'A-1', lines: [], ...extra,
});

const show = () => renderRoute(<BillDetailPage />, { route: '/bills/b1', path: '/bills/:id' });

beforeEach(() => { state.bill = bill({}); state.voidError = null; voidMutate.mockReset(); });

describe('BillDetailPage', () => {
  it('an open bill shows its status and offers Edit, Void and Pay Bill', () => {
    show();
    expect(screen.getByText('UNPAID')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Void' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pay Bill' })).toBeInTheDocument();
  });

  it('a void bill shows only VOID, a zero balance and no Pay Bill', () => {
    state.bill = bill({ status: 'void' });
    show();
    expect(screen.getByText('VOID')).toBeInTheDocument();
    expect(screen.queryByText('UNPAID')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Pay Bill' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Void' })).toBeNull();
    expect(screen.getByText('Balance Due').parentElement!.textContent).toContain('$0.00');
  });

  it('a paid bill offers no Pay Bill', () => {
    state.bill = bill({ billStatus: 'paid', balanceDue: '0.0000', amountPaid: '250.0000' });
    show();
    expect(screen.queryByRole('button', { name: 'Pay Bill' })).toBeNull();
  });

  it('a refused void is explained in the box', () => {
    state.voidError = new Error('This bill has payments applied. Void the payments first.');
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Void' }));
    fireEvent.change(screen.getByPlaceholderText('Reason for voiding'), { target: { value: 'entered twice' } });
    fireEvent.click(screen.getByRole('button', { name: 'Void Bill' }));
    expect(voidMutate).toHaveBeenCalledWith({ id: 'b1', reason: 'entered twice' }, expect.anything());
    expect(screen.getByRole('alert')).toHaveTextContent('This bill has payments applied. Void the payments first.');
    expect(screen.getByRole('button', { name: 'Void Bill' })).toBeInTheDocument();
  });
});
