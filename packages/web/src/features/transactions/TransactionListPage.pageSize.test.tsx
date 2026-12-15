// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Rows-per-page on the transaction list: 'All' (up to 10,000 unvirtualized
// rows) is no longer offered. A bookmarked or remembered 'all' opens at the
// largest size (500) rather than the default, and is re-saved as 500.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { renderRoute } from '../../test-utils';
import {
  transactionsMocks, accountsMocks, contactsMocks, tagsMocks, itemsMocks,
  batchMocks, aiMocks, companyMocks, companyProviderMocks, jeTemplatesMocks,
} from '../../test-mocks';

const { useTransactionsSpy } = vi.hoisted(() => ({
  useTransactionsSpy: vi.fn((_filters: { limit?: number; offset?: number }) => ({
    data: { data: [], total: 0 },
    isLoading: false,
    isFetching: false,
    isError: false,
    refetch: () => undefined,
  })),
}));

vi.mock('../../api/hooks/useTransactions', () => ({
  ...transactionsMocks(),
  useTransactions: useTransactionsSpy,
}));
vi.mock('../../api/hooks/useJeTemplates', () => jeTemplatesMocks());
vi.mock('../../api/hooks/useAccounts', () => accountsMocks());
vi.mock('../../api/hooks/useContacts', () => contactsMocks());
vi.mock('../../api/hooks/useTags', () => tagsMocks());
vi.mock('../../api/hooks/useItems', () => itemsMocks());
vi.mock('../../api/hooks/useBatch', () => batchMocks());
vi.mock('../../api/hooks/useAi', () => aiMocks());
vi.mock('../../api/hooks/useCompany', () => companyMocks());
vi.mock('../../providers/CompanyProvider', () => companyProviderMocks());
vi.mock('../../api/client', async () => {
  const actual = await vi.importActual<typeof import('../../api/client')>('../../api/client');
  return { ...actual, apiClient: vi.fn().mockResolvedValue({ data: [] }) };
});

import { TransactionListPage } from './TransactionListPage';

const STORAGE_KEY = 'vibe:txn-filters:co1';
const lastLimit = () => useTransactionsSpy.mock.calls.at(-1)?.[0]?.limit;

describe('TransactionListPage page size', () => {
  beforeEach(() => {
    useTransactionsSpy.mockClear();
    window.localStorage.clear();
  });

  it('does not offer "All"', () => {
    renderRoute(<TransactionListPage />, { route: '/transactions' });
    // (Other filters have an "All" option with value ''; the page-size one was 'all'.)
    expect(document.querySelector('option[value="all"]')).toBeNull();
    expect(screen.getByRole('option', { name: '500' })).toBeInTheDocument();
  });

  it('opens a bookmarked pageSize=all at 500 rows', () => {
    renderRoute(<TransactionListPage />, { route: '/transactions?pageSize=all' });
    expect(lastLimit()).toBe(500);
  });

  it('migrates a remembered "all" to 500', async () => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ pageSize: 'all' }));
    renderRoute(<TransactionListPage />, { route: '/transactions' });
    await waitFor(() => expect(lastLimit()).toBe(500));
    await waitFor(() =>
      expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}')).toEqual({ pageSize: '500' }),
    );
  });
});
