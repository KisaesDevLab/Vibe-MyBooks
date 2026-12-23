// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// AJE form: a new entry was dated today (not the period end); a line with an
// amount but no account was dropped without a word; and Duplicate posted the
// copy before anyone could change it. The copy now opens here, unposted.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import type { ChangeEvent } from 'react';
import { renderRoute } from '../../test-utils';

const apiClientMock = vi.hoisted(() => vi.fn());
vi.mock('../../api/client', async () => {
  const actual = await vi.importActual<typeof import('../../api/client')>('../../api/client');
  return { ...actual, apiClient: (...args: unknown[]) => apiClientMock(...args) };
});
vi.mock('../../components/forms/AccountSelector', () => ({
  AccountSelector: ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
    <input aria-label="Account" value={value} onChange={(e) => onChange(e.target.value)} />
  ),
}));
vi.mock('../../components/forms/MoneyInput', () => ({
  MoneyInput: ({ value, onChange, ...rest }: { value: string; onChange: (v: string) => void; 'aria-label'?: string }) => (
    <input aria-label={rest['aria-label']} value={value} onChange={(e) => onChange(e.target.value)} />
  ),
}));
vi.mock('../../components/forms/DatePicker', () => ({
  DatePicker: ({ value, onChange }: { value: string; onChange: (e: ChangeEvent<HTMLInputElement>) => void }) => (
    <input aria-label="Date" value={value} onChange={onChange} />
  ),
}));
vi.mock('../../components/forms/SplitRowV2', () => ({ LineTagPicker: () => null }));
vi.mock('../attachments/AttachmentPanel', () => ({ AttachmentPanel: () => null }));

import { AjeFormPage, lineMissingAccount } from './AjeFormPage';

const fiscal = { fiscalYearStartMonth: 7, accountingMethod: 'accrual', currentTaxYear: 2026, currentFiscalYearEnd: '2026-06-30', priorFiscalYearEnd: '2025-06-30' };
const source = {
  id: 'src-1', txnType: 'aje', txnDate: '2025-12-31', memo: 'Depreciation', basis: 'accrual', status: 'posted',
  lines: [
    { id: 'l1', accountId: 'acc-exp', debit: '500.0000', credit: '0.0000', description: 'Dep', tagId: null, projectId: 'proj-1', customValues: { f1: 'x' } },
    { id: 'l2', accountId: 'acc-accum', debit: '0.0000', credit: '500.0000', description: null, tagId: null, projectId: null, customValues: {} },
  ],
};

function stub(over: Record<string, unknown> = {}) {
  apiClientMock.mockImplementation(async (url: string, init?: { method?: string }) => {
    if (init?.method === 'POST' && url === '/tb/ajes') return { aje: { id: 'new-1' } };
    if (url === '/tb/profile') return { profile: null, pinnedVersion: null, fiscal };
    if (url === '/transactions/src-1') return { transaction: over['transaction'] ?? source };
    return {};
  });
}
const posts = () => apiClientMock.mock.calls.filter((c) => (c[1] as { method?: string } | undefined)?.method === 'POST');
const dateValue = () => (screen.getByLabelText('Date') as HTMLInputElement).value;
const renderNew = (route = '/tb/ajes/new') => renderRoute(<AjeFormPage />, { route, path: '/tb/ajes/new' });

beforeEach(() => {
  sessionStorage.clear();
  apiClientMock.mockReset();
  stub();
});

describe('lineMissingAccount', () => {
  it('finds the first line with an amount and no account, and ignores empty lines', () => {
    expect(lineMissingAccount([{ accountId: 'a', debit: '5', credit: '' }, { accountId: '', debit: '', credit: '' }])).toBe(-1);
    expect(lineMissingAccount([{ accountId: 'a', debit: '5', credit: '' }, { accountId: '', debit: '', credit: '5' }])).toBe(1);
    expect(lineMissingAccount([{ accountId: '', debit: '0', credit: '0.00' }])).toBe(-1);
  });
});

describe('AjeFormPage', () => {
  it('dates a new entry at the period end chosen on the Trial Balance page', () => {
    sessionStorage.setItem('vibe:tb:periodEnd', JSON.stringify('2026-07-31'));
    renderNew();
    expect(dateValue()).toBe('2026-07-31');
  });

  it('falls back to the fiscal-year end when no period was chosen, unless the date was typed', async () => {
    const first = renderNew();
    await waitFor(() => expect(dateValue()).toBe('2026-06-30'));
    first.unmount();
    apiClientMock.mockReset();
    let release: (v: unknown) => void = () => undefined;
    apiClientMock.mockImplementation((url: string) => (url === '/tb/profile' ? new Promise((r) => { release = r; }) : Promise.resolve({})));
    renderNew();
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-03-15' } });
    release({ profile: null, pinnedVersion: null, fiscal });
    await new Promise((r) => setTimeout(r, 20));
    expect(dateValue()).toBe('2026-03-15');
  });

  it('stops the save when a line has an amount but no account', async () => {
    renderNew();
    const accounts = screen.getAllByLabelText('Account');
    fireEvent.change(accounts[0]!, { target: { value: 'acc-1' } });
    fireEvent.change(screen.getByLabelText('Line 1 debit'), { target: { value: '100' } });
    fireEvent.change(screen.getByLabelText('Line 2 credit'), { target: { value: '100' } });
    expect(screen.getByRole('alert').textContent).toContain('Line 2 has an amount but no account');
    expect(screen.getByRole('button', { name: 'Post AJE' })).toBeDisabled();
    fireEvent.change(screen.getAllByLabelText('Account')[1]!, { target: { value: 'acc-2' } });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('button', { name: 'Post AJE' })).not.toBeDisabled();
  });

  it('opens a duplicate unposted, and posts it only on Post AJE with the copied project', async () => {
    renderNew('/tb/ajes/new?from=src-1');
    expect(await screen.findByText(/Nothing is posted yet/)).toBeTruthy();
    expect(dateValue()).toBe('2025-12-31');
    expect((screen.getByLabelText('Line 1 debit') as HTMLInputElement).value).toBe('500');
    expect(posts()).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Post AJE' }));
    await waitFor(() => expect(posts()).toHaveLength(1));
    const body = JSON.parse(String((posts()[0]![1] as { body: string }).body));
    expect(posts()[0]![0]).toBe('/tb/ajes');
    expect(body).toMatchObject({ txnDate: '2025-12-31', memo: 'Depreciation', basis: 'accrual' });
    expect(body.lines[0]).toMatchObject({ accountId: 'acc-exp', debit: '500', projectId: 'proj-1', customValues: { f1: 'x' } });
    expect(body.lines[1]).not.toHaveProperty('projectId');
    expect(body.lines[1]).not.toHaveProperty('customValues');
  });

  it('drops the copied project when the line is moved to another account', async () => {
    renderNew('/tb/ajes/new?from=src-1');
    await screen.findByText(/Nothing is posted yet/);
    fireEvent.change(screen.getAllByLabelText('Account')[0]!, { target: { value: 'acc-other' } });
    fireEvent.click(screen.getByRole('button', { name: 'Post AJE' }));
    await waitFor(() => expect(posts()).toHaveLength(1));
    const body = JSON.parse(String((posts()[0]![1] as { body: string }).body));
    expect(body.lines[0]).toMatchObject({ accountId: 'acc-other' });
    expect(body.lines[0]).not.toHaveProperty('projectId');
  });

  it('does not copy an entry that is not an AJE', async () => {
    stub({ transaction: { ...source, txnType: 'journal_entry' } });
    renderNew('/tb/ajes/new?from=src-1');
    expect((await screen.findByRole('alert')).textContent).toContain('could not be loaded');
    expect((screen.getByLabelText('Line 1 debit') as HTMLInputElement).value).toBe('');
  });
});
