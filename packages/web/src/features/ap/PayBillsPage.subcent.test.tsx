// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// A bill saved before the engine's whole-cent rule (balance 100.005): Pay
// Bills offers 100.00, never 100.01 (more than is owed, refused), says the
// last fraction is written off, and sends the whole-cent amount.

import { describe, it, expect, vi } from 'vitest';
import { screen, fireEvent } from '@testing-library/react';
import { renderRoute } from '../../test-utils';
import { apMocks, accountsMocks, passthroughQuery } from '../../test-mocks';

const mutate = vi.fn();

vi.mock('../../api/hooks/useAp', () => ({
  ...apMocks(),
  usePayableBills: passthroughQuery({
    bills: [
      { id: 'b1', contactId: 'v1', contactName: 'Acme Supply', txnNumber: 'BILL-1', balanceDue: '100.0050', total: '100.0050' },
      { id: 'b2', contactId: 'v1', contactName: 'Acme Supply', txnNumber: 'BILL-2', balanceDue: '25.0000', total: '25.0000' },
    ],
    credits: [],
  }),
  usePayBills: () => ({ mutate, isPending: false }),
}));
vi.mock('../../api/hooks/useAccounts', () => accountsMocks());
vi.mock('../../api/hooks/useChecks', () => ({
  useCheckSettings: passthroughQuery({ settings: { defaultBankAccountId: 'bank-1' } }),
}));

import { PayBillsPage } from './PayBillsPage';

describe('PayBillsPage with a sub-cent legacy balance', () => {
  it('pre-fills the whole-cent part, explains the write-off, and sends whole cents', () => {
    renderRoute(<PayBillsPage />, { route: '/pay-bills', path: '/pay-bills' });
    expect(screen.getByText('$100.005')).toBeInTheDocument();
    const boxes = screen.getAllByRole('checkbox');
    fireEvent.click(boxes[0]!);
    fireEvent.click(boxes[1]!);
    expect(screen.getByDisplayValue('100.00')).toBeInTheDocument();
    expect(screen.getByText(/The last \$0\.005 .* written off to the bill discount account/)).toBeInTheDocument();
    // Only the legacy bill gets the note.
    expect(screen.getAllByText(/written off/)).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: 'Pay Selected' }));
    const sent = mutate.mock.calls[0]![0] as { bills: Array<{ billId: string; amount: string }> };
    expect(sent.bills).toEqual([{ billId: 'b1', amount: '100.00' }, { billId: 'b2', amount: '25.00' }]);
  });
});
