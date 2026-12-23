// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Pay Bills:
//   - "Credit Card" pays from a credit card account (it used to send the
//     bank account, so a card payment took money out of the bank on the
//     books); the bank choice comes back when the method is switched back;
//   - a credit keeps the bill chosen under "Apply To Bill" (it used to snap
//     back to the vendor's first selected bill).

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, within } from '@testing-library/react';
import { renderRoute } from '../../test-utils';
import { apMocks, accountsMocks, companyMocks, passthroughQuery } from '../../test-mocks';

const { state } = vi.hoisted(() => ({ state: { accounts: [] as Array<Record<string, unknown>>, canPrintChecks: true } }));
vi.mock('../../api/hooks/usePermissions', () => ({
  usePermissions: () => ({ can: (resource: string) => resource !== 'checks' || state.canPrintChecks, ready: true }),
}));

const navigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => navigate };
});

const mutate = vi.fn((_input: unknown, opts?: { onSuccess?: (r: unknown) => void }) => {
  opts?.onSuccess?.({ payments: [{ id: 'p1' }] });
});

vi.mock('../../api/hooks/useAp', () => ({
  ...apMocks(),
  usePayableBills: passthroughQuery({
    bills: [
      { id: 'b1', contactId: 'v1', contactName: 'Acme Supply', txnNumber: 'BILL-1', balanceDue: '125.0000', total: '125.0000' },
      { id: 'b2', contactId: 'v1', contactName: 'Acme Supply', txnNumber: 'BILL-2', balanceDue: '80.0000', total: '80.0000' },
    ],
    credits: [{ id: 'c1', contactId: 'v1', contactName: 'Acme Supply', txnNumber: 'VC-1', txnDate: '2026-11-01', balanceDue: '30.0000', total: '30.0000' }],
  }),
  usePayBills: () => ({ mutate, isPending: false }),
}));
vi.mock('../../api/hooks/useAccounts', () => ({
  ...accountsMocks(),
  useAccounts: () => ({ data: { data: state.accounts, total: state.accounts.length }, isLoading: false, isError: false }),
}));
vi.mock('../../api/hooks/useCompany', () => companyMocks());
vi.mock('../../api/hooks/useChecks', () => ({
  useCheckSettings: passthroughQuery({ settings: { defaultBankAccountId: 'bank-1' } }),
}));
// The account box shows its label, value and filter, and picks 'card-1'.
vi.mock('../../components/forms/AccountSelector', () => ({
  AccountSelector: ({ label, value, onChange, detailTypeFilter, accountTypeFilter }: {
    label?: string; value: string; onChange: (id: string) => void; detailTypeFilter?: string; accountTypeFilter?: string;
  }) => (
    <div data-testid="account-box" data-label={label} data-value={value} data-detail={detailTypeFilter ?? ''} data-type={accountTypeFilter ?? ''}>
      <button type="button" onClick={() => onChange('card-1')}>pick in {label}</button>
    </div>
  ),
}));

import { PayBillsPage } from './PayBillsPage';

const box = () => screen.getAllByTestId('account-box')[0]!;
const methodSelect = () => screen.getByDisplayValue(/Check \(Print Later\)|Credit Card/) as HTMLSelectElement;

beforeEach(() => {
  mutate.mockClear();
  navigate.mockClear();
  state.canPrintChecks = true;
  state.accounts = [
    { id: 'bank-1', name: 'Checking', accountType: 'asset', detailType: 'bank' },
    { id: 'card-1', name: 'Visa 4417', accountType: 'liability', detailType: 'credit_card' },
  ];
});

describe('Pay Bills by credit card', () => {
  it('asks for a credit card account and pays from it, not from the bank', () => {
    renderRoute(<PayBillsPage />, { route: '/pay-bills', path: '/pay-bills' });
    expect(box().dataset['label']).toBe('Pay From');
    expect(box().dataset['value']).toBe('bank-1');

    fireEvent.change(methodSelect(), { target: { value: 'credit_card' } });
    expect(box().dataset['label']).toBe('Credit card account');
    expect(box().dataset['detail']).toBe('credit_card');
    // The bank default does not land in the card box.
    expect(box().dataset['value']).toBe('');
    expect(screen.getByText('Records the payment against the card. It does not charge the card.')).toBeInTheDocument();
    expect(screen.queryByText(/No credit card account yet/)).toBeNull();

    // No card chosen: nothing is sent.
    fireEvent.click(screen.getAllByRole('checkbox')[0]!);
    expect(screen.getByRole('button', { name: 'Pay Selected' })).toBeDisabled();
    expect(mutate).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'pick in Credit card account' }));
    fireEvent.click(screen.getByRole('button', { name: 'Pay Selected' }));
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(mutate.mock.calls[0]![0]).toMatchObject({ method: 'credit_card', printLater: false, bankAccountId: 'card-1' });
  });

  it('switching back to a bank method restores the bank account', () => {
    renderRoute(<PayBillsPage />, { route: '/pay-bills', path: '/pay-bills' });
    fireEvent.change(methodSelect(), { target: { value: 'credit_card' } });
    fireEvent.click(screen.getByRole('button', { name: 'pick in Credit card account' }));
    fireEvent.change(methodSelect(), { target: { value: 'ach' } });
    expect(box().dataset['label']).toBe('Pay From');
    expect(box().dataset['value']).toBe('bank-1');
    fireEvent.click(screen.getAllByRole('checkbox')[0]!);
    fireEvent.click(screen.getByRole('button', { name: 'Pay Selected' }));
    expect(mutate.mock.calls[0]![0]).toMatchObject({ method: 'ach', bankAccountId: 'bank-1' });
  });

  it('says so when the company has no credit card account', () => {
    state.accounts = [{ id: 'bank-1', name: 'Checking', accountType: 'asset', detailType: 'bank' }];
    renderRoute(<PayBillsPage />, { route: '/pay-bills', path: '/pay-bills' });
    fireEvent.change(methodSelect(), { target: { value: 'credit_card' } });
    expect(screen.getByText(/No credit card account yet/)).toBeInTheDocument();
  });
});

describe('Pay Bills: after a print-later check', () => {
  const payByCheck = () => {
    renderRoute(<PayBillsPage />, { route: '/pay-bills', path: '/pay-bills' });
    fireEvent.click(screen.getAllByRole('checkbox')[0]!);
    fireEvent.click(screen.getByRole('button', { name: 'Pay Selected' }));
  };

  it('goes to Print Checks when the member may print', () => {
    payByCheck();
    expect(navigate).toHaveBeenCalledWith('/checks/print');
  });

  it('a member who may not print checks gets a confirmation and Bills instead', () => {
    state.canPrintChecks = false;
    payByCheck();
    expect(navigate).toHaveBeenCalledWith('/bills');
    expect(screen.getByText('Payment recorded. The checks are waiting in the print queue.')).toBeInTheDocument();
  });
});

describe('Pay Bills: a credit keeps its "Apply To Bill" choice', () => {
  it('stays on the chosen bill, and moves only when that bill is unticked', () => {
    renderRoute(<PayBillsPage />, { route: '/pay-bills', path: '/pay-bills' });
    const billRow = (n: string) => screen.getAllByText(n)[0]!.closest('tr')!;
    fireEvent.click(within(billRow('BILL-1')).getByRole('checkbox'));
    fireEvent.click(within(billRow('BILL-2')).getByRole('checkbox'));
    const creditRow = () => screen.getByText('VC-1').closest('tr')!;
    fireEvent.click(within(creditRow()).getByRole('checkbox'));
    const applyTo = () => within(creditRow()).getByRole('combobox') as HTMLSelectElement;
    expect(applyTo().value).toBe('b1');

    fireEvent.change(applyTo(), { target: { value: 'b2' } });
    expect(applyTo().value).toBe('b2');
    // Any later change to the bills used to snap it back to BILL-1.
    fireEvent.change(within(billRow('BILL-1')).getAllByRole('textbox')[0]!, { target: { value: '100.00' } });
    expect(applyTo().value).toBe('b2');

    fireEvent.click(screen.getByRole('button', { name: 'Pay Selected' }));
    expect(mutate.mock.calls[0]![0]).toMatchObject({ credits: [{ creditId: 'c1', billId: 'b2', amount: '30.00' }] });

    // Unticking the chosen bill moves the credit to the one still selected.
    fireEvent.click(within(billRow('BILL-2')).getByRole('checkbox'));
    expect(applyTo().value).toBe('b1');
  });
});
