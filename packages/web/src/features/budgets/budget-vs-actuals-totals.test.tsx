// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Budget vs. Actuals: revenue rows come first, each section has its own
// total, and Net Income is revenue less expenses. The single "Total" row
// used to add revenue and expenses together. Negative amounts read
// -$1.00, and each month shows the budget under the actual.

import { describe, it, expect, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import { renderRoute } from '../../test-utils';
import { tagsMocks } from '../../test-mocks';
import { money, groupBudgetRows, sectionTotal, netTotal } from './BudgetVsActualsPage';

const cell = (periodIndex: number, budget: number, actual: number, kind: 'revenue' | 'expense') => {
  const variance = kind === 'revenue' ? actual - budget : budget - actual;
  return { periodIndex, budget, actual, variance, variancePct: budget === 0 ? null : (variance / budget) * 100 };
};
const row = (id: string, num: string, name: string, accountType: string, months: Array<[number, number]>) => {
  const kind = accountType === 'revenue' || accountType === 'other_revenue' ? 'revenue' : 'expense';
  const cells = months.map(([b, a], i) => cell(i + 1, b, a, kind));
  const budget = cells.reduce((s, c) => s + c.budget, 0);
  const actual = cells.reduce((s, c) => s + c.actual, 0);
  return { accountId: id, accountNumber: num, accountName: name, accountType, cells, rowTotal: cell(0, budget, actual, kind) };
};

const rows = [
  row('rent', '61900', 'Rent or Lease', 'expense', [[2500, 2500], [2500, 2600]]),
  row('ads', '60100', 'Advertising', 'expense', [[0, 1650], [0, 0]]),
  row('sales', '40100', 'Sales Revenue', 'revenue', [[12500, 10000], [12500, 13000]]),
];

describe('Budget vs. Actuals totals', () => {
  it('formats negatives with the sign first', () => {
    expect(money(-12409)).toBe('-$12,409.00');
    expect(money(2500)).toBe('$2,500.00');
  });

  it('puts revenue first and totals each section and net income', () => {
    const { revenue, expenses } = groupBudgetRows(rows);
    expect(revenue.map((r) => r.accountId)).toEqual(['sales']);
    expect(expenses.map((r) => r.accountId)).toEqual(['rent', 'ads']);
    const rev = sectionTotal(revenue, 2, 'revenue');
    const exp = sectionTotal(expenses, 2, 'expense');
    expect(rev.perPeriod).toEqual([{ budget: 12500, actual: 10000 }, { budget: 12500, actual: 13000 }]);
    expect(exp.perPeriod).toEqual([{ budget: 2500, actual: 4150 }, { budget: 2500, actual: 2600 }]);
    expect(exp.total).toMatchObject({ budget: 5000, actual: 6750, variance: -1750 });
    const net = netTotal(rev, exp);
    expect(net.perPeriod).toEqual([{ budget: 10000, actual: 5850 }, { budget: 10000, actual: 10400 }]);
    expect(net.total).toMatchObject({ budget: 20000, actual: 16250, variance: -3750 });
  });
});

vi.mock('../../api/hooks/useTags', () => tagsMocks());
vi.mock('../../api/client', async () => {
  const actual = await vi.importActual<typeof import('../../api/client')>('../../api/client');
  const budget = { id: 'b1', name: 'Budget 2026', fiscalYear: 2026, tagId: null, periodType: 'monthly', status: 'active' };
  return {
    ...actual,
    apiClient: async (path: string) => path === '/budgets'
      ? { budgets: [budget] }
      : { budget: { ...budget, fiscalYearStart: '2026-01-01' }, fiscalYearStart: '2026-01-01', tagId: null, rows,
        totals: { perMonth: [cell(1, 0, 0, 'expense'), cell(2, 0, 0, 'expense')], grand: 0 } },
  };
});

import { BudgetVsActualsPage } from './BudgetVsActualsPage';

describe('Budget vs. Actuals page', () => {
  it('shows Revenue, Expenses and Net Income, with the budget under the actual', async () => {
    renderRoute(<BudgetVsActualsPage />);
    const net = (await screen.findByText('Net Income')).closest('tr')!;
    expect(within(net).getByText('$16,250.00')).toBeTruthy();
    expect(within(net).getByText('-$3,750.00')).toBeTruthy();
    expect(screen.getByText('Total Revenue')).toBeTruthy();
    expect(screen.getByText('Total Expenses')).toBeTruthy();
    const rent = screen.getByText(/Rent or Lease/).closest('tr')!;
    expect(within(rent).getByText('$2,600.00')).toBeTruthy();
    expect(within(rent).getAllByText('of $2,500.00')).toHaveLength(2);
    // Revenue section comes before the expense rows.
    const order = screen.getAllByRole('row').map((r) => r.textContent ?? '');
    expect(order.findIndex((t) => t.includes('Sales Revenue'))).toBeLessThan(order.findIndex((t) => t.includes('Rent or Lease')));
  });
});
