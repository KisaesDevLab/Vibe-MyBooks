// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Transactions by Vendor and Check Register are about one vendor / one bank
// account. GenericReport shows the picker and runs the report only once one
// is chosen (it used to call the API with no id: a 500, "Something went
// wrong", and there was no way to choose one).

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { renderRoute } from '../../test-utils';
import { companyMocks, tagsMocks, companyProviderMocks } from '../../test-mocks';

vi.mock('../../api/hooks/useCompany', () => companyMocks());
vi.mock('../../api/hooks/useTags', () => tagsMocks());
vi.mock('../../providers/CompanyProvider', () => companyProviderMocks());
vi.mock('../../components/forms/ContactSelector', () => ({
  ContactSelector: ({ onChange, label }: { onChange: (id: string) => void; label?: string }) => (
    <button type="button" onClick={() => onChange('vendor-1')}>{`pick ${label}`}</button>
  ),
}));
vi.mock('../../components/forms/AccountSelector', () => ({
  AccountSelector: ({ onChange, label }: { onChange: (id: string) => void; label?: string }) => (
    <button type="button" onClick={() => onChange('bank-1')}>{`pick ${label}`}</button>
  ),
}));

const apiClientMock = vi.fn(async (_path: string) => ({ data: [{ id: 't1', txn_date: '2026-11-02', txn_type: 'expense', total: '25.00' }] }));
vi.mock('../../api/client', async () => {
  const actual = await vi.importActual<typeof import('../../api/client')>('../../api/client');
  return { ...actual, apiClient: (path: string) => apiClientMock(path) };
});

import { GenericReport } from './GenericReport';

const cols = [{ key: 'txn_date', label: 'Date' }, { key: 'total', label: 'Amount', align: 'right' as const, format: 'money' as const }];

beforeEach(() => { window.sessionStorage.clear(); apiClientMock.mockClear(); });

describe('GenericReport requires', () => {
  it('asks for a vendor and does not call the API until one is chosen', async () => {
    renderRoute(<GenericReport title="Transactions by Vendor" endpoint="transaction-list-by-vendor" columns={cols}
      requires={{ param: 'vendor_id', kind: 'vendor', label: 'Vendor' }} />);
    expect(screen.getByText('Choose a vendor to run this report.')).toBeTruthy();
    expect(apiClientMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'pick Vendor' }));
    await waitFor(() => expect(apiClientMock).toHaveBeenCalledTimes(1));
    expect(apiClientMock.mock.calls[0]![0]).toContain('vendor_id=vendor-1');
    expect(await screen.findByText('2026-11-02')).toBeTruthy();
  });

  it('asks for a bank account on the Check Register', async () => {
    renderRoute(<GenericReport title="Check Register" endpoint="check-register" columns={cols}
      requires={{ param: 'account_id', kind: 'bank', label: 'Bank Account' }} />);
    expect(screen.getByText('Choose a bank account to run this report.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'pick Bank Account' }));
    await waitFor(() => expect(apiClientMock).toHaveBeenCalledTimes(1));
    expect(apiClientMock.mock.calls[0]![0]).toContain('account_id=bank-1');
  });
});
