// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Simple Mode (D9): a restricted user opens any record, but hidden types
// are read-only (no Edit, Duplicate, Void); kept types stay editable.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';
import type { Transaction } from '@kis-books/shared';
import { renderRoute } from '../../test-utils';
import { transactionsMocks } from '../../test-mocks';

const state: { txn: Partial<Transaction> | null } = { txn: null };
const sm = { restricted: true, simpleMode: true, ready: true };
vi.mock('../../hooks/useSimpleMode', () => ({ useSimpleMode: () => sm }));
vi.mock('../../api/hooks/useTransactions', () => ({
  ...transactionsMocks(),
  useTransaction: () => ({ data: state.txn ? { transaction: state.txn } : undefined, isLoading: false, isError: false, refetch: vi.fn() }),
  useRelatedTransactions: () => ({ data: { related: [], truncated: false }, isLoading: false, isError: false, refetch: vi.fn() }),
  useTransactionActivity: () => ({ data: { events: [] }, isLoading: false, isError: false, refetch: vi.fn() }),
}));
vi.mock('../../providers/CompanyProvider', () => ({
  useCompanyContext: () => ({ activeCompanyId: 'company-1', activeCompanyName: 'Test Co', companies: [] }),
}));
vi.mock('../../api/hooks/usePortalQuestions', () => ({ useCreateQuestion: () => ({ mutate: vi.fn(), isPending: false }) }));
vi.mock('../attachments/AttachmentPanel', () => ({ AttachmentPanel: () => null }));
vi.mock('../tax-estimator/register/NonRecurringFlagCard', () => ({ NonRecurringFlagCard: () => null }));

const { TransactionDetail } = await import('./TransactionDetail');

const base: Partial<Transaction> = {
  id: '11111111-1111-4111-8111-111111111111', tenantId: 't', status: 'posted', txnDate: '2026-09-10',
  taxAmount: '0', amountPaid: '0', lines: [], total: '10.00',
};
const render = () => renderRoute(<TransactionDetail />, { route: `/transactions/${base.id}`, path: '/transactions/:id' });

beforeEach(() => { sm.restricted = true; });

describe('TransactionDetail in Simple Mode', () => {
  it('a journal entry is read-only for a restricted user', () => {
    state.txn = { ...base, txnType: 'journal_entry' };
    render();
    for (const name of [/Edit/, /Duplicate/, /Void/, /Make recurring/]) expect(screen.queryByRole('button', { name })).toBeNull();
  });

  it('an expense stays editable (no Make recurring: Recurring is hidden)', () => {
    state.txn = { ...base, txnType: 'expense' };
    render();
    for (const name of [/Edit/, /Duplicate/, /Void/]) expect(screen.getByRole('button', { name })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Make recurring/ })).toBeNull();
  });

  it('firm staff (not restricted) keep every action on a journal entry', () => {
    sm.restricted = false;
    state.txn = { ...base, txnType: 'journal_entry' };
    render();
    for (const name of [/Edit/, /Duplicate/, /Void/, /Make recurring/]) expect(screen.getByRole('button', { name })).toBeInTheDocument();
  });
});
