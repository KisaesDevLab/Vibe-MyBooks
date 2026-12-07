// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { describe, it, expect, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { renderRoute } from '../../test-utils';

const preview = (accountId: string | null) => ({
  previews: [{
    date: '2026-11-30', memo: 'Payroll', isBalanced: true, totalDebits: '100.00', totalCredits: '100.00',
    lines: [
      { accountId: 'a1', accountName: 'Wages', description: 'Gross Wages Expense', debit: '100.00', credit: '0' },
      { accountId, accountName: accountId ? 'Cash' : null, description: 'Payroll Clearing / Cash', debit: '0', credit: '100.00' },
    ],
  }],
});
let current = preview(null);

// Stable objects: the preview loads in an effect keyed on mutateAsync.
const generate = { mutateAsync: () => Promise.resolve(current), isPending: false };
const post = { mutateAsync: () => Promise.resolve({}), mutate: () => {}, isPending: false };
const tags = { data: { tags: [] } };
vi.mock('../../api/hooks/usePayrollImport', () => ({ useGenerateJE: () => generate, usePostJE: () => post }));
vi.mock('../../api/hooks/useTags', () => ({ useTags: () => tags }));

import { JEPreview } from './JEPreview';

describe('JEPreview', () => {
  it('says why Post is off and links to the account mapping when a line has no account', async () => {
    current = preview(null);
    renderRoute(<JEPreview sessionId="s1" importMode="employee_level" onComplete={() => {}} />);
    expect(await screen.findByRole('alert')).toHaveTextContent(/no account yet/);
    expect(screen.getByRole('link', { name: 'Payroll Account Mapping' })).toHaveAttribute('href', '/settings/payroll-accounts');
    expect(screen.getByRole('button', { name: /Post Journal Entry/ })).toBeDisabled();
  });

  it('shows no note when every line has an account', async () => {
    current = preview('a2');
    renderRoute(<JEPreview sessionId="s2" importMode="employee_level" onComplete={() => {}} />);
    expect(await screen.findByRole('button', { name: /Post Journal Entry/ })).toBeEnabled();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
