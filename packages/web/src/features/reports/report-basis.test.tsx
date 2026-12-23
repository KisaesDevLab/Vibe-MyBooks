// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Reports opened on Accrual whatever the company's accounting method was.
// They now open on the company's method unless a basis was already picked
// in this tab, and they wait for the setting so the report is not fetched
// once on accrual and again on cash.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, renderHook, screen, waitFor, fireEvent } from '@testing-library/react';
import { renderRoute } from '../../test-utils';
import { companyMocks, tagsMocks, companyProviderMocks } from '../../test-mocks';

const settingsState: { data: { settings: { accountingMethod?: string } } | undefined; isLoading: boolean; failureCount: number } = {
  data: { settings: { accountingMethod: 'cash' } }, isLoading: false, failureCount: 0,
};

vi.mock('../../api/hooks/useCompany', () => ({
  ...companyMocks(),
  useCompanySettings: () => settingsState,
}));
vi.mock('../../api/hooks/useTags', () => tagsMocks());
vi.mock('../../providers/CompanyProvider', () => companyProviderMocks());
vi.mock('../../api/hooks/useAccounts', () => ({
  useAccounts: () => ({ data: { data: [], total: 0 }, isLoading: false, isError: false }),
}));

const pl = {
  startDate: '2026-01-01', endDate: '2026-06-30', basis: 'cash', labels: undefined, footer: '',
  revenue: [{ accountId: 'r1', accountNumber: '4000', name: 'Consulting', amount: 8000 }], totalRevenue: 8000,
  cogs: [], totalCogs: 0, grossProfit: null, expenses: [], totalExpenses: 0, operatingIncome: null,
  otherRevenue: [], totalOtherRevenue: 0, otherExpenses: [], totalOtherExpenses: 0, netIncome: 8000,
};
const bs = {
  asOfDate: '2026-06-30', labels: undefined, footer: '',
  assets: [{ accountId: 'a1', accountNumber: '1000', name: 'Checking', balance: 100, detailType: 'bank' }],
  liabilities: [], equity: [{ accountId: null, accountNumber: null, name: 'Net Income (Current Year)', balance: 100 }],
  totalAssets: 100, totalLiabilities: 0, totalEquity: 100, totalLiabilitiesAndEquity: 100,
};
const gl = {
  title: 'General Ledger', startDate: '2026-01-01', endDate: '2026-12-31', fiscalYearStart: '2026-01-01',
  accounts: [], totalDebits: 0, totalCredits: 0,
};
const apiClientMock = vi.fn(async (path: string): Promise<unknown> => {
  if (path.startsWith('/reports/balance-sheet')) return bs;
  if (path.startsWith('/reports/general-ledger')) return gl;
  if (path.startsWith('/reports/profit-loss')) return pl;
  return { data: [] };
});
vi.mock('../../api/client', async () => {
  const actual = await vi.importActual<typeof import('../../api/client')>('../../api/client');
  return { ...actual, apiClient: (path: string) => apiClientMock(path) };
});

import { useReportBasis } from './useReportBasis';
import { ProfitAndLossReport } from './ProfitAndLossReport';
import { BalanceSheetReport } from './BalanceSheetReport';
import { GeneralLedgerReport } from './GeneralLedgerReport';
import { GenericReport } from './GenericReport';

const KEY = 'vibe:report-test:basis';

beforeEach(() => {
  window.sessionStorage.clear();
  apiClientMock.mockClear();
  settingsState.data = { settings: { accountingMethod: 'cash' } };
  settingsState.isLoading = false;
  settingsState.failureCount = 0;
});

describe('useReportBasis', () => {
  it('follows the company accounting method when nothing was picked', () => {
    const { result } = renderHook(() => useReportBasis(KEY));
    expect(result.current).toMatchObject({ basis: 'cash', ready: true });
    // Nothing is remembered until the user changes the control.
    expect(window.sessionStorage.getItem(KEY)).toBeNull();
  });

  it('is accrual for an accrual company, and when the setting is missing', () => {
    settingsState.data = { settings: { accountingMethod: 'accrual' } };
    expect(renderHook(() => useReportBasis(KEY)).result.current.basis).toBe('accrual');
    settingsState.data = { settings: {} };
    expect(renderHook(() => useReportBasis(KEY)).result.current.basis).toBe('accrual');
  });

  it('a basis already picked in this tab wins over the company setting', () => {
    window.sessionStorage.setItem(KEY, JSON.stringify('accrual'));
    const { result } = renderHook(() => useReportBasis(KEY));
    expect(result.current).toMatchObject({ basis: 'accrual', ready: true });
  });

  it('is not ready while the setting is loading, unless a basis was picked', () => {
    settingsState.data = undefined;
    settingsState.isLoading = true;
    expect(renderHook(() => useReportBasis(KEY)).result.current.ready).toBe(false);
    window.sessionStorage.setItem(KEY, JSON.stringify('cash'));
    expect(renderHook(() => useReportBasis(KEY)).result.current).toMatchObject({ basis: 'cash', ready: true });
  });

  it('does not hold the report back when the settings call is failing', () => {
    settingsState.data = undefined;
    settingsState.isLoading = true;
    settingsState.failureCount = 1;
    expect(renderHook(() => useReportBasis(KEY)).result.current).toMatchObject({ basis: 'accrual', ready: true });
  });

  it('remembers a change, and a setting that loads later does not overwrite it', () => {
    settingsState.data = { settings: { accountingMethod: 'accrual' } };
    const { result, rerender } = renderHook(() => useReportBasis(KEY));
    act(() => result.current.setBasis('cash'));
    expect(result.current.basis).toBe('cash');
    expect(window.sessionStorage.getItem(KEY)).toBe(JSON.stringify('cash'));
    settingsState.data = { settings: { accountingMethod: 'accrual' } };
    rerender();
    expect(result.current.basis).toBe('cash');
  });
});

describe('Profit and Loss basis', () => {
  const basisOf = (path: string) => new URLSearchParams(path.split('?')[1]).get('basis');

  it('opens on Cash for a cash-basis company', async () => {
    renderRoute(<ProfitAndLossReport />);
    await waitFor(() => expect(screen.getByText('Total Revenue')).toBeTruthy());
    expect(apiClientMock.mock.calls.map(([p]) => basisOf(p))).toEqual(['cash']);
    expect((screen.getByDisplayValue('Cash') as HTMLSelectElement).value).toBe('cash');
  });

  it('keeps a basis picked earlier in this tab', async () => {
    window.sessionStorage.setItem('vibe:report-pl:basis', JSON.stringify('accrual'));
    renderRoute(<ProfitAndLossReport />);
    await waitFor(() => expect(screen.getByText('Total Revenue')).toBeTruthy());
    expect(apiClientMock.mock.calls.map(([p]) => basisOf(p))).toEqual(['accrual']);
  });

  it('does not fetch until the company setting has answered', async () => {
    settingsState.data = undefined;
    settingsState.isLoading = true;
    renderRoute(<ProfitAndLossReport />);
    await new Promise((r) => setTimeout(r, 50));
    expect(apiClientMock).not.toHaveBeenCalled();

    settingsState.data = { settings: { accountingMethod: 'cash' } };
    settingsState.isLoading = false;
    // The mocked setting is not reactive; any state change re-renders the page.
    fireEvent.click(screen.getByLabelText('% of Revenue'));
    await waitFor(() => expect(apiClientMock).toHaveBeenCalled());
    expect(basisOf(String(apiClientMock.mock.calls[0]![0]))).toBe('cash');
  });
});

describe('other standard reports', () => {
  const basesAsked = (prefix: string) => apiClientMock.mock.calls
    .map(([p]) => String(p))
    .filter((p) => p.startsWith(prefix))
    .map((p) => new URLSearchParams(p.split('?')[1]).get('basis'));
  const cols = [{ key: 'txn_date', label: 'Date' }];

  it.each([
    ['Balance Sheet', '/reports/balance-sheet', 'vibe:report-bs:basis', () => <BalanceSheetReport />],
    ['General Ledger', '/reports/general-ledger', 'vibe:report-gl:basis', () => <GeneralLedgerReport />],
    ['a generic report', '/reports/trial-balance', 'vibe:report-trial-balance:basis',
      () => <GenericReport title="Trial Balance" endpoint="trial-balance" columns={cols} useBasis />],
  ])('%s opens on Cash for a cash-basis company, and keeps a basis picked earlier', async (_name, prefix, key, page) => {
    const first = renderRoute(page());
    await waitFor(() => expect(basesAsked(prefix).length).toBeGreaterThan(0));
    expect(new Set(basesAsked(prefix))).toEqual(new Set(['cash']));
    first.unmount();

    apiClientMock.mockClear();
    window.sessionStorage.setItem(key, JSON.stringify('accrual'));
    renderRoute(page());
    await waitFor(() => expect(basesAsked(prefix).length).toBeGreaterThan(0));
    expect(new Set(basesAsked(prefix))).toEqual(new Set(['accrual']));
  });

  it('a generic report with no Basis control does not wait for the company setting', async () => {
    settingsState.data = undefined;
    settingsState.isLoading = true;
    renderRoute(<GenericReport title="A/R Aging" endpoint="ar-aging-summary" columns={cols} />);
    await waitFor(() => expect(basesAsked('/reports/ar-aging-summary')).toEqual([null]));
  });
});
