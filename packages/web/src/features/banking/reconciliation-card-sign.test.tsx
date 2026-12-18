// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// The worksheet shows a credit card's Ending, Beginning and Cleared figures as
// the statement prints them (owed = positive); the engine sends them in books
// sign (owed = negative). A bank account's figures are shown as sent.

import { describe, it, expect, vi } from 'vitest';
import { screen, fireEvent } from '@testing-library/react';
import { renderRoute } from '../../test-utils';
import { bankingMocks, accountsMocks, contactsMocks, companyMocks, tagsMocks } from '../../test-mocks';

let accountType = 'liability';
const recon = {
  id: 'rec-1', accountId: 'acct-1', statementDate: '2026-04-30', statementEndingBalance: '-250.0000',
  beginningBalance: '-100.0000', status: 'in_progress', lines: [],
  clearedBalance: -250, difference: 0, clearedBalanceExact: '-250.0000', differenceExact: '0.0000',
  statement: null, continuityWarning: null,
};
const statements = [{
  id: 'stmt-1', accountId: 'acct-1', accountName: 'Visa Card', accountNumber: '2100',
  attachmentId: null, fileName: null, periodStart: '2026-04-01', periodEnd: '2026-04-30',
  openingBalance: '100.00', closingBalance: '250.00', maskedAccountNumber: null, institutionName: null,
  statementType: null, goldenRuleStatus: 'verified', goldenRuleDelta: null,
  reconciliationId: 'rec-1', status: 'in_progress' as const, unpostedCount: 0,
  accountHasInProgress: true, continuityWarning: null, createdAt: '2026-05-01T00:00:00Z',
}];

vi.mock('../../api/hooks/useBanking', () => ({
  ...bankingMocks(),
  useBankStatements: () => ({ data: { statements, total: 1, gaps: [] }, isLoading: false, isError: false, refetch: vi.fn() }),
  useReconciliation: (id: string) => ({
    data: id ? { reconciliation: recon } : undefined, isLoading: false, isError: false, refetch: vi.fn(),
  }),
}));
vi.mock('../../api/hooks/useAuth', () => ({ useMe: () => ({ data: { user: { id: 'u1', role: 'owner', isSuperAdmin: false } } }) }));
vi.mock('../../api/hooks/useAccounts', () => ({
  ...accountsMocks(),
  useAccount: () => ({ data: { account: { id: 'acct-1', accountType } }, isLoading: false, isError: false }),
}));
vi.mock('../../api/hooks/useContacts', () => contactsMocks());
vi.mock('../../api/hooks/useCompany', () => companyMocks());
vi.mock('../../api/hooks/useTags', () => tagsMocks());
vi.mock('../../api/client', async () => {
  const actual = await vi.importActual<typeof import('../../api/client')>('../../api/client');
  return { ...actual, apiClient: vi.fn().mockResolvedValue({}) };
});

import { ReconciliationPage } from './ReconciliationPage';

function figure(label: string): string {
  const card = screen.getByText(label, { selector: 'p' }).parentElement!;
  return card.querySelectorAll('p')[1]!.textContent ?? '';
}

function renderWorksheet() {
  renderRoute(<ReconciliationPage />);
  fireEvent.change(screen.getByLabelText('Filter by reconciliation status'), { target: { value: '' } });
  fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
}

describe('Reconcile worksheet: card figures as printed', () => {
  it('shows a card\'s Beginning and Cleared as owed, like its Ending', () => {
    accountType = 'liability';
    renderWorksheet();
    expect(figure('Beginning')).toBe('$100.00');
    expect(figure('Cleared')).toBe('$250.00');
    // Ending, Beginning and Cleared, each marked as printed.
    expect(screen.getAllByTitle('As printed on the statement (amount owed)').map((p) => p.textContent))
      .toEqual(['$250.00', '$100.00', '$250.00']);
  });

  it('shows a bank account\'s figures as sent', () => {
    accountType = 'asset';
    renderWorksheet();
    expect(figure('Beginning')).toBe('-$100.00');
    expect(figure('Cleared')).toBe('-$250.00');
  });
});
