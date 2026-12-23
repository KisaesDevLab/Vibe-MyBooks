// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Printed Checks: ticked checks go back to the print queue (nothing voided,
// old numbers spoiled); a refusal is shown in the box; the spoiled numbers
// of the account are listed.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor, within } from '@testing-library/react';
import { renderRoute } from '../../test-utils';
import { checksMocks, accountsMocks, companyMocks, passthroughQuery } from '../../test-mocks';

const { state, requeueAsync } = vi.hoisted(() => ({
  state: { filters: null as Record<string, unknown> | null, rows: [] as Array<Record<string, unknown>>, spoiled: [] as Array<Record<string, unknown>> },
  requeueAsync: vi.fn(),
}));

vi.mock('../../api/hooks/usePrintedChecks', () => ({
  usePrintedChecks: (filters: Record<string, unknown>) => {
    state.filters = filters;
    return { data: filters['bankAccountId'] ? { data: state.rows, total: state.rows.length } : undefined, isLoading: false, isError: false, refetch: vi.fn() };
  },
  useSpoiledCheckNumbers: () => ({ data: { data: state.spoiled }, isLoading: false, isError: false, refetch: vi.fn() }),
  useRequeueChecks: () => ({ mutateAsync: requeueAsync, isPending: false }),
}));
vi.mock('../../api/hooks/useChecks', () => ({
  ...checksMocks(),
  useCheckSettings: passthroughQuery({ settings: { defaultBankAccountId: 'bank-1' } }),
}));
vi.mock('../../api/hooks/useAccounts', () => accountsMocks());
vi.mock('../../api/hooks/useCompany', () => companyMocks());
vi.mock('../../components/forms/AccountSelector', () => ({
  AccountSelector: ({ value }: { value: string }) => <div data-testid="bank">{value}</div>,
}));

import { PrintedChecksPage } from './PrintedChecksPage';

const check = (extra: Record<string, unknown>) => ({
  id: 'k1', txnDate: '2026-11-04', amount: '125.4000', status: 'posted', checkNumber: 1001, printStatus: 'printed',
  payeeNameOnCheck: 'Ozark Lumber', contactName: 'Ozark Lumber', printedAt: '2026-11-04T15:00:00.000Z', printBatchId: 'pb1', bankAccountId: 'bank-1', ...extra,
});

beforeEach(() => {
  requeueAsync.mockReset();
  state.rows = [check({}), check({ id: 'k2', checkNumber: 1002, contactName: 'Delta Supply' }), check({ id: 'k3', checkNumber: 1003, status: 'void' })];
  state.spoiled = [];
});

describe('PrintedChecksPage', () => {
  it('lists the printed checks of the default bank account; a void check cannot be ticked', () => {
    renderRoute(<PrintedChecksPage />, { route: '/checks/printed', path: '/checks/printed' });
    expect(screen.getByTestId('bank').textContent).toBe('bank-1');
    expect(state.filters).toMatchObject({ bankAccountId: 'bank-1', limit: 50, offset: 0 });
    expect(screen.getByText('Delta Supply')).toBeInTheDocument();
    expect(screen.getByLabelText('Check 1001')).toBeInTheDocument();
    expect(screen.queryByLabelText('Check 1003')).toBeNull();
    expect(within(screen.getByText('1003').closest('tr')!).getByText('Void')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Return to print queue/ })).toBeDisabled();
    expect(screen.getByText('No spoiled check numbers for this account.')).toBeInTheDocument();
  });

  it('returns the ticked checks after a confirm that says what happens to the numbers', async () => {
    requeueAsync.mockResolvedValue({ checks: [{ id: 'k2', spoiledCheckNumber: 1002, bankAccountId: 'bank-1' }], skipped: [] });
    renderRoute(<PrintedChecksPage />, { route: '/checks/printed', path: '/checks/printed' });
    fireEvent.click(screen.getByLabelText('Check 1002'));
    fireEvent.click(screen.getByRole('button', { name: 'Return to print queue (1)' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('not voided');
    expect(dialog).toHaveTextContent('Number 1002 will be recorded as spoiled');
    expect(requeueAsync).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Return to print queue' }));
    await waitFor(() => expect(requeueAsync).toHaveBeenCalledWith(['k2']));
    expect(await screen.findByRole('status')).toHaveTextContent('1 check returned to the print queue.');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('a refusal is shown in the box, which stays open', async () => {
    requeueAsync.mockRejectedValue(new Error('The books are closed through 2026-10-31.'));
    renderRoute(<PrintedChecksPage />, { route: '/checks/printed', path: '/checks/printed' });
    fireEvent.click(screen.getByLabelText('Tick all'));
    fireEvent.click(screen.getByRole('button', { name: 'Return to print queue (2)' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Return to print queue' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The books are closed through 2026-10-31.');
    expect(requeueAsync).toHaveBeenCalledWith(['k1', 'k2']);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('lists the spoiled numbers with the reason in plain words', () => {
    state.spoiled = [{ checkNumber: 1001, checkId: 'k1', bankAccountId: 'bank-1', reason: 'requeue', spoiledAt: '2026-11-05T10:00:00.000Z', spoiledBy: 'u1', spoiledByName: 'Pat Owner', txnDate: '2026-11-04' }];
    renderRoute(<PrintedChecksPage />, { route: '/checks/printed', path: '/checks/printed' });
    const row = screen.getByText('Returned to queue').closest('tr')!;
    expect(row).toHaveTextContent('1001');
    expect(row).toHaveTextContent('Pat Owner');
  });
});
