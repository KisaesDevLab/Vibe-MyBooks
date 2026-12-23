// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Applying a customer's credit to open invoices: the exact-cent helpers and
// the Apply Credit window.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent } from '@testing-library/react';
import { renderRoute } from '../../test-utils';
import { defaultCreditAmounts, planCredit } from './applyCredit';

const state = vi.hoisted(() => ({ mutate: vi.fn(), error: null as unknown }));
vi.mock('../../api/hooks/usePayments', () => ({
  useApplyCredit: () => ({ mutate: state.mutate, isPending: false, error: state.error }),
}));

import { ApplyCreditDialog } from './ApplyCreditDialog';

const invoices = [
  { id: 'i1', invoiceNumber: 'INV-1', txnDate: '2026-03-01', dueDate: null, total: '60.00', amountPaid: '0.00', balanceDue: '60.00', balanceDueExact: '60.0000' },
  { id: 'i2', invoiceNumber: 'INV-2', txnDate: '2026-03-05', dueDate: null, total: '80.10', amountPaid: '0.00', balanceDue: '80.10', balanceDueExact: '80.1000' },
];

describe('credit amounts', () => {
  it('fills the oldest invoices first until the credit runs out', () => {
    expect(defaultCreditAmounts('100.00', invoices)).toEqual({ i1: '60.00', i2: '40.00' });
    expect(defaultCreditAmounts('20.00', invoices)).toEqual({ i1: '20.00', i2: '' });
    expect(defaultCreditAmounts('100.00', invoices, 'i2')).toEqual({ i2: '80.10', i1: '19.90' });
  });

  it('plans exact cents and sends the balance it saw', () => {
    expect(planCredit('100.00', invoices, { i1: '0.10', i2: '0.20' })).toEqual({
      applications: [
        { invoiceId: 'i1', amount: '0.10', expectedBalanceDue: '60.0000' },
        { invoiceId: 'i2', amount: '0.20', expectedBalanceDue: '80.1000' },
      ],
      total: '0.30',
      problem: null,
    });
  });

  it('refuses more than the credit, more than a balance, and nothing at all', () => {
    expect(planCredit('50.00', invoices, { i1: '30', i2: '30' }).problem).toMatch(/more than the credit available/);
    expect(planCredit('500.00', invoices, { i1: '60.01' }).problem).toMatch(/more than the invoice balance/);
    expect(planCredit('50.00', invoices, {}).problem).toMatch(/at least one invoice/);
    expect(planCredit('50.00', invoices, { i1: 'abc' }).problem).toMatch(/numbers/);
  });
});

describe('ApplyCreditDialog', () => {
  const onApplied = vi.fn();
  const onClose = vi.fn();
  beforeEach(() => { state.mutate.mockReset(); state.error = null; onApplied.mockReset(); onClose.mockReset(); });
  const credit = { sourceId: 'p1', kind: 'payment' as const, date: '2026-03-10', number: 'CK 12', total: '100.00', remaining: '70.00' };
  const open = (c: typeof credit | (Omit<typeof credit, 'kind'> & { kind: 'credit_memo' }) = credit) =>
    renderRoute(<ApplyCreditDialog credit={c} invoices={invoices} onClose={onClose} onApplied={onApplied} />);

  it('offers the credit against the oldest invoices and applies it', () => {
    open();
    expect(screen.getByRole('dialog')).toHaveTextContent('Payment CK 12');
    expect(screen.getByLabelText('Credit to apply to invoice INV-1')).toHaveValue('60.00');
    expect(screen.getByLabelText('Credit to apply to invoice INV-2')).toHaveValue('10.00');
    fireEvent.click(screen.getByRole('button', { name: 'Apply credit' }));
    expect(state.mutate).toHaveBeenCalledTimes(1);
    const [input, opts] = state.mutate.mock.calls[0]! as [{ credit: { sourceId: string; kind: string }; date: string; applications: unknown[] }, { onSuccess: () => void }];
    expect(input.credit).toMatchObject({ sourceId: 'p1', kind: 'payment' });
    expect(input.date >= '2026-03-10').toBe(true);
    expect(input.applications).toEqual([
      { invoiceId: 'i1', amount: '60.00', expectedBalanceDue: '60.0000' },
      { invoiceId: 'i2', amount: '10.00', expectedBalanceDue: '80.1000' },
    ]);
    opts.onSuccess();
    expect(onApplied).toHaveBeenCalledWith('70.00');
  });

  it('does not send more than the credit available', () => {
    open();
    fireEvent.change(screen.getByLabelText('Credit to apply to invoice INV-2'), { target: { value: '80.10' } });
    expect(screen.getByText(/more than the credit available/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Apply credit' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Apply credit' }));
    expect(state.mutate).not.toHaveBeenCalled();
  });

  it('says nothing was applied when an invoice changed meanwhile', () => {
    state.error = Object.assign(new Error('changed'), { name: 'ApiError', code: 'INVOICE_BALANCE_CHANGED', status: 409 });
    open();
    expect(screen.getByRole('alert')).toHaveTextContent(/not applied|nothing was applied/i);
  });
});
