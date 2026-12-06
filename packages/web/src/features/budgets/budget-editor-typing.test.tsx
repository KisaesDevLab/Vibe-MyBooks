// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Budget editor: typing an annual amount key by key keeps every digit. The
// row used to be a component declared inside the view, so each key remounted
// it and focus was lost after the first digit (30000 saved as 3). The months
// also add back to the annual amount to the cent.

import { describe, it, expect, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderRoute } from '../../test-utils';
import { companyMocks } from '../../test-mocks';
import { spreadAnnual } from './BudgetEditorPage';

describe('spreadAnnual', () => {
  it('adds back to the annual amount', () => {
    const m = spreadAnnual(1000);
    expect(m.slice(0, 11).every((x) => x === '83.33')).toBe(true);
    expect(m[11]).toBe('83.37');
    expect(m.reduce((s, x) => s + Math.round(Number(x) * 100), 0)).toBe(100000);
    expect(spreadAnnual(30000).every((x) => x === '2500.00')).toBe(true);
    expect(spreadAnnual(-100).reduce((s, x) => s + Math.round(Number(x) * 100), 0)).toBe(-10000);
  });
});

const year = new Date().getFullYear();
vi.mock('../../api/hooks/useCompany', () => companyMocks());
vi.mock('../../api/hooks/useAccounts', () => ({
  useAccounts: () => ({
    data: { data: [{ id: 'rent', name: 'Rent or Lease', accountNumber: '61900', accountType: 'expense', isActive: true }], total: 1 },
    isLoading: false,
  }),
}));
vi.mock('../../api/client', async () => {
  const actual = await vi.importActual<typeof import('../../api/client')>('../../api/client');
  return {
    ...actual,
    apiClient: vi.fn(async (path: string) => path === '/budgets'
      ? { budgets: [{ id: 'b1', name: 'Budget', fiscalYear: new Date().getFullYear(), periodType: 'monthly', status: 'active', tagId: null, fiscalYearStart: `${new Date().getFullYear()}-01-01` }] }
      : { lines: [] }),
  };
});

import { BudgetEditorPage } from './BudgetEditorPage';

describe('Budget editor typing', () => {
  it('keeps every digit of an annual amount typed key by key', async () => {
    expect(year).toBeGreaterThan(2000);
    renderRoute(<BudgetEditorPage />);
    const row = (await screen.findByText(/Rent or Lease/)).closest('tr')!;
    const input = within(row).getAllByRole('textbox').at(-1)!;
    const user = userEvent.setup();
    await user.click(input);
    await user.keyboard('30000');
    expect(document.activeElement).toBe(within((screen.getByText(/Rent or Lease/)).closest('tr')!).getAllByRole('textbox').at(-1));
    await user.tab();
    const after = within(screen.getByText(/Rent or Lease/).closest('tr')!).getAllByRole('textbox').at(-1) as HTMLInputElement;
    expect(after.value).toBe('30000.00');
  });
});
