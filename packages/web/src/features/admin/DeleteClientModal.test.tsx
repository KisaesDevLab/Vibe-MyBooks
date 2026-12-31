// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import type { ClientDeletionPreview } from '@kis-books/shared';
import { renderRoute } from '../../test-utils';

const apiClientMock = vi.fn();
vi.mock('../../api/client', async () => {
  const actual = await vi.importActual<typeof import('../../api/client')>('../../api/client');
  return { ...actual, apiClient: (...args: unknown[]) => apiClientMock(...args) };
});

import { DeleteClientModal } from './DeleteClientModal';

const login = (id: string, movesTo: string | null, isActive = true) => ({ id, email: `${id}@x.test`, displayName: null, isActive, movesTo });
const PREVIEW: ClientDeletionPreview = {
  tenantId: 't1',
  tenantName: 'Acme Bakery',
  counts: { companies: 1, transactions: 1234, contacts: 2, attachments: 0 },
  loginsDeleted: [login('owner', null)],
  loginsMoved: [login('staff', 'Other Client', false)],
  loginsKept: [login('visitor', null)],
  bankLoginsKept: [{ id: 'i1', institutionName: 'First Bank', sharedWithAnotherClient: false, accounts: [{ name: 'Checking', mask: '1234' }] }],
  taxEstimatesDeleted: 2,
  blockers: [],
};

const onClose = vi.fn();
const onDeleted = vi.fn();
let preview: () => Promise<ClientDeletionPreview>;
let remove: () => Promise<unknown>;

beforeEach(() => {
  onClose.mockReset();
  onDeleted.mockReset();
  apiClientMock.mockReset();
  preview = () => Promise.resolve(PREVIEW);
  remove = () => Promise.resolve({ tenantId: 't1', tenantName: 'Acme Bakery', rowsDeleted: 9, loginsDeleted: 1, loginsMoved: 1, bankLoginsKept: 1, filesPending: 0, filesLeftIn: null });
  apiClientMock.mockImplementation((_path: string, opts?: { method?: string }) => (opts?.method === 'DELETE' ? remove() : preview()));
});

const open = () => renderRoute(<DeleteClientModal tenantId="t1" onClose={onClose} onDeleted={onDeleted} />, { route: '/', path: '/' });
const deleteButton = () => screen.getByRole('button', { name: 'Delete forever' });
const deletes = () => apiClientMock.mock.calls.filter((c) => (c[1] as { method?: string } | undefined)?.method === 'DELETE');

describe('DeleteClientModal', () => {
  it('shows what goes, who moves and which bank logins stay', async () => {
    open();
    expect(await screen.findByText(/1,234 transactions/)).toBeInTheDocument();
    expect(screen.getByText(/2 saved tax estimates .* are deleted too/)).toBeInTheDocument();
    expect(screen.getByText('owner@x.test')).toBeInTheDocument();
    expect(screen.getByText('staff@x.test moves to Other Client')).toBeInTheDocument();
    expect(screen.getByText(/Will not be able to sign in: staff@x.test/)).toBeInTheDocument();
    expect(screen.getByText(/First Bank: Checking ··1234/)).toBeInTheDocument();
  });

  it('deletes only after the exact name is typed, and sends it', async () => {
    open();
    const input = await screen.findByLabelText(/To confirm, type/);
    expect(deleteButton()).toBeDisabled();
    fireEvent.change(input, { target: { value: 'acme bakery' } });
    expect(deleteButton()).toBeDisabled();
    fireEvent.change(input, { target: { value: 'Acme Bakery' } });
    fireEvent.click(deleteButton());
    await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));
    expect(deletes()).toEqual([['/admin/tenants/t1', { method: 'DELETE', body: JSON.stringify({ confirmName: 'Acme Bakery' }) }]]);
  });

  it('says when files are still there', async () => {
    remove = () => Promise.resolve({ tenantId: 't1', tenantName: 'Acme Bakery', rowsDeleted: 9, loginsDeleted: 1, loginsMoved: 1, bankLoginsKept: 1, filesPending: 2, filesLeftIn: null });
    open();
    fireEvent.change(await screen.findByLabelText(/to confirm, type/i), { target: { value: 'Acme Bakery' } });
    fireEvent.click(screen.getByRole('button', { name: 'Delete forever' }));
    expect(await screen.findByText(/2 files could not be removed yet/)).toBeTruthy();
  });

  it('says what is in the way and offers no confirmation', async () => {
    preview = () => Promise.resolve({ ...PREVIEW, blockers: [{ code: 'SWITCH_TENANT_FIRST', message: 'You have this client open.' }] });
    open();
    expect(await screen.findByRole('alert')).toHaveTextContent('You have this client open.');
    expect(screen.queryByLabelText(/To confirm, type/)).toBeNull();
    expect(deleteButton()).toBeDisabled();
  });

  it('shows why a delete was refused and stays open', async () => {
    remove = () => Promise.reject(new Error('Someone is saving work right now, so nothing was deleted.'));
    open();
    fireEvent.change(await screen.findByLabelText(/To confirm, type/), { target: { value: 'Acme Bakery' } });
    fireEvent.click(deleteButton());
    expect(await screen.findByText(/nothing was deleted/)).toBeInTheDocument();
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it('offers a retry when the list cannot be loaded', async () => {
    preview = () => Promise.reject(new Error('Server not reachable'));
    open();
    expect(await screen.findByText('Server not reachable', undefined, { timeout: 8000 })).toBeInTheDocument();
    preview = () => Promise.resolve(PREVIEW);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText(/1,234 transactions/)).toBeInTheDocument();
  }, 15000);
});
