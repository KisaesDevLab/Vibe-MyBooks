// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Map-accounts window (Bank Connections):
//   - it maps into the client the user is signed in to; the old Company
//     choice was ignored by the server and is gone, and no tenantId is sent;
//   - one refused account no longer leaves Save spinning forever: the others
//     are mapped, the refused one stays with the server's reason.
// Change-account window: a mapped account that is pointed somewhere else
// goes through the remap call (assign refuses an account already mapped).

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import type { PlaidAccount } from '@kis-books/shared';
import { renderRoute } from '../../test-utils';

const assignMutateAsync = vi.fn();
const remapMutateAsync = vi.fn();
const unmapMutateAsync = vi.fn();
const syncDateMutateAsync = vi.fn();
vi.mock('../../api/hooks/usePlaid', () => ({
  useAssignPlaidAccount: () => ({ mutateAsync: assignMutateAsync, isPending: false }),
  useMapPlaidAccount: () => ({ mutateAsync: assignMutateAsync, isPending: false }),
  useRemapPlaidAccount: () => ({ mutateAsync: remapMutateAsync, isPending: false }),
  useUnmapPlaidAccount: () => ({ mutateAsync: unmapMutateAsync, isPending: false }),
  useUpdateSyncDate: () => ({ mutateAsync: syncDateMutateAsync, isPending: false }),
  usePlaidAccountSuggestions: () => ({ data: { suggestions: [] } }),
}));
vi.mock('../../api/client', async () => {
  const actual = await vi.importActual<typeof import('../../api/client')>('../../api/client');
  return {
    ...actual,
    apiClient: vi.fn((path: string) => Promise.resolve(path.startsWith('/auth/me')
      ? {
          user: { tenantId: 't1' },
          activeTenantId: 't1',
          accessibleTenants: [{ tenantId: 't1', tenantName: 'Acme Books' }, { tenantId: 't2', tenantName: 'Other Client' }],
        }
      : {
          data: [
            { id: 'coa-1', name: 'Checking', accountNumber: '1000', accountType: 'asset', detailType: 'bank', isActive: true, systemTag: null },
            { id: 'coa-2', name: 'Savings', accountNumber: '1010', accountType: 'asset', detailType: 'bank', isActive: true, systemTag: null },
          ],
        })),
  };
});

import { PlaidMappingWizard } from './PlaidMappingWizard';
import { RemapAccountModal } from './RemapAccountModal';

const acct = (id: string, name: string, mapping: PlaidAccount['mapping'] = null): PlaidAccount => ({
  id, plaidItemId: 'item-1', plaidAccountId: `p-${id}`, name, officialName: null, accountType: 'depository',
  accountSubtype: 'checking', mask: '1234', currentBalance: null, availableBalance: null, balanceCurrency: 'USD',
  isActive: true, createdAt: '2026-01-01T00:00:00Z', mapping,
});

beforeEach(() => {
  assignMutateAsync.mockReset();
  remapMutateAsync.mockReset();
  unmapMutateAsync.mockReset();
  syncDateMutateAsync.mockReset();
});

describe('PlaidMappingWizard', () => {
  it('names the current client, offers no Company choice and sends no tenantId', async () => {
    assignMutateAsync.mockResolvedValue({});
    const onComplete = vi.fn();
    renderRoute(<PlaidMappingWizard accounts={[acct('a1', 'Main Checking')]} onClose={() => {}} onComplete={onComplete} />);
    await screen.findByText(/Accounts are mapped to Acme Books\./);
    expect(screen.getByText(/Switch client to map the others/)).toBeInTheDocument();
    expect(screen.queryByText('Company')).toBeNull();

    await screen.findByRole('option', { name: '1000 - Checking' });
    fireEvent.change(screen.getAllByRole('combobox')[0]!, { target: { value: 'coa-1' } });
    fireEvent.click(screen.getByRole('button', { name: /Save & Start Syncing/ }));
    await waitFor(() => expect(assignMutateAsync).toHaveBeenCalledTimes(1));
    const sent = assignMutateAsync.mock.calls[0]![0] as Record<string, unknown>;
    expect(sent).toMatchObject({ accountId: 'a1', coaAccountId: 'coa-1' });
    expect(sent).not.toHaveProperty('tenantId');
  });

  it('keeps a refused account with its reason and still maps the others', async () => {
    assignMutateAsync.mockImplementation((input: { accountId: string }) => (input.accountId === 'a1'
      ? Promise.reject(new Error('This Chart of Accounts entry is already linked to another Plaid account.'))
      : Promise.resolve({})));
    const onComplete = vi.fn();
    renderRoute(
      <PlaidMappingWizard accounts={[acct('a1', 'Main Checking'), acct('a2', 'Rainy Day')]} onClose={() => {}} onComplete={onComplete} />,
    );
    await screen.findAllByRole('option', { name: '1000 - Checking' });
    const selects = screen.getAllByRole('combobox');
    fireEvent.change(selects[0]!, { target: { value: 'coa-1' } });
    fireEvent.change(selects[1]!, { target: { value: 'coa-2' } });
    const save = screen.getByRole('button', { name: /Save & Start Syncing/ });
    fireEvent.click(save);

    await screen.findByText(/Not mapped\. This Chart of Accounts entry is already linked/);
    expect(assignMutateAsync).toHaveBeenCalledTimes(2);
    expect(screen.getByText(/1 account was not mapped/)).toBeInTheDocument();
    // The button is usable again (it used to spin forever) and the window stays open.
    expect(screen.getByRole('button', { name: /Save & Start Syncing/ })).not.toBeDisabled();
    expect(onComplete).not.toHaveBeenCalled();
    // The mapped account moved to "Already Mapped"; Close refreshes the page behind.
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});

describe('RemapAccountModal', () => {
  const mapped = acct('a1', 'Main Checking', {
    id: 'm1', plaidAccountId: 'a1', tenantId: 't1', mappedAccountId: 'coa-1', syncStartDate: '2026-06-01',
    isSyncEnabled: true, mappedBy: 'u1', mappedByName: null, createdAt: '2026-01-01T00:00:00Z',
  });

  it('changing a mapped account calls remap, not assign', async () => {
    remapMutateAsync.mockResolvedValue({});
    const onSaved = vi.fn();
    renderRoute(<RemapAccountModal account={mapped} onClose={() => {}} onSaved={onSaved} />);
    await screen.findByRole('option', { name: '1010 - Savings' });
    const select = screen.getByRole('combobox') as HTMLSelectElement;
    expect(select.value).toBe('coa-1');
    fireEvent.change(select, { target: { value: 'coa-2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Mapping' }));
    await waitFor(() => expect(remapMutateAsync).toHaveBeenCalledWith({ accountId: 'a1', coaAccountId: 'coa-2' }));
    expect(assignMutateAsync).not.toHaveBeenCalled();
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
  });

  it('moving the start date earlier saves it without touching the mapping', async () => {
    syncDateMutateAsync.mockResolvedValue({});
    const onSaved = vi.fn();
    renderRoute(<RemapAccountModal account={mapped} onClose={() => {}} onSaved={onSaved} />);
    const date = await screen.findByLabelText('Import transactions from');
    fireEvent.change(date, { target: { value: '2026-01-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Mapping' }));
    await waitFor(() => expect(syncDateMutateAsync).toHaveBeenCalledWith({ accountId: 'a1', syncStartDate: '2026-01-01' }));
    expect(remapMutateAsync).not.toHaveBeenCalled();
    expect(assignMutateAsync).not.toHaveBeenCalled();
    expect(await screen.findByText(/older transactions are being fetched/)).toBeInTheDocument();
  });

  it('shows the server refusal and stays open', async () => {
    remapMutateAsync.mockRejectedValue(new Error('"Payments Clearing" is a system account and cannot receive a bank feed.'));
    const onSaved = vi.fn();
    renderRoute(<RemapAccountModal account={mapped} onClose={() => {}} onSaved={onSaved} />);
    await screen.findByRole('option', { name: '1010 - Savings' });
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'coa-2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Mapping' }));
    expect(await screen.findByText(/is a system account and cannot receive a bank feed/)).toBeInTheDocument();
    expect(onSaved).not.toHaveBeenCalled();
  });
});
