// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Bank Feed: clicking "Set category…" opens the account picker in place
// with the cursor in it, so typing searches at once (it used to open
// unfocused, and typing went nowhere).

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent } from '@testing-library/react';
import { renderRoute } from '../../test-utils';
import {
  bankingMocks, accountsMocks, contactsMocks, companyMocks, tagsMocks,
  aiMocks, plaidMocks, transactionsMocks,
} from '../../test-mocks';

const feedItems = [
  {
    id: 'item-1',
    tenantId: 't1',
    bankConnectionId: 'conn-1',
    feedDate: '2026-06-01',
    description: 'COFFEE SHOP',
    originalDescription: 'COFFEE SHOP 001',
    amount: '12.5000',
    status: 'pending',
    suggestedAccountId: null,
    suggestedContactId: null,
    confidenceScore: null,
    matchedTransactionId: null,
    payeeNameOnCheck: null,
    checkNumber: null,
    memo: null,
    bankAccountName: 'Checking',
    institutionName: 'Test Bank',
  },
  {
    id: 'item-2',
    tenantId: 't1',
    bankConnectionId: 'conn-1',
    feedDate: '2026-06-02',
    description: 'UTILITY BILL',
    originalDescription: 'UTILITY BILL 002',
    amount: '80.0000',
    status: 'pending',
    suggestedAccountId: null,
    suggestedContactId: null,
    confidenceScore: null,
    matchedTransactionId: null,
    payeeNameOnCheck: null,
    checkNumber: null,
    memo: null,
    bankAccountName: 'Checking',
    institutionName: 'Test Bank',
  },
];

const status = { hasCategorization: true };
const adminConfig = vi.fn(() => ({ data: undefined, isLoading: false, isError: true }));

vi.mock('../../api/hooks/useBanking', () => ({
  ...bankingMocks(),
  useBankFeed: () => ({
    data: { data: feedItems, total: 2 },
    isLoading: false,
    isError: false,
    isFetching: false,
    refetch: vi.fn(),
  }),
}));
vi.mock('../../api/hooks/useAccounts', () => accountsMocks());
vi.mock('../../api/hooks/useContacts', () => contactsMocks());
vi.mock('../../api/hooks/useCompany', () => companyMocks());
vi.mock('../../api/hooks/useTags', () => tagsMocks());
vi.mock('../../api/hooks/useAi', () => ({
  ...aiMocks(),
  useAiConfig: () => adminConfig(),
  useAiStatus: () => ({ data: status, isLoading: false }),
}));
vi.mock('../../api/hooks/usePlaid', () => plaidMocks());
vi.mock('../../api/hooks/useTransactions', () => transactionsMocks());
vi.mock('../../api/client', async () => {
  const actual = await vi.importActual<typeof import('../../api/client')>('../../api/client');
  return { ...actual, apiClient: vi.fn().mockResolvedValue({ data: [], connections: [] }) };
});

import { BankFeedPage } from './BankFeedPage';

beforeEach(() => { sessionStorage.clear(); adminConfig.mockClear(); });

describe('BankFeedPage — category picker', () => {
  it('focuses the account search when it opens', () => {
    renderRoute(<BankFeedPage />);
    fireEvent.click(screen.getAllByTitle('Click to set the category')[0]!);
    const input = screen.getByPlaceholderText('Search accounts...');
    expect(document.activeElement).toBe(input);
  });
});
