// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Void bills and vendor credits in the lists: shown with a Void badge and a
// zero balance (the server keeps their old status and balance), left out of
// the Unpaid / Partial / Paid / Overdue filters, and listed alone by "Void".

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, within } from '@testing-library/react';
import { renderRoute } from '../../test-utils';
import { apMocks, contactsMocks, accountsMocks, companyMocks, tagsMocks, aiMocks, paymentsMocks, transactionsMocks } from '../../test-mocks';

let lastFilters: Record<string, unknown> = {};
const bill = (extra: Record<string, unknown>) => ({
  id: 'b1', txnNumber: 'BILL-1', txnDate: '2026-09-01', dueDate: '2026-09-30', contactId: 'v1', contactName: 'Spire',
  vendorInvoiceNumber: 'A-1', paymentTerms: null, total: '10.00', amountPaid: '0', creditsApplied: '0', balanceDue: '10.00',
  billStatus: 'unpaid', memo: null, status: 'posted', createdAt: '2026-09-01T00:00:00Z', daysOverdue: 0, ...extra,
});
const credit = (extra: Record<string, unknown>) => ({
  id: 'c1', txnNumber: 'VC-1', txnDate: '2026-09-01', contactId: 'v1', contactName: 'Spire', total: '25.00', balanceDue: '25.00',
  memo: null, status: 'posted', ...extra,
});

vi.mock('../../api/hooks/useAp', () => ({
  ...apMocks(),
  useBills: (filters: Record<string, unknown>) => {
    lastFilters = filters;
    return {
      data: { data: [bill({}), bill({ id: 'b2', txnNumber: 'BILL-2', status: 'void', balanceDue: '77.00', daysOverdue: 12 })], total: 2 },
      isLoading: false, isError: false, refetch: vi.fn(),
    };
  },
  useVendorCredits: () => ({
    data: { data: [credit({}), credit({ id: 'c2', txnNumber: 'VC-2', status: 'void', balanceDue: '33.00' })], total: 2 },
    isLoading: false, isError: false, refetch: vi.fn(),
  }),
}));
vi.mock('../../api/hooks/useContacts', () => contactsMocks());
vi.mock('../../api/hooks/useAccounts', () => accountsMocks());
vi.mock('../../api/hooks/useCompany', () => companyMocks());
vi.mock('../../api/hooks/useTags', () => tagsMocks());
vi.mock('../../api/hooks/useAi', () => aiMocks());
vi.mock('../../api/hooks/usePayments', () => paymentsMocks());
vi.mock('../../api/hooks/useTransactions', () => transactionsMocks());

import { BillListPage } from './BillListPage';
import { VendorCreditListPage } from './VendorCreditListPage';

beforeEach(() => { sessionStorage.clear(); lastFilters = {}; });

describe('void bills in the Bills list', () => {
  it('a void bill shows a Void badge, a zero balance and no overdue days', () => {
    renderRoute(<BillListPage />);
    const row = screen.getByText('BILL-2').closest('tr')!;
    expect(within(row).getByText('Void')).toBeInTheDocument();
    expect(within(row).queryByText('Unpaid')).toBeNull();
    expect(within(row).queryByText('Overdue')).toBeNull();
    expect(within(row).getByText('$0.00')).toBeInTheDocument();
    expect(row.textContent).not.toContain('$77.00');
    expect(row.textContent).not.toContain('(12d)');
    // The open bill is untouched.
    expect(within(screen.getByText('BILL-1').closest('tr')!).getByText('Unpaid')).toBeInTheDocument();
  });

  it('no filter lists every bill; a payment status asks for posted bills only; Void lists void bills only', () => {
    renderRoute(<BillListPage />);
    expect(lastFilters['status']).toBeUndefined();
    const select = screen.getByLabelText('Status') as HTMLSelectElement;
    fireEvent.change(select, { target: { value: 'unpaid' } });
    expect(lastFilters).toMatchObject({ billStatus: ['unpaid'], status: ['posted'] });
    fireEvent.change(select, { target: { value: 'void' } });
    expect(lastFilters['billStatus']).toBeUndefined();
    expect(lastFilters['status']).toEqual(['void']);
    expect(select.value).toBe('void');
    fireEvent.change(select, { target: { value: '' } });
    expect(lastFilters['status']).toBeUndefined();
  });
});

describe('void credits in the Vendor Credits list', () => {
  it('a void credit shows a Void badge and nothing available', () => {
    renderRoute(<VendorCreditListPage />);
    const row = screen.getByText('VC-2').closest('tr')!;
    expect(within(row).getByText('Void')).toBeInTheDocument();
    expect(row.textContent).not.toContain('$33.00');
    expect(screen.getByText('VC-1').closest('tr')!.textContent).toContain('$25.00');
  });
});
