// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Per-row Payee and Category columns on both Uncategorized tabs.
//
// The load-bearing assertion is that picking a category posts NOTHING. A row
// leaving the list the moment a dropdown closed would read as an accidental
// posting, and a mis-click would already be in the books. The pick is a draft
// until that row's Save is pressed. The payee follows the same rule, and the
// row's one Save commits the payee first, then the category.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor, within } from '@testing-library/react';
import { renderRoute } from '../../../test-utils';
import { ApiError } from '../../../api/client';
import {
  accountsMocks, companyMocks, contactsMocks, passthroughMutation,
} from '../../../test-mocks';

const clearMutate = vi.fn();
const bulkCategorizeMutate = vi.fn();
const postToSuspenseMutate = vi.fn();
const setSuspensePayeeMutate = vi.fn();
const setFeedPayeeMutate = vi.fn();
const bulkSetFeedPayeeMutate = vi.fn();
const approveMutateAsync = vi.fn();
const dismissMutate = vi.fn();
// The last options each list hook was called with — how a sort click is observed.
let lastSuspenseOpts: Record<string, unknown> = {};
let lastSuggestionOpts: Record<string, unknown> = {};
let lastUnpostedOpts: Record<string, unknown> = {};

const suspenseRow = {
  transactionId: 'txn-1',
  txnDate: '2026-08-28',
  txnType: 'expense',
  txnNumber: null,
  memo: 'Check 1814 - ELITE',
  contactId: null,
  contactName: null,
  checkNumber: 1814,
  payeeNameOnCheck: 'ELITE',
  amount: '3337.64',
  suspenseLineCount: 1,
  isSplit: false,
  source: 'bank_feed',
  attachmentCount: 0,
  attachableType: 'expense',
  bankFeedItemId: null,
};

const unpostedRow = {
  id: 'feed-1',
  feedDate: '2026-08-28',
  description: 'MYSTERY VENDOR',
  amount: '42.5000',
  checkNumber: 3607,
  payeeNameOnCheck: 'Acme Supply Co',
  assignedContactId: null,
  assignedContactName: null,
  suggestedContactId: null,
  suggestedContactName: null,
  attachmentCount: 0,
};

const suggestionRow = {
  id: 'sug-1',
  targetKind: 'bank_feed_item',
  targetId: 'feed-1',
  suggestedAccountId: null,
  suggestedLabel: 'Not sure',
  clientNote: 'Parts for the Henderson repair',
  isPersonal: false,
  status: 'pending',
  submittedAt: '2026-08-28T10:00:00.000Z',
  reviewedAt: null,
  contactName: 'Cli Ent',
  snapshotAmount: '42.50',
  snapshotDate: '2026-08-28',
  snapshotDescription: 'MYSTERY VENDOR',
  driftedFields: [],
  isStale: false,
};

vi.mock('../../../api/hooks/useUncategorized', () => ({
  useUncategorizedMode: () => ({ data: { mode: 'review', managedByFirm: true, firmName: 'Test Firm', canReview: true }, isLoading: false, isError: false }),
  useSuspenseSummary: () => ({ data: undefined, isLoading: false, isError: false }),
  useInSuspense: (opts: Record<string, unknown>) => {
    lastSuspenseOpts = opts;
    return {
      data: { rows: [suspenseRow], total: 1, suspenseAccountId: 'acct-suspense' },
      isLoading: false, isError: false, refetch: vi.fn(),
    };
  },
  useUnpostedFeed: (opts: Record<string, unknown>) => {
    lastUnpostedOpts = opts;
    return {
      data: { items: [unpostedRow], total: 1 },
      isLoading: false, isError: false, refetch: vi.fn(),
    };
  },
  useSuggestions: (opts: Record<string, unknown>) => {
    lastSuggestionOpts = opts;
    return {
      data: { rows: [suggestionRow], total: 1 },
      isLoading: false, isError: false, refetch: vi.fn(),
    };
  },
  useClearSuspense: () => ({ ...passthroughMutation(), mutate: clearMutate }),
  usePostToSuspense: () => ({ ...passthroughMutation(), mutate: postToSuspenseMutate }),
  useSetSuspensePayee: () => ({ ...passthroughMutation(), mutate: setSuspensePayeeMutate }),
  useSetFeedItemPayee: () => ({ ...passthroughMutation(), mutate: setFeedPayeeMutate }),
  useBulkSetFeedPayee: () => ({ ...passthroughMutation(), mutate: bulkSetFeedPayeeMutate }),
  useApproveSuggestions: () => ({ ...passthroughMutation(), mutateAsync: approveMutateAsync }),
  useRejectSuggestions: passthroughMutation,
  useMarkSuggestionsReviewed: passthroughMutation,
  useDismissSuggestions: () => ({ ...passthroughMutation(), mutate: dismissMutate }),
  // The In suspense tab mounts the "Ask the client" modal closed; its hooks
  // are called (hooks always are) but disabled, so an inert stub is enough.
  useHelpRecipients: () => ({ data: undefined, isLoading: false, isError: false, refetch: vi.fn() }),
  useSendHelpRequest: passthroughMutation,
}));
vi.mock('../../../api/hooks/useBanking', () => ({
  useBulkCategorize: () => ({ ...passthroughMutation(), mutate: bulkCategorizeMutate }),
}));
// The picker needs something to find. No accountNumber, so the option's
// visible text is the plain name.
vi.mock('../../../api/hooks/useAccounts', () => ({
  ...accountsMocks(),
  useAccounts: () => ({
    data: {
      data: [{ id: 'acct-1', name: 'Rent', accountType: 'expense', accountNumber: null, isActive: true }],
      total: 1,
    },
    isLoading: false,
    isError: false,
  }),
}));
// The payee picker needs someone to find. A default expense account on the
// contact is what prefills the row's Category draft when it is picked.
vi.mock('../../../api/hooks/useContacts', () => ({
  ...contactsMocks(),
  useContacts: () => ({
    data: {
      data: [{ id: 'contact-1', displayName: 'Acme Supply Co', contactType: 'vendor', defaultExpenseAccountId: 'acct-1', defaultTagId: null }],
      total: 1,
    },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
}));
vi.mock('../../../api/hooks/useCompany', () => companyMocks());

import { InSuspenseTab } from './InSuspenseTab';
import { NotPostedTab } from './NotPostedTab';
import { ClientSuggestedTab } from './ClientSuggestedTab';

beforeEach(() => {
  clearMutate.mockClear();
  bulkCategorizeMutate.mockClear();
  postToSuspenseMutate.mockClear();
  setSuspensePayeeMutate.mockReset();
  setFeedPayeeMutate.mockReset();
  bulkSetFeedPayeeMutate.mockReset();
  approveMutateAsync.mockReset();
  approveMutateAsync.mockResolvedValue({ approved: ['sug-1'], failed: [] });
  dismissMutate.mockReset();
});

/** Resolve a payee write the way the real mutation would: success, one row. */
function payeeSaveSucceeds(mock: ReturnType<typeof vi.fn>) {
  mock.mockImplementation(
    (_args: unknown, opts?: { onSuccess?: (r: unknown) => void }) =>
      opts?.onSuccess?.({ updated: 1, skipped: [] }),
  );
}

/**
 * The picker is a SearchableDropdown, not a <select>, so drive it the way a
 * person does: type into it, then click the option.
 */
async function pickCategory(index = 0) {
  const inputs = screen.getAllByPlaceholderText(/search accounts/i);
  fireEvent.focus(inputs[index]!);
  fireEvent.change(inputs[index]!, { target: { value: 'Rent' } });
  const option = await waitFor(() => screen.getByText('Rent'));
  fireEvent.click(option);
}

/**
 * Contact searches on either tab: index 0 is the toolbar's Set payee picker,
 * index 1 the first row's. Like the account picker, drive it by typing.
 */
async function pickPayee(index = 1) {
  const inputs = screen.getAllByPlaceholderText(/search contacts/i);
  fireEvent.focus(inputs[index]!);
  fireEvent.change(inputs[index]!, { target: { value: 'Acme' } });
  const option = await waitFor(() => screen.getByText('Acme Supply Co'));
  fireEvent.click(option);
}

describe('In suspense — per-row Category', () => {
  it('renders a Category column with the shared account picker', () => {
    renderRoute(<InSuspenseTab />);
    expect(screen.getByRole('columnheader', { name: 'Category' })).toBeTruthy();
    // One in the bulk toolbar, one on the row.
    expect(screen.getAllByPlaceholderText(/search accounts/i).length).toBeGreaterThan(1);
  });

  it('picking a category posts nothing and marks the row unsaved', async () => {
    renderRoute(<InSuspenseTab />);
    await pickCategory(1);
    expect(clearMutate).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /save this row/i })).toBeTruthy();
    expect(screen.getByText(/not saved until you press/i)).toBeTruthy();
  });

  it('Save sends just that one transaction', async () => {
    renderRoute(<InSuspenseTab />);
    await pickCategory(1);
    fireEvent.click(screen.getByRole('button', { name: /save this row/i }));
    await waitFor(() => expect(clearMutate).toHaveBeenCalledTimes(1));
    expect(clearMutate.mock.calls[0]![0].transactionIds).toEqual(['txn-1']);
    expect(clearMutate.mock.calls[0]![0].accountId).toBe('acct-1');
  });

  it('keeps the draft when the ledger refuses the move', async () => {
    clearMutate.mockImplementationOnce(
      (_args: unknown, opts?: { onSuccess?: (r: unknown) => void }) =>
        opts?.onSuccess?.({ updated: 0, skipped: [{ id: 'txn-1', reason: 'period locked' }] }),
    );
    renderRoute(<InSuspenseTab />);
    await pickCategory(1);
    fireEvent.click(screen.getByRole('button', { name: /save this row/i }));
    // Nothing moved, so the picker must not clear itself and hide the problem.
    await waitFor(() => expect(clearMutate).toHaveBeenCalled());
    expect(screen.getByRole('button', { name: /save this row/i })).toBeTruthy();
  });
});

describe('In suspense — per-row Payee', () => {
  it('shows the check-image payee as a hint under an empty picker', () => {
    renderRoute(<InSuspenseTab />);
    expect(screen.getByRole('columnheader', { name: 'Payee' })).toBeTruthy();
    // One in the toolbar (Set payee), one on the row.
    expect(screen.getAllByPlaceholderText(/search contacts/i).length).toBe(2);
    expect(screen.getByText(/on the check: ELITE/i)).toBeTruthy();
  });

  it('picking a payee writes nothing until Save, then saves the payee alone and keeps the row', async () => {
    payeeSaveSucceeds(setSuspensePayeeMutate);
    renderRoute(<InSuspenseTab />);
    await pickPayee();
    expect(setSuspensePayeeMutate).not.toHaveBeenCalled();
    expect(clearMutate).not.toHaveBeenCalled();
    expect(screen.getByText(/not saved until you press/i)).toBeTruthy();

    // Picking Acme prefilled its default expense account as the category
    // draft; drop it so this Save is a payee-only save.
    const inputs = screen.getAllByPlaceholderText(/search accounts/i);
    expect((inputs[1] as HTMLInputElement).value).toBe('Rent');
    fireEvent.change(inputs[1]!, { target: { value: '' } });

    fireEvent.click(screen.getByRole('button', { name: /save this row/i }));
    await waitFor(() => expect(setSuspensePayeeMutate).toHaveBeenCalledTimes(1));
    expect(setSuspensePayeeMutate.mock.calls[0]![0]).toEqual({ transactionIds: ['txn-1'], contactId: 'contact-1' });
    // A payee is header-level: nothing posts, nothing leaves suspense.
    expect(clearMutate).not.toHaveBeenCalled();
  });

  it('with both picked, Save writes the payee first and then clears suspense', async () => {
    payeeSaveSucceeds(setSuspensePayeeMutate);
    renderRoute(<InSuspenseTab />);
    await pickPayee();
    // The contact's default expense account became the category draft.
    fireEvent.click(screen.getByRole('button', { name: /save this row/i }));
    await waitFor(() => expect(clearMutate).toHaveBeenCalledTimes(1));
    expect(setSuspensePayeeMutate).toHaveBeenCalledTimes(1);
    expect(setSuspensePayeeMutate.mock.invocationCallOrder[0]!).toBeLessThan(clearMutate.mock.invocationCallOrder[0]!);
    expect(clearMutate.mock.calls[0]![0]).toEqual({ transactionIds: ['txn-1'], accountId: 'acct-1' });
  });

  it('a payee refusal stops before the category is posted', async () => {
    setSuspensePayeeMutate.mockImplementation(
      (_args: unknown, opts?: { onSuccess?: (r: unknown) => void }) =>
        opts?.onSuccess?.({ updated: 0, skipped: [{ id: 'txn-1', reason: 'voided' }] }),
    );
    renderRoute(<InSuspenseTab />);
    await pickPayee();
    fireEvent.click(screen.getByRole('button', { name: /save this row/i }));
    await waitFor(() => expect(setSuspensePayeeMutate).toHaveBeenCalled());
    expect(clearMutate).not.toHaveBeenCalled();
    // Both drafts survive so the person can see what was refused.
    expect(screen.getByRole('button', { name: /save this row/i })).toBeTruthy();
  });
});

describe('In suspense — sorting and bulk Set payee', () => {
  it('sorts on the server: a header click asks the list for that column, a second click flips it', () => {
    renderRoute(<InSuspenseTab />);
    expect(lastSuspenseOpts['sortBy']).toBeUndefined();
    fireEvent.click(screen.getByRole('button', { name: /^in suspense/i }));
    expect(lastSuspenseOpts).toMatchObject({ sortBy: 'amount', sortDir: 'asc', offset: 0 });
    fireEvent.click(screen.getByRole('button', { name: /^in suspense/i }));
    expect(lastSuspenseOpts).toMatchObject({ sortBy: 'amount', sortDir: 'desc' });
    fireEvent.click(screen.getByRole('button', { name: /^payee/i }));
    expect(lastSuspenseOpts).toMatchObject({ sortBy: 'payee', sortDir: 'asc' });
  });

  it('Set payee puts the toolbar contact on every ticked row, through the same bulk endpoint', async () => {
    payeeSaveSucceeds(setSuspensePayeeMutate);
    renderRoute(<InSuspenseTab />);
    const button = screen.getByRole('button', { name: /set payee/i });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByLabelText(/select check 1814/i));
    await pickPayee(0);
    fireEvent.click(screen.getByRole('button', { name: /set payee/i }));
    await waitFor(() => expect(setSuspensePayeeMutate).toHaveBeenCalledTimes(1));
    expect(setSuspensePayeeMutate.mock.calls[0]![0]).toEqual({ transactionIds: ['txn-1'], contactId: 'contact-1' });
    // Header-level: nothing posts, nothing leaves suspense.
    expect(clearMutate).not.toHaveBeenCalled();
  });
});

describe('Not posted — per-row Category', () => {
  it('picking a category posts nothing until Save', async () => {
    renderRoute(<NotPostedTab />);
    expect(screen.getByRole('columnheader', { name: 'Category' })).toBeTruthy();
    await pickCategory(1);
    expect(bulkCategorizeMutate).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /save this row/i }));
    await waitFor(() => expect(bulkCategorizeMutate).toHaveBeenCalledTimes(1));
    expect(bulkCategorizeMutate.mock.calls[0]![0].feedItemIds).toEqual(['feed-1']);
  });
});

describe('Not posted — per-row Payee', () => {
  it('saving a payee alone writes the feed line and posts nothing', async () => {
    payeeSaveSucceeds(setFeedPayeeMutate);
    renderRoute(<NotPostedTab />);
    expect(screen.getByText(/on the check: Acme Supply Co/i)).toBeTruthy();
    await pickPayee();
    expect(setFeedPayeeMutate).not.toHaveBeenCalled();

    // Drop the prefilled category so only the payee is saved.
    const inputs = screen.getAllByPlaceholderText(/search accounts/i);
    fireEvent.change(inputs[1]!, { target: { value: '' } });

    fireEvent.click(screen.getByRole('button', { name: /save this row/i }));
    await waitFor(() => expect(setFeedPayeeMutate).toHaveBeenCalledTimes(1));
    expect(setFeedPayeeMutate.mock.calls[0]![0]).toEqual({ feedItemId: 'feed-1', contactId: 'contact-1' });
    expect(bulkCategorizeMutate).not.toHaveBeenCalled();
  });

  it('with both picked, the payee is written first and rides along on the categorize', async () => {
    payeeSaveSucceeds(setFeedPayeeMutate);
    renderRoute(<NotPostedTab />);
    await pickPayee();
    fireEvent.click(screen.getByRole('button', { name: /save this row/i }));
    await waitFor(() => expect(bulkCategorizeMutate).toHaveBeenCalledTimes(1));
    expect(setFeedPayeeMutate).toHaveBeenCalledTimes(1);
    expect(setFeedPayeeMutate.mock.invocationCallOrder[0]!).toBeLessThan(bulkCategorizeMutate.mock.invocationCallOrder[0]!);
    expect(bulkCategorizeMutate.mock.calls[0]![0]).toEqual({ feedItemIds: ['feed-1'], accountId: 'acct-1', contactId: 'contact-1' });
  });
});

describe('Not posted — sorting and bulk Set payee', () => {
  it('sorts on the server by the whitelisted feed keys', () => {
    renderRoute(<NotPostedTab />);
    expect(lastUnpostedOpts['sortBy']).toBeUndefined();
    fireEvent.click(screen.getByRole('button', { name: /^description/i }));
    expect(lastUnpostedOpts).toMatchObject({ sortBy: 'description', sortDir: 'asc', offset: 0 });
    fireEvent.click(screen.getByRole('button', { name: /^ref/i }));
    expect(lastUnpostedOpts).toMatchObject({ sortBy: 'checkNumber', sortDir: 'asc' });
  });

  it('Set payee writes the ticked lines without staging or posting them', async () => {
    payeeSaveSucceeds(bulkSetFeedPayeeMutate);
    renderRoute(<NotPostedTab />);
    fireEvent.click(screen.getByLabelText(/select MYSTERY VENDOR/i));
    await pickPayee(0);
    fireEvent.click(screen.getByRole('button', { name: /set payee/i }));
    await waitFor(() => expect(bulkSetFeedPayeeMutate).toHaveBeenCalledTimes(1));
    expect(bulkSetFeedPayeeMutate.mock.calls[0]![0]).toEqual({ feedItemIds: ['feed-1'], contactId: 'contact-1' });
    expect(bulkCategorizeMutate).not.toHaveBeenCalled();
    expect(postToSuspenseMutate).not.toHaveBeenCalled();
  });
});

describe('Client suggested — the client note', () => {
  it('gives the note its own column, in full', () => {
    renderRoute(<ClientSuggestedTab />);
    expect(screen.getByRole('columnheader', { name: 'Note' })).toBeTruthy();
    // Shown whole, not as grey subtext under the category.
    expect(screen.getByText('Parts for the Henderson repair')).toBeTruthy();
  });
});

describe('Client suggested — sorting', () => {
  it('sorts on the server: a header click asks the list for that column, a second click flips it', () => {
    renderRoute(<ClientSuggestedTab />);
    expect(lastSuggestionOpts['sortBy']).toBeUndefined();
    fireEvent.click(screen.getByRole('button', { name: /^amount/i }));
    expect(lastSuggestionOpts).toMatchObject({ sortBy: 'amount', sortDir: 'asc', offset: 0 });
    fireEvent.click(screen.getByRole('button', { name: /^amount/i }));
    expect(lastSuggestionOpts).toMatchObject({ sortBy: 'amount', sortDir: 'desc' });
    fireEvent.click(screen.getByRole('button', { name: /^suggested/i }));
    expect(lastSuggestionOpts).toMatchObject({ sortBy: 'suggested', sortDir: 'asc' });
  });
});

describe('Client suggested — inline category + payee, per-row approve and dismiss', () => {
  it('edits the category in place and approves just that row with it', async () => {
    renderRoute(<ClientSuggestedTab />);
    // The client said "Not sure": their words stay visible, and the row
    // cannot post until a category is picked.
    expect(screen.getByText('Client said: Not sure')).toBeTruthy();
    const approveRow = screen.getByRole('button', { name: /approve suggestion from cli ent/i });
    expect((approveRow as HTMLButtonElement).disabled).toBe(true);

    await pickCategory(1); // 0 = toolbar override, 1 = the row
    expect(approveMutateAsync).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /approve suggestion from cli ent/i }));
    await waitFor(() => expect(approveMutateAsync).toHaveBeenCalledTimes(1));
    expect(approveMutateAsync.mock.calls[0]![0]).toEqual({
      ids: ['sug-1'], overrideAccountId: 'acct-1', overrideContactId: undefined, confirmDrift: false,
    });
  });

  it('carries a row payee edit into the bulk Approve', async () => {
    renderRoute(<ClientSuggestedTab />);
    await pickCategory(1);
    await pickPayee(1); // 0 = toolbar override payee, 1 = the row
    fireEvent.click(screen.getByLabelText(/select suggestion from cli ent/i));
    fireEvent.click(screen.getByRole('button', { name: /^approve$/i }));
    await waitFor(() => expect(approveMutateAsync).toHaveBeenCalledTimes(1));
    expect(approveMutateAsync.mock.calls[0]![0]).toMatchObject({
      ids: ['sug-1'], overrideAccountId: 'acct-1', overrideContactId: 'contact-1',
    });
  });

  it('dismisses after a confirm, without approving', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderRoute(<ClientSuggestedTab />);
    fireEvent.click(screen.getByRole('button', { name: /dismiss suggestion from cli ent/i }));
    expect(confirm).toHaveBeenCalled();
    expect(dismissMutate).toHaveBeenCalledTimes(1);
    expect(dismissMutate.mock.calls[0]![0]).toEqual({ ids: ['sug-1'] });
    expect(approveMutateAsync).not.toHaveBeenCalled();
    confirm.mockRestore();
  });

  it('does nothing when the dismiss confirm is cancelled', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    renderRoute(<ClientSuggestedTab />);
    fireEvent.click(screen.getByRole('button', { name: /dismiss suggestion from cli ent/i }));
    expect(dismissMutate).not.toHaveBeenCalled();
    confirm.mockRestore();
  });
});

// A closed period arrives inside a 200 as failures[]; the page must say so
// instead of "already handled" or a success count (training pass 0.9.247).
describe('Not posted — refused lines are explained', () => {
  const locked = {
    categorized: 0,
    failures: [{ id: 'feed-1', error: 'Transactions dated on or before 2026-08-31 are locked.', code: 'TB_PERIOD_LOCKED' }],
  };

  it('row Save names the locked period, not "already handled"', async () => {
    bulkCategorizeMutate.mockImplementation(
      (_args: unknown, opts?: { onSuccess?: (r: unknown) => void }) => opts?.onSuccess?.(locked),
    );
    renderRoute(<NotPostedTab />);
    await pickCategory(1);
    fireEvent.click(screen.getByRole('button', { name: /save this row/i }));
    await waitFor(() => expect(screen.getByText(/locked period/i)).toBeTruthy());
    expect(screen.queryByText(/already handled/i)).toBeNull();
    bulkCategorizeMutate.mockReset();
  });

  it('toolbar Categorize asks first, then reports the refusal', async () => {
    bulkCategorizeMutate.mockImplementation(
      (_args: unknown, opts?: { onSuccess?: (r: unknown) => void }) => opts?.onSuccess?.(locked),
    );
    renderRoute(<NotPostedTab />);
    fireEvent.click(screen.getByRole('checkbox', { name: /select mystery vendor/i }));
    await pickCategory(0);
    fireEvent.click(screen.getByRole('button', { name: /^categorize$/i }));
    // Nothing posts until the confirmation is answered.
    expect(bulkCategorizeMutate).not.toHaveBeenCalled();
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toMatch(/1 line\(s\) will post/i);
    fireEvent.click(screen.getAllByRole('button', { name: /^categorize$/i }).at(-1)!);
    await waitFor(() => expect(bulkCategorizeMutate).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByText(/1 not posted: .*locked period/i)).toBeTruthy());
    bulkCategorizeMutate.mockReset();
  });
});

// Owner decision 2026-12-22 (third Q&A): a line dated in the closed period
// asks for the closing date password (the same prompt as the AJE screens)
// and the refused lines are sent again with it. No password is ever sent
// before the prompt is answered, and none at all when the company has none.
describe('Not posted — closed period asks for the closing date password', () => {
  type Opts = { onSuccess?: (r: unknown) => void; onError?: (e: unknown) => void };
  const lockedWith = (details: Record<string, unknown>) => ({
    id: 'feed-1', error: 'This change was not saved. This period was closed on 2026-08-31.', code: 'TB_PERIOD_LOCKED', details,
  });
  const needsPassword = lockedWith({ lockDate: '2026-08-31', closingPasswordRequired: true, canOverride: false });
  const needsConfirm = lockedWith({ lockDate: '2026-08-31', closingPasswordRequired: false, canOverride: true });

  const typePassword = (value: string) => {
    fireEvent.change(screen.getByLabelText('Closing date password'), { target: { value } });
    fireEvent.click(screen.getByRole('button', { name: 'Post' }));
  };

  it('row Save: asks, then sends the same line again with the password', async () => {
    bulkCategorizeMutate
      .mockImplementationOnce((_a: unknown, o?: Opts) => o?.onSuccess?.({ categorized: 0, failures: [needsPassword] }))
      .mockImplementationOnce((_a: unknown, o?: Opts) => o?.onSuccess?.({ categorized: 1, failures: [] }));
    renderRoute(<NotPostedTab />);
    await pickCategory(1);
    fireEvent.click(screen.getByRole('button', { name: /save this row/i }));
    await waitFor(() => expect(screen.getByText('Closed period')).toBeTruthy());
    expect(screen.getByText(/books are closed through 2026-08-31/)).toBeTruthy();
    // The first request carried no password and no override.
    expect(bulkCategorizeMutate.mock.calls[0]![0]).toEqual({ feedItemIds: ['feed-1'], accountId: 'acct-1' });

    typePassword('close-2026');
    await waitFor(() => expect(bulkCategorizeMutate).toHaveBeenCalledTimes(2));
    expect(bulkCategorizeMutate.mock.calls[1]![0]).toEqual({ feedItemIds: ['feed-1'], accountId: 'acct-1', closingPassword: 'close-2026' });
    await waitFor(() => expect(screen.getByText(/The line has posted/)).toBeTruthy());
    expect(screen.queryByText('Closed period')).toBeNull();
    bulkCategorizeMutate.mockReset();
  });

  it('toolbar Categorize with no password set: staff confirm, and no password is sent', async () => {
    bulkCategorizeMutate
      .mockImplementationOnce((_a: unknown, o?: Opts) => o?.onSuccess?.({ categorized: 0, failures: [needsConfirm] }))
      .mockImplementationOnce((_a: unknown, o?: Opts) => o?.onSuccess?.({ categorized: 1, failures: [] }));
    renderRoute(<NotPostedTab />);
    fireEvent.click(screen.getByRole('checkbox', { name: /select mystery vendor/i }));
    await pickCategory(0);
    fireEvent.click(screen.getByRole('button', { name: /^categorize$/i }));
    fireEvent.click(screen.getAllByRole('button', { name: /^categorize$/i }).at(-1)!);
    await waitFor(() => expect(screen.getByText('Closed period')).toBeTruthy());
    expect(screen.queryByLabelText('Closing date password')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Post' }));
    await waitFor(() => expect(bulkCategorizeMutate).toHaveBeenCalledTimes(2));
    const second = bulkCategorizeMutate.mock.calls[1]![0] as Record<string, unknown>;
    expect(second).toEqual({ feedItemIds: ['feed-1'], accountId: 'acct-1', overrideConfirmed: true });
    expect('closingPassword' in second).toBe(false);
    bulkCategorizeMutate.mockReset();
  });

  it('Post to suspense: a wrong password asks again; the right one posts', async () => {
    postToSuspenseMutate
      .mockImplementationOnce((_a: unknown, o?: Opts) => o?.onSuccess?.({ suspenseAccountId: 's', posted: 0, skipped: [], failures: [needsPassword] }))
      .mockImplementationOnce((_a: unknown, o?: Opts) => o?.onError?.(new ApiError('The closing date password is not correct.', 'CLOSING_PASSWORD_INVALID', undefined, 403)))
      .mockImplementationOnce((_a: unknown, o?: Opts) => o?.onSuccess?.({ suspenseAccountId: 's', posted: 1, skipped: [], failures: [] }));
    renderRoute(<NotPostedTab />);
    fireEvent.click(screen.getByRole('checkbox', { name: /select mystery vendor/i }));
    fireEvent.click(screen.getByRole('button', { name: /^post to suspense$/i }));
    fireEvent.click(screen.getAllByRole('button', { name: /^post to suspense$/i }).at(-1)!);
    await waitFor(() => expect(screen.getByText('Closed period')).toBeTruthy());
    expect(postToSuspenseMutate.mock.calls[0]![0]).toEqual({ feedItemIds: ['feed-1'] });

    typePassword('not-it');
    await waitFor(() => expect(postToSuspenseMutate).toHaveBeenCalledTimes(2));
    expect(postToSuspenseMutate.mock.calls[1]![0]).toEqual({ feedItemIds: ['feed-1'], closingPassword: 'not-it' });
    await waitFor(() => expect(screen.getByText('That closing date password is not correct.')).toBeTruthy());

    typePassword('close-2026');
    await waitFor(() => expect(postToSuspenseMutate).toHaveBeenCalledTimes(3));
    expect(postToSuspenseMutate.mock.calls[2]![0]).toEqual({ feedItemIds: ['feed-1'], closingPassword: 'close-2026' });
    await waitFor(() => expect(screen.getByText(/Posted 1 line\(s\) to suspense/)).toBeTruthy());
    postToSuspenseMutate.mockReset();
  });

  it('a refusal nothing can open (no details: an older server, or a client user) is only explained', async () => {
    bulkCategorizeMutate.mockImplementation((_a: unknown, o?: Opts) =>
      o?.onSuccess?.({ categorized: 0, failures: [lockedWith({ closingPasswordRequired: false, canOverride: false })] }));
    renderRoute(<NotPostedTab />);
    await pickCategory(1);
    fireEvent.click(screen.getByRole('button', { name: /save this row/i }));
    await waitFor(() => expect(screen.getByText(/locked period/i)).toBeTruthy());
    expect(screen.queryByText('Closed period')).toBeNull();
    expect(bulkCategorizeMutate).toHaveBeenCalledTimes(1);
    bulkCategorizeMutate.mockReset();
  });
});

// Owner decision 2026-12-22 (fourth Q&A): "In suspense" > Set category / row
// Save and "Client suggested" > Approve ask for the closing date password
// in a closed period, like the Not posted tab. Nothing is sent for it
// before the prompt is answered; with no password set, staff confirm.
describe('In suspense — closed period asks for the closing date password', () => {
  type Opts = { onSuccess?: (r: unknown) => void; onError?: (e: unknown) => void; onSettled?: () => void };
  const skip = (details: Record<string, unknown>) => ({ id: 'txn-1', reason: 'locked', code: 'TB_PERIOD_LOCKED', details });
  const needsPassword = skip({ lockDate: '2026-08-31', closingPasswordRequired: true, canOverride: false });
  const needsConfirm = skip({ lockDate: '2026-08-31', closingPasswordRequired: false, canOverride: true });
  /** What the server answers when nothing moved. */
  const nothingMoved = (skipped: unknown[]) =>
    new ApiError('Nothing could be moved out of suspense (locked).', 'SUSPENSE_CLEAR_SKIPPED', { skipped }, 422);
  const fail = (err: unknown) => (_a: unknown, o?: Opts) => { o?.onError?.(err); o?.onSettled?.(); };
  const succeed = (res: unknown) => (_a: unknown, o?: Opts) => { o?.onSuccess?.(res); o?.onSettled?.(); };
  const typePassword = (value: string) => {
    fireEvent.change(screen.getByLabelText('Closing date password'), { target: { value } });
    fireEvent.click(screen.getByRole('button', { name: 'Move' }));
  };

  it('row Save: asks, asks again on a wrong password, then moves the row with the right one', async () => {
    clearMutate
      .mockImplementationOnce(fail(nothingMoved([needsPassword])))
      .mockImplementationOnce(fail(new ApiError('The closing date password is not correct.', 'CLOSING_PASSWORD_INVALID', undefined, 403)))
      .mockImplementationOnce(succeed({ updated: 1, skipped: [] }));
    renderRoute(<InSuspenseTab />);
    await pickCategory(1);
    fireEvent.click(screen.getByRole('button', { name: /save this row/i }));
    await waitFor(() => expect(screen.getByText('Closed period')).toBeTruthy());
    expect(screen.getByText(/books are closed through 2026-08-31/)).toBeTruthy();
    // The first request carried no password and no override.
    expect(clearMutate.mock.calls[0]![0]).toEqual({ transactionIds: ['txn-1'], accountId: 'acct-1' });

    typePassword('not-it');
    await waitFor(() => expect(clearMutate).toHaveBeenCalledTimes(2));
    expect(clearMutate.mock.calls[1]![0]).toEqual({ transactionIds: ['txn-1'], accountId: 'acct-1', closingPassword: 'not-it' });
    await waitFor(() => expect(screen.getByText('That closing date password is not correct.')).toBeTruthy());

    typePassword('close-2026');
    await waitFor(() => expect(clearMutate).toHaveBeenCalledTimes(3));
    expect(clearMutate.mock.calls[2]![0]).toEqual({ transactionIds: ['txn-1'], accountId: 'acct-1', closingPassword: 'close-2026' });
    await waitFor(() => expect(screen.getByText(/The entry has left suspense/)).toBeTruthy());
    expect(screen.queryByText('Closed period')).toBeNull();
  });

  it('toolbar Set category with no password set: staff confirm, and no password is sent', async () => {
    clearMutate
      .mockImplementationOnce(succeed({ updated: 0, skipped: [needsConfirm] }))
      .mockImplementationOnce(succeed({ updated: 1, skipped: [] }));
    renderRoute(<InSuspenseTab />);
    fireEvent.click(screen.getByLabelText(/select check 1814/i));
    await pickCategory(0);
    fireEvent.click(screen.getByRole('button', { name: /set category/i }));
    await waitFor(() => expect(screen.getByText('Closed period')).toBeTruthy());
    expect(screen.queryByLabelText('Closing date password')).toBeNull();
    expect(clearMutate.mock.calls[0]![0]).toEqual({ transactionIds: ['txn-1'], accountId: 'acct-1' });
    fireEvent.click(screen.getByRole('button', { name: 'Move' }));
    await waitFor(() => expect(clearMutate).toHaveBeenCalledTimes(2));
    const second = clearMutate.mock.calls[1]![0] as Record<string, unknown>;
    expect(second).toEqual({ transactionIds: ['txn-1'], accountId: 'acct-1', overrideConfirmed: true });
    expect('closingPassword' in second).toBe(false);
  });

  it('a closed period nobody here can open is explained, with no prompt', async () => {
    clearMutate.mockImplementationOnce(fail(nothingMoved([skip({ closingPasswordRequired: false, canOverride: false })])));
    renderRoute(<InSuspenseTab />);
    await pickCategory(1);
    fireEvent.click(screen.getByRole('button', { name: /save this row/i }));
    await waitFor(() => expect(screen.getByText(/dated in the closed period, so it was not moved/)).toBeTruthy());
    expect(screen.queryByText('Closed period')).toBeNull();
    expect(clearMutate).toHaveBeenCalledTimes(1);
  });
});

// Owner decision 2026-12-23 (fifth Q&A): Set payee on an entry in a closed
// month asks for the closing date password too, like Set category.
describe('In suspense — Set payee in a closed period asks for the closing date password', () => {
  type Opts = { onSuccess?: (r: unknown) => void; onError?: (e: unknown) => void; onSettled?: () => void };
  const skip = (details: Record<string, unknown>) => ({ id: 'txn-1', reason: 'locked', code: 'TB_PERIOD_LOCKED', details });
  const needsPassword = skip({ lockDate: '2026-08-31', closingPasswordRequired: true, canOverride: false });
  const needsConfirm = skip({ lockDate: '2026-08-31', closingPasswordRequired: false, canOverride: true });
  const fail = (err: unknown) => (_a: unknown, o?: Opts) => { o?.onError?.(err); o?.onSettled?.(); };
  const succeed = (res: unknown) => (_a: unknown, o?: Opts) => { o?.onSuccess?.(res); o?.onSettled?.(); };
  const answerPassword = (value: string) => {
    fireEvent.change(screen.getByLabelText('Closing date password'), { target: { value } });
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Set payee' }));
  };

  it('toolbar Set payee: asks, asks again on a wrong password, then sets it with the right one', async () => {
    setSuspensePayeeMutate
      .mockImplementationOnce(succeed({ updated: 0, skipped: [needsPassword] }))
      .mockImplementationOnce(fail(new ApiError('The closing date password is not correct.', 'CLOSING_PASSWORD_INVALID', undefined, 403)))
      .mockImplementationOnce(succeed({ updated: 1, skipped: [] }));
    renderRoute(<InSuspenseTab />);
    fireEvent.click(screen.getByLabelText(/select check 1814/i));
    await pickPayee(0);
    fireEvent.click(screen.getByRole('button', { name: /set payee/i }));
    await waitFor(() => expect(screen.getByText('Closed period')).toBeTruthy());
    expect(screen.getByText(/books are closed through 2026-08-31/)).toBeTruthy();
    // The first request carried no password and no override.
    expect(setSuspensePayeeMutate.mock.calls[0]![0]).toEqual({ transactionIds: ['txn-1'], contactId: 'contact-1' });

    answerPassword('not-it');
    await waitFor(() => expect(setSuspensePayeeMutate).toHaveBeenCalledTimes(2));
    expect(setSuspensePayeeMutate.mock.calls[1]![0]).toEqual({ transactionIds: ['txn-1'], contactId: 'contact-1', closingPassword: 'not-it' });
    await waitFor(() => expect(screen.getByText('That closing date password is not correct.')).toBeTruthy());

    answerPassword('close-2026');
    await waitFor(() => expect(setSuspensePayeeMutate).toHaveBeenCalledTimes(3));
    expect(setSuspensePayeeMutate.mock.calls[2]![0]).toEqual({ transactionIds: ['txn-1'], contactId: 'contact-1', closingPassword: 'close-2026' });
    await waitFor(() => expect(screen.getByText(/Payee set on 1 transaction/)).toBeTruthy());
    expect(screen.queryByText('Closed period')).toBeNull();
    expect(clearMutate).not.toHaveBeenCalled();
  });

  it('toolbar Set payee with no password set: staff confirm, and no password is sent', async () => {
    setSuspensePayeeMutate
      .mockImplementationOnce(succeed({ updated: 0, skipped: [needsConfirm] }))
      .mockImplementationOnce(succeed({ updated: 1, skipped: [] }));
    renderRoute(<InSuspenseTab />);
    fireEvent.click(screen.getByLabelText(/select check 1814/i));
    await pickPayee(0);
    fireEvent.click(screen.getByRole('button', { name: /set payee/i }));
    await waitFor(() => expect(screen.getByText('Closed period')).toBeTruthy());
    expect(screen.queryByLabelText('Closing date password')).toBeNull();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Set payee' }));
    await waitFor(() => expect(setSuspensePayeeMutate).toHaveBeenCalledTimes(2));
    const second = setSuspensePayeeMutate.mock.calls[1]![0] as Record<string, unknown>;
    expect(second).toEqual({ transactionIds: ['txn-1'], contactId: 'contact-1', overrideConfirmed: true });
    expect('closingPassword' in second).toBe(false);
  });

  it('row Save with a payee and a category: asks once, and the category goes with the same answer', async () => {
    setSuspensePayeeMutate
      .mockImplementationOnce(succeed({ updated: 0, skipped: [needsPassword] }))
      .mockImplementationOnce(succeed({ updated: 1, skipped: [] }));
    renderRoute(<InSuspenseTab />);
    await pickPayee();
    fireEvent.click(screen.getByRole('button', { name: /save this row/i }));
    await waitFor(() => expect(screen.getByText('Closed period')).toBeTruthy());
    expect(setSuspensePayeeMutate.mock.calls[0]![0]).toEqual({ transactionIds: ['txn-1'], contactId: 'contact-1' });
    expect(clearMutate).not.toHaveBeenCalled();

    answerPassword('close-2026');
    await waitFor(() => expect(clearMutate).toHaveBeenCalledTimes(1));
    expect(setSuspensePayeeMutate.mock.calls[1]![0]).toEqual({ transactionIds: ['txn-1'], contactId: 'contact-1', closingPassword: 'close-2026' });
    expect(clearMutate.mock.calls[0]![0]).toEqual({ transactionIds: ['txn-1'], accountId: 'acct-1', closingPassword: 'close-2026' });
    expect(screen.queryByText('Closed period')).toBeNull();
  });

  it('a closed period nobody here can open is explained, with no prompt', async () => {
    setSuspensePayeeMutate.mockImplementationOnce(succeed({ updated: 0, skipped: [skip({ closingPasswordRequired: false, canOverride: false })] }));
    renderRoute(<InSuspenseTab />);
    await pickPayee();
    fireEvent.click(screen.getByRole('button', { name: /save this row/i }));
    await waitFor(() => expect(screen.getByText(/dated in the closed period, so the payee was not saved/)).toBeTruthy());
    expect(screen.queryByText('Closed period')).toBeNull();
    expect(setSuspensePayeeMutate).toHaveBeenCalledTimes(1);
    expect(clearMutate).not.toHaveBeenCalled();
  });
});

describe('Client suggested — closed period asks for the closing date password', () => {
  const refused = (details: Record<string, unknown>) => ({
    approved: [], failed: [{ id: 'sug-1', reason: 'This change was not saved.', code: 'TB_PERIOD_LOCKED', details }],
  });
  const approveRow = async () => {
    renderRoute(<ClientSuggestedTab />);
    await pickCategory(1);
    fireEvent.click(screen.getByRole('button', { name: /approve suggestion from cli ent/i }));
  };
  const dialogApprove = () => fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Approve' }));

  it('asks, asks again on a wrong password, then approves with the account first sent', async () => {
    approveMutateAsync
      .mockResolvedValueOnce(refused({ lockDate: '2026-08-31', closingPasswordRequired: true, canOverride: false }))
      .mockRejectedValueOnce(new ApiError('The closing date password is not correct.', 'CLOSING_PASSWORD_INVALID', undefined, 403))
      .mockResolvedValueOnce({ approved: ['sug-1'], failed: [] });
    await approveRow();
    await waitFor(() => expect(screen.getByText('Closed period')).toBeTruthy());
    // The first request carried no password and no override.
    expect(approveMutateAsync.mock.calls[0]![0]).toEqual({
      ids: ['sug-1'], overrideAccountId: 'acct-1', overrideContactId: undefined, confirmDrift: false,
    });

    fireEvent.change(screen.getByLabelText('Closing date password'), { target: { value: 'not-it' } });
    dialogApprove();
    await waitFor(() => expect(approveMutateAsync).toHaveBeenCalledTimes(2));
    expect(approveMutateAsync.mock.calls[1]![0]).toMatchObject({ ids: ['sug-1'], overrideAccountId: 'acct-1', closingPassword: 'not-it' });
    await waitFor(() => expect(screen.getByText('That closing date password is not correct.')).toBeTruthy());

    fireEvent.change(screen.getByLabelText('Closing date password'), { target: { value: 'close-2026' } });
    dialogApprove();
    await waitFor(() => expect(approveMutateAsync).toHaveBeenCalledTimes(3));
    expect(approveMutateAsync.mock.calls[2]![0]).toMatchObject({ ids: ['sug-1'], overrideAccountId: 'acct-1', closingPassword: 'close-2026' });
    await waitFor(() => expect(screen.getByText(/Approved and posted 1/)).toBeTruthy());
    expect(screen.queryByText('Closed period')).toBeNull();
  });

  it('with no password set, staff confirm and no password is sent', async () => {
    approveMutateAsync
      .mockResolvedValueOnce(refused({ lockDate: '2026-08-31', closingPasswordRequired: false, canOverride: true }))
      .mockResolvedValueOnce({ approved: ['sug-1'], failed: [] });
    await approveRow();
    await waitFor(() => expect(screen.getByText('Closed period')).toBeTruthy());
    expect(screen.queryByLabelText('Closing date password')).toBeNull();
    dialogApprove();
    await waitFor(() => expect(approveMutateAsync).toHaveBeenCalledTimes(2));
    const second = approveMutateAsync.mock.calls[1]![0] as Record<string, unknown>;
    expect(second).toMatchObject({ ids: ['sug-1'], overrideAccountId: 'acct-1', overrideConfirmed: true });
    expect('closingPassword' in second).toBe(false);
  });

  it('a closed period nobody here can open is explained, with no prompt', async () => {
    approveMutateAsync.mockResolvedValueOnce(refused({ closingPasswordRequired: false, canOverride: false }));
    await approveRow();
    await waitFor(() => expect(screen.getByText(/1 not approved: dated in the closed period/)).toBeTruthy());
    expect(screen.queryByText('Closed period')).toBeNull();
    expect(approveMutateAsync).toHaveBeenCalledTimes(1);
  });
});
