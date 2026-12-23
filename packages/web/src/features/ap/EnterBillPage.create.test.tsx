// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Enter Bill, create mode:
//   - a line with an amount but no account stops the save with a message
//     that names the line (it used to be left out, saving the bill short);
//   - a second bill with the same vendor and Vendor Invoice # is held behind
//     a "Possible duplicate" warning until "Save anyway" is ticked; editing
//     a bill never warns about itself.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { renderRoute } from '../../test-utils';
import {
  apMocks, contactsMocks, accountsMocks, companyMocks, tagsMocks,
  aiMocks, paymentsMocks, transactionsMocks, itemsMocks,
} from '../../test-mocks';

const { createMutate, updateMutate, apiClientMock } = vi.hoisted(() => ({
  createMutate: vi.fn(), updateMutate: vi.fn(), apiClientMock: vi.fn(),
}));

vi.mock('../../api/hooks/useAp', () => ({
  ...apMocks(),
  useCreateBill: () => ({ mutate: createMutate, isPending: false, error: null }),
  useUpdateBill: () => ({ mutate: updateMutate, isPending: false, error: null }),
}));
vi.mock('../../api/hooks/useContacts', () => contactsMocks());
vi.mock('../../api/hooks/useAccounts', () => accountsMocks());
vi.mock('../../api/hooks/useCompany', () => companyMocks());
vi.mock('../../api/hooks/useTags', () => tagsMocks());
vi.mock('../../api/hooks/useAi', () => aiMocks());
vi.mock('../../api/hooks/usePayments', () => paymentsMocks());
vi.mock('../../api/hooks/useTransactions', () => transactionsMocks());
vi.mock('../../api/hooks/useItems', () => itemsMocks());
vi.mock('../../api/client', async () => {
  const actual = await vi.importActual<typeof import('../../api/client')>('../../api/client');
  return { ...actual, apiClient: apiClientMock };
});
vi.mock('../attachments/AttachmentPanel', () => ({ AttachmentPanel: () => null }));
vi.mock('../../components/forms/ContactSelector', () => ({
  ContactSelector: ({ onChange }: { onChange: (id: string) => void }) => (
    <button type="button" onClick={() => onChange('v1')}>pick vendor</button>
  ),
}));
// Each line's account box is a button that picks an account.
vi.mock('../../components/forms/AccountSelector', () => ({
  AccountSelector: ({ onChange, value }: { onChange: (id: string) => void; value: string }) => (
    <button type="button" onClick={() => onChange('exp1')}>{value ? `account ${value}` : 'pick account'}</button>
  ),
}));

import { EnterBillPage } from './EnterBillPage';

let duplicateAnswer: { transactionId: string; txnNumber: string; matchedOn: string } | null = null;
const duplicateCalls = () => apiClientMock.mock.calls.map((c) => String(c[0])).filter((p) => p.startsWith('/bills/duplicate-check'));

beforeEach(() => {
  createMutate.mockReset();
  updateMutate.mockReset();
  apiClientMock.mockReset();
  duplicateAnswer = null;
  apiClientMock.mockImplementation(async (path: string) => {
    if (path.startsWith('/bills/duplicate-check')) return { duplicate: duplicateAnswer };
    if (path === '/bills/b1') {
      return { bill: {
        id: 'b1', txnType: 'bill', txnDate: '2026-11-03', dueDate: '2026-12-03', status: 'posted', contactId: 'v1', memo: null,
        internalNotes: null, paymentTerms: 'net_30', termsDays: null, total: '100.0000', billStatus: 'unpaid', vendorInvoiceNumber: 'INV-1',
        dueDateOverridden: false, discountDateOverridden: false,
        lines: [
          { id: 'l1', accountId: 'exp1', debit: '100.0000', credit: '0', description: 'Lift', tagId: null },
          { id: 'l2', accountId: 'ap', debit: '0', credit: '100.0000', description: null, tagId: null },
        ],
      } };
    }
    return { data: [], total: 0 };
  });
});

/** The amount boxes of the lines, in order (each line: amount, then description). */
const amountBoxes = () => screen.getAllByPlaceholderText('Description').map((d) => {
  const row = d.closest('tr')!;
  return row.querySelectorAll('input')[0] as HTMLInputElement;
});

const typeAmount = (box: HTMLInputElement, value: string) => {
  fireEvent.change(box, { target: { value } });
  fireEvent.blur(box);
};

describe('Enter Bill: a line with an amount and no account', () => {
  it('stops the save and names the line', async () => {
    const { container } = renderRoute(<EnterBillPage />, { route: '/bills/new', path: '/bills/new' });
    fireEvent.click(screen.getByRole('button', { name: 'pick vendor' }));
    fireEvent.click(screen.getByRole('button', { name: 'pick account' }));
    typeAmount(amountBoxes()[0]!, '40');
    fireEvent.click(screen.getByRole('button', { name: /add line/i }));
    typeAmount(amountBoxes()[1]!, '60');

    fireEvent.submit(container.querySelector('form')!);
    expect(await screen.findByRole('alert')).toHaveTextContent('Line 2 has an amount ($60.00) but no account. Choose an account or clear the amount.');
    expect(createMutate).not.toHaveBeenCalled();

    // With the account chosen the whole bill is sent.
    fireEvent.click(screen.getByRole('button', { name: 'pick account' }));
    fireEvent.submit(container.querySelector('form')!);
    await waitFor(() => expect(createMutate).toHaveBeenCalledTimes(1));
    expect(createMutate.mock.calls[0]![0].lines.map((l: { amount: string }) => l.amount)).toEqual(['40', '60']);
  });

  it('a bill with no usable line says so', async () => {
    const { container } = renderRoute(<EnterBillPage />, { route: '/bills/new', path: '/bills/new' });
    fireEvent.click(screen.getByRole('button', { name: 'pick vendor' }));
    fireEvent.submit(container.querySelector('form')!);
    expect(await screen.findByRole('alert')).toHaveTextContent('Add at least one line with an account and an amount.');
    expect(createMutate).not.toHaveBeenCalled();
  });
});

describe('Enter Bill: duplicate warning', () => {
  const fill = () => {
    const view = renderRoute(<EnterBillPage />, { route: '/bills/new', path: '/bills/new' });
    fireEvent.click(screen.getByRole('button', { name: 'pick vendor' }));
    fireEvent.click(screen.getByRole('button', { name: 'pick account' }));
    typeAmount(amountBoxes()[0]!, '100');
    fireEvent.change(screen.getByLabelText('Vendor Invoice #'), { target: { value: 'INV-1' } });
    return view;
  };

  it('holds the save until "Save anyway" is ticked', async () => {
    duplicateAnswer = { transactionId: 'b9', txnNumber: 'BILL-00012', matchedOn: 'invoice_number' };
    const { container } = fill();
    fireEvent.blur(screen.getByLabelText('Vendor Invoice #'));
    expect(await screen.findByText(/Possible duplicate/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /bill BILL-00012/ })).toBeInTheDocument();
    expect(duplicateCalls()[0]).toContain('contactId=v1');
    expect(duplicateCalls()[0]).toContain('vendorInvoiceNumber=INV-1');

    fireEvent.submit(container.querySelector('form')!);
    await screen.findByText(/Tick "Save anyway"/);
    expect(createMutate).not.toHaveBeenCalled();

    fireEvent.click(screen.getByLabelText(/Save anyway/));
    fireEvent.submit(container.querySelector('form')!);
    await waitFor(() => expect(createMutate).toHaveBeenCalledTimes(1));
  });

  it('checks on save even when the box was never left, and saves when there is no duplicate', async () => {
    const { container } = fill();
    fireEvent.submit(container.querySelector('form')!);
    await waitFor(() => expect(createMutate).toHaveBeenCalledTimes(1));
    expect(duplicateCalls()).toHaveLength(1);
    expect(screen.queryByText(/Possible duplicate/)).toBeNull();
  });

  it('a changed number asks again and clears the tick', async () => {
    duplicateAnswer = { transactionId: 'b9', txnNumber: 'BILL-00012', matchedOn: 'invoice_number' };
    fill();
    fireEvent.blur(screen.getByLabelText('Vendor Invoice #'));
    fireEvent.click(await screen.findByLabelText(/Save anyway/));
    fireEvent.change(screen.getByLabelText('Vendor Invoice #'), { target: { value: 'INV-2' } });
    expect(screen.queryByText(/Possible duplicate/)).toBeNull();
    fireEvent.blur(screen.getByLabelText('Vendor Invoice #'));
    const box = await screen.findByLabelText(/Save anyway/) as HTMLInputElement;
    expect(box.checked).toBe(false);
    expect(duplicateCalls()).toHaveLength(2);
  });

  it('a second submit while the check is out does not send the bill twice', async () => {
    let answer: (v: unknown) => void = () => {};
    apiClientMock.mockImplementation((path: string) => (
      path.startsWith('/bills/duplicate-check')
        ? new Promise((resolve) => { answer = resolve; })
        : Promise.resolve({ data: [], total: 0 })
    ));
    const { container } = fill();
    fireEvent.submit(container.querySelector('form')!);
    fireEvent.submit(container.querySelector('form')!);
    answer({ duplicate: null });
    await waitFor(() => expect(createMutate).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 20));
    expect(createMutate).toHaveBeenCalledTimes(1);
    expect(duplicateCalls()).toHaveLength(1);
  });

  it('a failed check does not block the save', async () => {
    apiClientMock.mockImplementation(async (path: string) => {
      if (path.startsWith('/bills/duplicate-check')) throw new Error('offline');
      return { data: [], total: 0 };
    });
    const { container } = fill();
    fireEvent.submit(container.querySelector('form')!);
    await waitFor(() => expect(createMutate).toHaveBeenCalledTimes(1));
  });

  it('editing a bill excludes itself from the check', async () => {
    const { container } = renderRoute(<EnterBillPage />, { route: '/bills/b1/edit', path: '/bills/:id/edit' });
    await screen.findByText('Edit Bill');
    await waitFor(() => expect((screen.getByLabelText('Vendor Invoice #') as HTMLInputElement).value).toBe('INV-1'));
    fireEvent.submit(container.querySelector('form')!);
    await waitFor(() => expect(updateMutate).toHaveBeenCalledTimes(1));
    expect(duplicateCalls()[0]).toContain('excludeId=b1');
  });
});
