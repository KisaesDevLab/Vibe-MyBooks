// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// AJE register: reverse and void posted to the ledger on one click, and
// duplicate posted a second copy at once. Now reverse and void ask first
// (void asks for the reason), and duplicate opens a copy that is not posted.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { renderRoute } from '../../test-utils';

const apiClientMock = vi.hoisted(() => vi.fn());
vi.mock('../../api/client', async () => {
  const actual = await vi.importActual<typeof import('../../api/client')>('../../api/client');
  return { ...actual, apiClient: (...args: unknown[]) => apiClientMock(...args) };
});

import { AjeListPage, reversalDateFor } from './AjeListPage';

const line = { id: 'l1', accountId: 'x', debit: '100.00', credit: '0', description: null };
const aje = { id: 'a1', txnDate: '2026-12-31', memo: 'Depreciation', status: 'posted', basis: 'both', ajeNumber: 1, ajeNumberLabel: 'AJE-001', lines: [line] };
const posts = () => apiClientMock.mock.calls.filter((c) => (c[1] as { method?: string } | undefined)?.method === 'POST');

function Where() {
  const loc = useLocation();
  return <div data-testid="where">{loc.pathname}{loc.search}</div>;
}
const renderList = () => renderRoute(
  <Routes>
    <Route path="/tb/ajes" element={<AjeListPage />} />
    <Route path="*" element={<Where />} />
  </Routes>,
  { route: '/tb/ajes' },
);

beforeEach(() => {
  sessionStorage.clear();
  apiClientMock.mockReset();
  apiClientMock.mockResolvedValue({ ajes: [aje], total: 1 });
});

describe('AjeListPage actions', () => {
  it('dates a reversal on the first day of the next month', () => {
    expect(reversalDateFor('2026-12-31')).toBe('2027-01-01');
    expect(reversalDateFor('2026-02-15')).toBe('2026-03-01');
  });

  it('asks before posting a reversing entry and names its date', async () => {
    renderList();
    fireEvent.click(await screen.findByRole('button', { name: 'reverse' }));
    expect(posts()).toHaveLength(0);
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('AJE-001');
    expect(dialog.textContent).toContain('2027-01-01');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(posts()).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'reverse' }));
    fireEvent.click(screen.getByRole('button', { name: 'Post reversing entry' }));
    await waitFor(() => expect(posts().map((c) => c[0])).toEqual(['/tb/ajes/a1/reverse']));
  });

  it('warns when a reversal of the entry is already listed', async () => {
    apiClientMock.mockResolvedValue({ ajes: [aje, { ...aje, id: 'a2', txnDate: '2027-01-01', ajeNumber: 2, ajeNumberLabel: 'AJE-002', memo: 'Reversal of AJE-001 — Depreciation' }], total: 2 });
    renderList();
    fireEvent.click((await screen.findAllByRole('button', { name: 'reverse' }))[0]!);
    expect(screen.getByRole('dialog').textContent).toContain('AJE-002 (2027-01-01) already looks like a reversal');
  });

  it('opens a copy for editing on duplicate and posts nothing', async () => {
    renderList();
    fireEvent.click(await screen.findByRole('button', { name: 'duplicate' }));
    expect((await screen.findByTestId('where')).textContent).toBe('/tb/ajes/new?from=a1');
    expect(posts()).toHaveLength(0);
  });

  it('needs a reason before it voids, and sends that reason', async () => {
    renderList();
    fireEvent.click(await screen.findByRole('button', { name: 'void' }));
    const confirm = screen.getByRole('button', { name: 'Void AJE' });
    expect(confirm).toBeDisabled();
    expect(screen.getByRole('dialog').textContent).toContain('at once');
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'Entered twice' } });
    fireEvent.click(confirm);
    await waitFor(() => expect(posts()).toHaveLength(1));
    expect(posts()[0]![0]).toBe('/tb/ajes/a1/void');
    expect(JSON.parse(String((posts()[0]![1] as { body: string }).body))).toEqual({ reason: 'Entered twice' });
  });

  // tb-tax item 9: with a closing date password set the server refuses the
  // action (423, closingPasswordRequired) and the page had no way to answer.
  it('shows the server\'s reason when a second reversal is refused', async () => {
    const { ApiError } = await vi.importActual<typeof import('../../api/client')>('../../api/client');
    const refusal = 'AJE-001 is already reversed by AJE-002, dated 2027-01-01. Void AJE-002 first if you need to reverse AJE-001 again.';
    apiClientMock.mockImplementation((_path: string, init?: { method?: string }) => (init?.method === 'POST'
      ? Promise.reject(new ApiError(refusal, 'AJE_ALREADY_REVERSED', { reversalId: 'a2', reversalNumber: 'AJE-002', reversalDate: '2027-01-01' }, 409))
      : Promise.resolve({ ajes: [aje], total: 1 })));
    renderList();
    fireEvent.click(await screen.findByRole('button', { name: 'reverse' }));
    fireEvent.click(screen.getByRole('button', { name: 'Post reversing entry' }));
    expect(await screen.findByText(refusal)).toBeInTheDocument();
    expect(posts()).toHaveLength(1);
  });

  it('asks for the closing date password when the server needs it, then resends with it', async () => {
    const { ApiError } = await vi.importActual<typeof import('../../api/client')>('../../api/client');
    apiClientMock.mockImplementation((path: string, init?: { method?: string; body?: string }) => {
      if (init?.method !== 'POST') return Promise.resolve({ ajes: [aje], total: 1 });
      const body = init.body ? JSON.parse(init.body) as { closingPassword?: string } : {};
      return body.closingPassword === 'closing-pass-123'
        ? Promise.resolve({})
        : Promise.reject(new ApiError('This period was closed.', 'TB_PERIOD_LOCKED', { closingPasswordRequired: true, lockDate: '2026-12-31' }, 423));
    });
    renderList();
    fireEvent.click(await screen.findByRole('button', { name: 'void' }));
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'Entered twice' } });
    fireEvent.click(screen.getByRole('button', { name: 'Void AJE' }));
    // First try carries no password at all.
    await waitFor(() => expect(posts()).toHaveLength(1));
    expect(JSON.parse(String((posts()[0]![1] as { body: string }).body))).toEqual({ reason: 'Entered twice' });
    fireEvent.change(await screen.findByLabelText('Closing date password'), { target: { value: 'closing-pass-123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() => expect(posts()).toHaveLength(2));
    expect(posts()[1]![0]).toBe('/tb/ajes/a1/void');
    expect(JSON.parse(String((posts()[1]![1] as { body: string }).body))).toEqual({ reason: 'Entered twice', closingPassword: 'closing-pass-123' });
  });
});
