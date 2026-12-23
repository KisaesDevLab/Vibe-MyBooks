// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Client connection invites on Bank Connections: the list sits below the
// connections, and filters/paging are passed to the server query.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor, within } from '@testing-library/react';
import { renderRoute } from '../../test-utils';
import { bankingMocks, plaidMocks, passthroughQuery, passthroughMutation } from '../../test-mocks';
import type { BankConnectInviteFilters, BankConnectInviteRow } from '../../api/hooks/useBankConnectInvites';

vi.mock('../../api/hooks/useBanking', () => bankingMocks());
vi.mock('../../api/hooks/usePlaid', () => ({
  ...plaidMocks(),
  usePlaidItems: passthroughQuery({
    items: [{ id: 'item-1', institutionName: 'First Bank', itemStatus: 'active', accounts: [], hiddenAccountCount: 0, lastSyncAt: null }],
  }),
}));
vi.mock('../../api/hooks/useFeatureFlag', () => ({ useFeatureFlag: () => true, useFeatureFlags: () => ({ data: {} }) }));
vi.mock('../../api/client', async () => {
  const actual = await vi.importActual<typeof import('../../api/client')>('../../api/client');
  return { ...actual, apiClient: vi.fn().mockResolvedValue({ data: [], connections: [] }) };
});

function row(i: number, over: Partial<BankConnectInviteRow> = {}): BankConnectInviteRow {
  return {
    id: `inv-${i}`, kind: 'connect', autoSent: false, recipientName: `Client ${i}`,
    recipientEmail: `c${i}@example.com`, recipientPhone: null, status: 'sent', sentVia: 'email',
    sentAt: '2026-09-19T12:00:00Z', expiresAt: '2026-09-26T12:00:00Z', viewedAt: null,
    connectedAt: null, connectedPlaidItemId: null, connectionsCount: 0, createdByName: null, ...over,
  };
}

const calls: BankConnectInviteFilters[] = [];
const resendMutate = vi.fn();
const all = Array.from({ length: 23 }, (_, i) => row(i + 1, i === 0 ? { recipientName: 'Harrish', kind: 'repair' } : {}));

vi.mock('../../api/hooks/useBankConnectInvites', () => ({
  useBankConnectInvites: (f: BankConnectInviteFilters) => {
    calls.push(f);
    let rows = all;
    if (f.kind) rows = rows.filter((r) => r.kind === f.kind);
    if (f.search) rows = rows.filter((r) => r.recipientName.toLowerCase().includes(f.search!.toLowerCase()));
    const offset = f.offset ?? 0;
    return { data: { invites: rows.slice(offset, offset + (f.limit ?? 50)), total: rows.length }, isLoading: false };
  },
  useResendBankConnectInvite: () => ({ ...passthroughMutation(), mutate: resendMutate }),
  useRevokeBankConnectInvite: passthroughMutation,
}));

import { BankConnectionsPage } from './BankConnectionsPage';

describe('Client connection invites card', () => {
  beforeEach(() => { calls.length = 0; resendMutate.mockReset(); });

  it('renders below the bank connections', () => {
    renderRoute(<BankConnectionsPage />);
    const invites = screen.getByText('Client connection invites');
    const plaid = screen.getByText('Connected via Plaid');
    // eslint-disable-next-line no-bitwise
    expect(plaid.compareDocumentPosition(invites) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('shows 10 per page and pages through the rest', () => {
    renderRoute(<BankConnectionsPage />);
    expect(screen.getAllByText(/^Client \d+$|^Harrish$/)).toHaveLength(10);
    expect(screen.getByText(/Showing 1-10 of 23 invites/)).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Next page'));
    expect(calls.at(-1)).toMatchObject({ limit: 10, offset: 10 });
  });

  it('passes type and search filters to the server query and can clear them', async () => {
    renderRoute(<BankConnectionsPage />);
    fireEvent.change(screen.getByLabelText('Filter by type'), { target: { value: 'repair' } });
    expect(calls.at(-1)).toMatchObject({ kind: 'repair', offset: 0 });
    expect(screen.getByText('Harrish')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Filter by status'), { target: { value: 'open' } });
    expect(calls.at(-1)).toMatchObject({ kind: 'repair', status: 'open' });

    fireEvent.change(screen.getByLabelText('Search invites'), { target: { value: 'nobody' } });
    // Filter inputs commit on Enter / blur, not per keystroke.
    fireEvent.keyDown(screen.getByLabelText('Search invites'), { key: 'Enter' });
    await waitFor(() => expect(calls.at(-1)).toMatchObject({ search: 'nobody' }));
    expect(screen.getByText('No invites match these filters.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    await waitFor(() => expect(screen.getByText(/Showing 1-10 of 23 invites/)).toBeTruthy());
    expect(calls.at(-1)).not.toHaveProperty('kind');
  });
});

// Owner decisions 2026-12-22 (third Q&A): Resend asks first (it replaces the
// link the client has), and with no mail service the new link is shown once
// to copy instead of a "re-sent" message.
describe('Client connection invites card: Resend', () => {
  type Opts = { onSuccess?: (r: unknown) => void; onError?: (e: unknown) => void };
  beforeEach(() => { calls.length = 0; resendMutate.mockReset(); });

  const clickResendAndConfirm = () => {
    fireEvent.click(screen.getAllByRole('button', { name: 'Resend' })[0]!);
    const dialog = screen.getByRole('dialog');
    expect(resendMutate).not.toHaveBeenCalled();
    expect(dialog.textContent).toMatch(/the link they have now stops working/);
    // The confirmation does not promise an email.
    expect(dialog.textContent).toMatch(/If email or text messaging is not set up on this server, nothing is sent/);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Make new link' }));
  };

  it('asks first; Cancel sends nothing', () => {
    renderRoute(<BankConnectionsPage />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Resend' })[0]!);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    expect(resendMutate).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('delivered: says how it was re-sent', async () => {
    resendMutate.mockImplementation((_id: unknown, o?: Opts) => o?.onSuccess?.({ channels: ['email'], delivered: true }));
    renderRoute(<BankConnectionsPage />);
    clickResendAndConfirm();
    expect(resendMutate.mock.calls[0]![0]).toBe('inv-1');
    expect(await screen.findByText(/Invite re-sent via email/)).toBeTruthy();
    expect(screen.queryByLabelText('Link for the client')).toBeNull();
  });

  it('not delivered: shows the new link to copy, once, and never says it was sent', async () => {
    resendMutate.mockImplementation((_id: unknown, o?: Opts) => o?.onSuccess?.({
      channels: [], delivered: false, notConfigured: ['email'], link: 'https://books.example.com/connect/abc123',
    }));
    renderRoute(<BankConnectionsPage />);
    clickResendAndConfirm();
    const field = await screen.findByLabelText('Link for the client') as HTMLInputElement;
    expect(field.value).toBe('https://books.example.com/connect/abc123');
    expect(field.readOnly).toBe(true);
    const box = screen.getByRole('dialog');
    expect(box.textContent).toMatch(/Email is not set up\. Copy this link and send it to Harrish yourself\./);
    expect(box.textContent).toMatch(/The link made before no longer works/);
    expect(screen.queryByText(/re-sent/i)).toBeNull();
    fireEvent.click(within(box).getByRole('button', { name: 'Done' }));
    // Gone for good: nothing on the page still holds the link.
    expect(screen.queryByLabelText('Link for the client')).toBeNull();
    expect(document.body.textContent).not.toContain('/connect/abc123');
  });

  it('an invite that was never sent is listed as such', () => {
    all[1] = row(2, { sentVia: 'link' });
    renderRoute(<BankConnectionsPage />);
    expect(screen.getByText('not sent')).toBeTruthy();
    expect(screen.getByText(/link copied by staff/)).toBeTruthy();
    const line = screen.getByText(/^created /).closest('div')!;
    expect(line.textContent).toMatch(/Client 2/);
    // Nothing on that row says "sent" on its own.
    expect(line.textContent!.replace('not sent', '')).not.toMatch(/\bsent\b/);
    all[1] = row(2);
  });
});
