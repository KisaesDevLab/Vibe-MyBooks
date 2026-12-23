// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Bank Feed Undo on a posted line (owner decision 2026-12-22): confirm, then
// the entry is voided and the line goes back to review; a refusal
// (reconciled, closed period) is explained. A line whose entry was voided or
// changed shows a badge and Review again.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor, within } from '@testing-library/react';
import { renderRoute } from '../../test-utils';
import {
  bankingMocks, accountsMocks, contactsMocks, companyMocks, tagsMocks,
  aiMocks, plaidMocks, transactionsMocks, passthroughMutation,
} from '../../test-mocks';
import { describeUndoFailure, undoConfirmText } from './feedUndo';
import { ApiError } from '../../api/client';

const undoMutate = vi.fn();
const reviewAgainMutate = vi.fn();

const base = {
  tenantId: 't1', bankConnectionId: 'conn-1', feedDate: '2026-06-01', amount: '40.0000',
  suggestedAccountId: null, suggestedAccountName: null, suggestedContactId: null, confidenceScore: null,
  payeeNameOnCheck: null, checkNumber: null, memo: null, bankAccountName: 'Checking', institutionName: 'Test Bank',
  suggestedTagId: null, suggestedTagName: null, lineTags: null, assignedAccountId: null, assignedAccountName: null,
  assignedContactId: null, assignedTagId: null, assignedTagName: null, assignedMemo: null,
};
const feedItems = [
  { ...base, id: 'item-posted', description: 'POSTED VENDOR', originalDescription: 'POSTED VENDOR 1', status: 'categorized', matchedTransactionId: 'txn-1', acceptKind: 'post' },
  { ...base, id: 'item-voided', description: 'VOIDED VENDOR', originalDescription: 'VOIDED VENDOR 1', status: 'categorized', matchedTransactionId: 'txn-2', acceptKind: 'post', entryVoided: true },
  { ...base, id: 'item-old', description: 'OLD VENDOR', originalDescription: 'OLD VENDOR 1', status: 'categorized', matchedTransactionId: 'txn-3', acceptKind: null },
];

vi.mock('../../api/hooks/useBanking', () => ({
  ...bankingMocks(),
  useBankFeed: () => ({ data: { data: feedItems, total: 3 }, isLoading: false, isError: false, isFetching: false, refetch: vi.fn() }),
  useBankFeedCounts: () => ({ data: { waiting: 0, accepted: 3, entryVoided: 1, entryChanged: 0, excluded: 0 } }),
  useUndoFeedItem: () => ({ ...passthroughMutation(), mutate: undoMutate }),
  useReviewFeedItemAgain: () => ({ ...passthroughMutation(), mutate: reviewAgainMutate }),
}));
vi.mock('../../api/hooks/useAccounts', () => accountsMocks());
vi.mock('../../api/hooks/useContacts', () => contactsMocks());
vi.mock('../../api/hooks/useCompany', () => companyMocks());
vi.mock('../../api/hooks/useTags', () => tagsMocks());
vi.mock('../../api/hooks/useAi', () => aiMocks());
vi.mock('../../api/hooks/usePlaid', () => plaidMocks());
vi.mock('../../api/hooks/useTransactions', () => transactionsMocks());
vi.mock('../../api/client', async () => {
  const actual = await vi.importActual<typeof import('../../api/client')>('../../api/client');
  return { ...actual, apiClient: vi.fn().mockResolvedValue({ data: [], connections: [] }) };
});

import { BankFeedPage } from './BankFeedPage';

beforeEach(() => {
  undoMutate.mockReset();
  reviewAgainMutate.mockReset();
  sessionStorage.clear();
});

describe('BankFeedPage — Undo on a posted line', () => {
  it('offers Undo only where there is an undo record, and Review again on a voided entry', () => {
    renderRoute(<BankFeedPage />);
    expect(screen.getAllByRole('button', { name: /^undo$/i })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: /review again/i })).toHaveLength(1);
    expect(screen.getByText('Entry voided')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show entry voided (1)' })).toBeInTheDocument();
  });

  it('asks first, says the entry is voided (not deleted), then sends the line id', async () => {
    undoMutate.mockImplementation((_id: unknown, opts?: { onSuccess?: (r: unknown) => void }) =>
      opts?.onSuccess?.({ undone: [{ id: 'item-posted', kind: 'post', transactionId: 'txn-1', entry: 'voided', undoGroupId: 'g' }], failures: [] }));
    renderRoute(<BankFeedPage />);
    fireEvent.click(screen.getByRole('button', { name: /^undo$/i }));
    expect(undoMutate).not.toHaveBeenCalled();
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toMatch(/is voided: a reversing entry is recorded and nothing is deleted/);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Void and return to review' }));
    await waitFor(() => expect(undoMutate).toHaveBeenCalledTimes(1));
    expect(undoMutate.mock.calls[0]![0]).toBe('item-posted');
    expect(await screen.findByText(/The entry was voided and the bank line is back in review/)).toBeInTheDocument();
  });

  it('explains a refusal for a reconciled entry', async () => {
    undoMutate.mockImplementation((_id: unknown, opts?: { onSuccess?: (r: unknown) => void }) =>
      opts?.onSuccess?.({ undone: [], failures: [{ id: 'item-posted', code: 'FEED_UNDO_RECONCILED', error: 'reconciled' }] }));
    renderRoute(<BankFeedPage />);
    fireEvent.click(screen.getByRole('button', { name: /^undo$/i }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Void and return to review' }));
    expect(await screen.findByText(/part of a completed bank reconciliation\. Undo the reconciliation first/)).toBeInTheDocument();
  });

  it('Review again sends the line id', () => {
    renderRoute(<BankFeedPage />);
    fireEvent.click(screen.getByRole('button', { name: /review again/i }));
    expect(reviewAgainMutate.mock.calls[0]![0]).toBe('item-voided');
  });
});

describe('feed undo wording', () => {
  it('a match is unlinked, a posting is voided', () => {
    expect(undoConfirmText('match').message).toMatch(/entry itself is kept/);
    expect(undoConfirmText('post').message).toMatch(/nothing is deleted/);
    expect(undoConfirmText('transfer').message).toMatch(/Both sides of the transfer/);
  });
  it('names the closed period', () => {
    expect(describeUndoFailure({ code: 'TB_PERIOD_LOCKED', error: 'x' })).toMatch(/dated in a closed period/);
  });
});

// Owner decision 2026-12-22 (third Q&A): Undo in a closed period asks for the
// closing date password (the same prompt as the AJE screens) and is sent
// again with it. Nothing is sent for it before the prompt is answered.
describe('BankFeedPage — Undo in a closed period', () => {
  type Opts = { onSuccess?: (r: unknown) => void; onError?: (e: unknown) => void };
  const locked = (details: Record<string, unknown>) => ({
    undone: [], failures: [{ id: 'item-posted', code: 'TB_PERIOD_LOCKED', error: 'This change was not saved.', details }],
  });
  const done = { undone: [{ id: 'item-posted', kind: 'post', transactionId: 'txn-1', entry: 'voided', undoGroupId: 'g' }], failures: [] };
  const startUndo = () => {
    renderRoute(<BankFeedPage />);
    fireEvent.click(screen.getByRole('button', { name: /^undo$/i }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Void and return to review' }));
  };
  const answer = (value: string) => {
    fireEvent.change(screen.getByLabelText('Closing date password'), { target: { value } });
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Undo' }));
  };

  it('asks for the password, asks again when it is wrong, then undoes with the right one', async () => {
    undoMutate
      .mockImplementationOnce((_a: unknown, o?: Opts) => o?.onSuccess?.(locked({ lockDate: '2026-08-05', closingPasswordRequired: true, canOverride: false })))
      .mockImplementationOnce((_a: unknown, o?: Opts) => o?.onError?.(new ApiError('The closing date password is not correct.', 'CLOSING_PASSWORD_INVALID', undefined, 403)))
      .mockImplementationOnce((_a: unknown, o?: Opts) => o?.onSuccess?.(done));
    startUndo();
    expect(await screen.findByText('Closed period')).toBeInTheDocument();
    expect(screen.getByText(/books are closed through 2026-08-05/)).toBeInTheDocument();
    // The first request was the bare line id: no password, no override.
    expect(undoMutate.mock.calls[0]![0]).toBe('item-posted');

    answer('not-it');
    await waitFor(() => expect(undoMutate).toHaveBeenCalledTimes(2));
    expect(undoMutate.mock.calls[1]![0]).toEqual({ id: 'item-posted', closingPassword: 'not-it' });
    expect(await screen.findByText('That closing date password is not correct.')).toBeInTheDocument();

    answer('close-2026');
    await waitFor(() => expect(undoMutate).toHaveBeenCalledTimes(3));
    expect(undoMutate.mock.calls[2]![0]).toEqual({ id: 'item-posted', closingPassword: 'close-2026' });
    expect(await screen.findByText(/The entry was voided and the bank line is back in review/)).toBeInTheDocument();
    expect(screen.queryByText('Closed period')).toBeNull();
  });

  it('with no password set, staff confirm and no password is sent', async () => {
    undoMutate
      .mockImplementationOnce((_a: unknown, o?: Opts) => o?.onSuccess?.(locked({ lockDate: '2026-08-05', closingPasswordRequired: false, canOverride: true })))
      .mockImplementationOnce((_a: unknown, o?: Opts) => o?.onSuccess?.(done));
    startUndo();
    expect(await screen.findByText('Closed period')).toBeInTheDocument();
    expect(screen.queryByLabelText('Closing date password')).toBeNull();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(undoMutate).toHaveBeenCalledTimes(2));
    expect(undoMutate.mock.calls[1]![0]).toEqual({ id: 'item-posted', overrideConfirmed: true });
  });

  it('a closed period nobody here can open is explained, with no prompt', async () => {
    undoMutate.mockImplementation((_a: unknown, o?: Opts) => o?.onSuccess?.(locked({ closingPasswordRequired: false, canOverride: false })));
    startUndo();
    expect(await screen.findByText(/dated in a closed period/)).toBeInTheDocument();
    expect(screen.queryByText('Closed period')).toBeNull();
    expect(undoMutate).toHaveBeenCalledTimes(1);
  });
});
