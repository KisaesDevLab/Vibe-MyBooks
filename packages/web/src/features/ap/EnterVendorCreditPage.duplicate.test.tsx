// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Enter Vendor Credit: a second credit with the same vendor and Vendor
// Credit Memo # is held behind a "Possible duplicate" warning until "Save
// anyway" is ticked, the same as Enter Bill. The server decides
// (GET /vendor-credits/duplicate-check); a failed check never blocks the save.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { renderRoute } from '../../test-utils';
import { apMocks, contactsMocks, accountsMocks, companyMocks, tagsMocks } from '../../test-mocks';

const { createMutate, apiClientMock } = vi.hoisted(() => ({ createMutate: vi.fn(), apiClientMock: vi.fn() }));

vi.mock('../../api/hooks/useAp', () => ({
  ...apMocks(),
  useCreateVendorCredit: () => ({ mutate: createMutate, isPending: false, error: null }),
}));
vi.mock('../../api/hooks/useContacts', () => contactsMocks());
vi.mock('../../api/hooks/useAccounts', () => accountsMocks());
vi.mock('../../api/hooks/useCompany', () => companyMocks());
vi.mock('../../api/hooks/useTags', () => tagsMocks());
vi.mock('../../api/client', async () => {
  const actual = await vi.importActual<typeof import('../../api/client')>('../../api/client');
  return { ...actual, apiClient: apiClientMock };
});
vi.mock('../../components/forms/ContactSelector', () => ({
  ContactSelector: ({ onChange }: { onChange: (id: string) => void }) => (
    <button type="button" onClick={() => onChange('v1')}>pick vendor</button>
  ),
}));
vi.mock('../../components/forms/AccountSelector', () => ({
  AccountSelector: ({ onChange, value }: { onChange: (id: string) => void; value: string }) => (
    <button type="button" onClick={() => onChange('exp1')}>{value ? `account ${value}` : 'pick account'}</button>
  ),
}));
vi.mock('../../components/forms/MoneyInput', () => ({
  MoneyInput: ({ onChange, value }: { onChange: (v: string) => void; value: string }) => (
    <input aria-label="Amount" value={value} onChange={(e) => onChange(e.target.value)} />
  ),
}));

import { EnterVendorCreditPage } from './EnterVendorCreditPage';

let duplicateAnswer: { transactionId: string; txnNumber: string; matchedOn: string } | null = null;
const duplicateCalls = () => apiClientMock.mock.calls.map((c) => String(c[0])).filter((p) => p.startsWith('/vendor-credits/duplicate-check'));

beforeEach(() => {
  createMutate.mockReset();
  apiClientMock.mockReset();
  duplicateAnswer = null;
  apiClientMock.mockImplementation(async (path: string) => (
    path.startsWith('/vendor-credits/duplicate-check') ? { duplicate: duplicateAnswer } : { data: [], total: 0 }
  ));
});

const number = () => screen.getByLabelText('Vendor Credit Memo #');
const fill = () => {
  const view = renderRoute(<EnterVendorCreditPage />, { route: '/vendor-credits/new', path: '/vendor-credits/new' });
  fireEvent.click(screen.getByRole('button', { name: 'pick vendor' }));
  fireEvent.click(screen.getByRole('button', { name: 'pick account' }));
  fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '40.00' } });
  fireEvent.change(number(), { target: { value: 'CM-1' } });
  return view;
};

describe('Enter Vendor Credit: duplicate warning', () => {
  it('holds the save until "Save anyway" is ticked', async () => {
    duplicateAnswer = { transactionId: 'c9', txnNumber: 'VC-00007', matchedOn: 'invoice_number' };
    const { container } = fill();
    fireEvent.blur(number());
    expect(await screen.findByText(/Possible duplicate/)).toBeInTheDocument();
    const link = screen.getByRole('link', { name: /vendor credit VC-00007/ });
    expect(link.getAttribute('href')).toContain('transactions/c9');
    expect(duplicateCalls()[0]).toContain('contactId=v1');
    expect(duplicateCalls()[0]).toContain('vendorInvoiceNumber=CM-1');

    fireEvent.submit(container.querySelector('form')!);
    await screen.findByText(/Tick "Save anyway" under Vendor Credit Memo #/);
    expect(createMutate).not.toHaveBeenCalled();

    fireEvent.click(screen.getByLabelText(/Save anyway/));
    fireEvent.submit(container.querySelector('form')!);
    await waitFor(() => expect(createMutate).toHaveBeenCalledTimes(1));
    expect(createMutate.mock.calls[0]![0]).toMatchObject({ contactId: 'v1', vendorInvoiceNumber: 'CM-1', lines: [{ accountId: 'exp1', amount: '40.00' }] });
  });

  it('checks on save even when the box was never left, and saves when there is no duplicate', async () => {
    const { container } = fill();
    fireEvent.submit(container.querySelector('form')!);
    await waitFor(() => expect(createMutate).toHaveBeenCalledTimes(1));
    expect(duplicateCalls()).toHaveLength(1);
    expect(screen.queryByText(/Possible duplicate/)).toBeNull();
  });

  it('a credit with no number asks nothing', async () => {
    const { container } = fill();
    fireEvent.change(number(), { target: { value: '  ' } });
    fireEvent.submit(container.querySelector('form')!);
    await waitFor(() => expect(createMutate).toHaveBeenCalledTimes(1));
    expect(duplicateCalls()).toHaveLength(0);
  });

  it('a changed number asks again and clears the tick', async () => {
    duplicateAnswer = { transactionId: 'c9', txnNumber: 'VC-00007', matchedOn: 'invoice_number' };
    fill();
    fireEvent.blur(number());
    fireEvent.click(await screen.findByLabelText(/Save anyway/));
    fireEvent.change(number(), { target: { value: 'CM-2' } });
    expect(screen.queryByText(/Possible duplicate/)).toBeNull();
    fireEvent.blur(number());
    const box = await screen.findByLabelText(/Save anyway/) as HTMLInputElement;
    expect(box.checked).toBe(false);
    expect(duplicateCalls()).toHaveLength(2);
  });

  it('a second submit while the check is out does not send the credit twice', async () => {
    let answer: (v: unknown) => void = () => {};
    apiClientMock.mockImplementation((path: string) => (
      path.startsWith('/vendor-credits/duplicate-check')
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
      if (path.startsWith('/vendor-credits/duplicate-check')) throw new Error('offline');
      return { data: [], total: 0 };
    });
    const { container } = fill();
    fireEvent.submit(container.querySelector('form')!);
    await waitFor(() => expect(createMutate).toHaveBeenCalledTimes(1));
  });
});
