// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Write Check expense lines: a single line with no amount takes the check
// amount; lines that do not add up to the check are stopped with a message
// before anything is sent (the API's raw "lines: Array must contain at
// least 1 element(s)" used to be the only feedback).

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent } from '@testing-library/react';
import { renderRoute } from '../../test-utils';
import {
  checksMocks, accountsMocks, contactsMocks, companyMocks, tagsMocks, apMocks, transactionsMocks,
} from '../../test-mocks';

const mutate = vi.fn();
vi.mock('../../api/hooks/useChecks', () => ({
  ...checksMocks(),
  useWriteCheck: () => ({ mutate, isPending: false, error: null }),
}));
vi.mock('../../api/hooks/useAccounts', () => accountsMocks());
vi.mock('../../api/hooks/useContacts', () => ({
  ...contactsMocks(),
  useContact: () => ({ data: undefined, isLoading: false }),
}));
vi.mock('../../api/hooks/useCompany', () => companyMocks());
vi.mock('../../api/hooks/useTags', () => tagsMocks());
vi.mock('../../api/hooks/useAp', () => apMocks());
vi.mock('../../api/hooks/useTransactions', () => transactionsMocks());
vi.mock('../../components/forms/ContactSelector', () => ({
  ContactSelector: ({ onChange, onSelect }: { onChange: (id: string) => void; onSelect: (c: unknown) => void }) => (
    <button type="button" onClick={() => { onChange('v1'); onSelect({ id: 'v1', displayName: 'Vendor One' }); }}>pick vendor</button>
  ),
}));
// Each selector is a button that picks one account.
let selectorCount = 0;
vi.mock('../../components/forms/AccountSelector', () => ({
  AccountSelector: ({ onChange }: { onChange: (id: string) => void }) => {
    const n = ++selectorCount;
    return <button type="button" onClick={() => onChange(n === 1 ? 'bank' : 'expense')}>{`pick account ${n % 2 === 1 ? 'bank' : 'line'}`}</button>;
  },
}));

import { WriteCheckPage } from './WriteCheckPage';

const setup = (checkAmount: string) => {
  renderRoute(<WriteCheckPage />, { route: '/checks/write', path: '/checks/write' });
  fireEvent.click(screen.getByRole('button', { name: 'pick vendor' }));
  fireEvent.click(screen.getAllByRole('button', { name: 'pick account bank' })[0]!);
  fireEvent.click(screen.getAllByRole('button', { name: 'pick account line' })[0]!);
  const amount = screen.getByLabelText('Amount');
  fireEvent.change(amount, { target: { value: checkAmount } });
  fireEvent.blur(amount);
};

describe('WriteCheckPage expense lines', () => {
  beforeEach(() => { mutate.mockReset(); selectorCount = 0; });

  it('a single line with no amount takes the check amount', () => {
    setup('189.45');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(mutate).toHaveBeenCalledTimes(1);
    const sent = mutate.mock.calls[0]![0] as { amount: string; lines: Array<{ accountId: string; amount: string }> };
    expect(sent.lines).toEqual([expect.objectContaining({ accountId: 'expense', amount: '189.45' })]);
  });

  it('stops a check whose lines do not add up, with a message', () => {
    setup('189.45');
    const lineAmounts = screen.getAllByRole('textbox').filter((el) => el.getAttribute('aria-label') === null && el.id === '');
    fireEvent.change(lineAmounts[lineAmounts.length - 2] ?? lineAmounts[0]!, { target: { value: '100' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(mutate).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('The expense lines total $100.00, but the check is for $189.45.');
  });
});

describe('WriteCheckPage Print Later and incomplete lines', () => {
  beforeEach(() => { mutate.mockReset(); selectorCount = 0; });

  it('Save honours the Print Later tick', () => {
    setup('50.00');
    fireEvent.click(screen.getByRole('checkbox', { name: /Print Later/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Save & Queue for Print' }));
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(mutate.mock.calls[0]![0]).toMatchObject({ printLater: true, checkNumber: undefined });
  });

  it('Save without the tick is a hand-written check; Ctrl+Enter follows the tick', () => {
    setup('50.00');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(mutate.mock.calls[0]![0]).toMatchObject({ printLater: false });
    mutate.mockReset();
    fireEvent.click(screen.getByRole('checkbox', { name: /Print Later/ }));
    fireEvent.keyDown(screen.getByLabelText('Amount'), { key: 'Enter', ctrlKey: true });
    expect(mutate.mock.calls[0]![0]).toMatchObject({ printLater: true });
  });

  it('names a line that has an amount but no account', () => {
    setup('189.45');
    fireEvent.click(screen.getByRole('button', { name: /add line/i }));
    const boxes = screen.getAllByRole('textbox').filter((el) => el.getAttribute('aria-label') === null && el.id === '');
    // First line 100 (has the account), second line 89.45 (no account).
    fireEvent.change(boxes[boxes.length - 4] ?? boxes[0]!, { target: { value: '100' } });
    fireEvent.change(boxes[boxes.length - 2]!, { target: { value: '89.45' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(mutate).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Line 2 has an amount ($89.45) but no account.');
  });
});
