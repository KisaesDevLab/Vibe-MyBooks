// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.
//
// ADR 0XW §6 — Budget vs Actuals report driven by
// runTagScopedBudgetVsActuals. Respects the selected budget's tag
// scope; cells drill through to the Transactions list pre-filtered by
// account, period, and tag.

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { apiClient } from '../../api/client';
import { useSessionState } from '../../hooks/useSessionState';
import { useTags } from '../../api/hooks/useTags';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { ErrorMessage } from '../../components/ui/ErrorMessage';
import { Button } from '../../components/ui/Button';
import { Download } from 'lucide-react';

interface Budget {
  id: string;
  name: string;
  fiscalYear: number;
  tagId: string | null;
  periodType: 'monthly' | 'quarterly' | 'annual';
  status: 'draft' | 'active' | 'archived';
}

interface Cell {
  periodIndex: number;
  budget: number;
  actual: number;
  variance: number;
  variancePct: number | null;
}

interface Row {
  accountId: string;
  accountName: string;
  accountNumber: string;
  accountType: string;
  cells: Cell[];
  rowTotal: Cell;
}

interface ActualsReport {
  budget: Budget & { fiscalYearStart: string };
  fiscalYearStart: string;
  tagId: string | null;
  rows: Row[];
  totals: {
    perMonth: Cell[];
    grand: number;
  };
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Column labels rotated to the budget's fiscal start (month_1 IS the
// first fiscal month, e.g. Jul for a July FY — the old hardcoded
// Jan–Dec headers put July numbers under "Jan" for non-calendar FYs).
function labelsFor(fiscalYearStart: string | undefined): string[] {
  const m = fiscalYearStart ? parseInt(fiscalYearStart.slice(5, 7), 10) || 1 : 1;
  return [...MONTH_NAMES.slice(m - 1), ...MONTH_NAMES.slice(0, m - 1)];
}

function fmt(n: number): string {
  return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtPct(n: number | null): string {
  if (n === null || !isFinite(n)) return '—';
  return `${n >= 0 ? '+' : ''}${n.toFixed(1)}%`;
}

/** -$1,234.50, not $-1,234.50. */
export function money(n: number): string {
  return `${n < 0 ? '-' : ''}$${fmt(Math.abs(n))}`;
}

const REVENUE_TYPES = new Set(['revenue', 'other_revenue']);
const TYPE_LABELS: Record<string, string> = {
  revenue: 'Revenue', other_revenue: 'Other Revenue', cogs: 'COGS', expense: 'Expense', other_expense: 'Other Expense',
};
function accountTypeLabel(t: string): string {
  return TYPE_LABELS[t] ?? t.replace(/_/g, ' ');
}

/** Revenue rows first, then cost of sales and expenses (server order kept within each). */
export function groupBudgetRows(rows: Row[]): { revenue: Row[]; expenses: Row[] } {
  return {
    revenue: rows.filter((r) => REVENUE_TYPES.has(r.accountType)),
    expenses: rows.filter((r) => !REVENUE_TYPES.has(r.accountType)),
  };
}

export interface SectionTotal {
  perPeriod: Array<{ budget: number; actual: number }>;
  total: Cell;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

// Variance is "positive is good": revenue Actual − Budget, expenses Budget − Actual.
function totalCell(budget: number, actual: number, kind: 'revenue' | 'expense'): Cell {
  const variance = round2(kind === 'revenue' ? actual - budget : budget - actual);
  return { periodIndex: 0, budget: round2(budget), actual: round2(actual), variance, variancePct: budget === 0 ? null : (variance / Math.abs(budget)) * 100 };
}

/** One section's per-period and whole-year budget and actual. */
export function sectionTotal(rows: Row[], periods: number, kind: 'revenue' | 'expense'): SectionTotal {
  const perPeriod = Array.from({ length: periods }, (_, i) => ({
    budget: round2(rows.reduce((sum, r) => sum + (r.cells[i]?.budget ?? 0), 0)),
    actual: round2(rows.reduce((sum, r) => sum + (r.cells[i]?.actual ?? 0), 0)),
  }));
  const budget = perPeriod.reduce((sum, c) => sum + c.budget, 0);
  const actual = perPeriod.reduce((sum, c) => sum + c.actual, 0);
  return { perPeriod, total: totalCell(budget, actual, kind) };
}

/** Net income: revenue less expenses, per period and for the year. */
export function netTotal(rev: SectionTotal, exp: SectionTotal): SectionTotal {
  const perPeriod = rev.perPeriod.map((r, i) => ({
    budget: round2(r.budget - (exp.perPeriod[i]?.budget ?? 0)),
    actual: round2(r.actual - (exp.perPeriod[i]?.actual ?? 0)),
  }));
  return { perPeriod, total: totalCell(rev.total.budget - exp.total.budget, rev.total.actual - exp.total.actual, 'revenue') };
}

function TotalCells({ total }: { total: Cell }) {
  const good = total.variance >= 0;
  return (
    <>
      <td className="px-3 py-2 text-right font-mono text-sm bg-gray-50">{money(total.budget)}</td>
      <td className="px-3 py-2 text-right font-mono text-sm bg-gray-50">{money(total.actual)}</td>
      <td className={`px-3 py-2 text-right font-mono text-sm bg-gray-50 ${good ? 'text-green-700' : 'text-red-700'}`}>{money(total.variance)}</td>
      <td className={`px-3 py-2 text-right font-mono text-xs bg-gray-50 ${total.variancePct === null ? 'text-gray-400' : good ? 'text-green-600' : 'text-red-600'}`}>
        {fmtPct(total.variancePct)}
      </td>
    </>
  );
}

export function BudgetVsActualsPage() {
  const navigate = useNavigate();
  // Persist the chosen budget for the tab session.
  const [selectedBudgetId, setSelectedBudgetId] = useSessionState<string>('vibe:budget-vs-actuals:budgetId', '');

  const { data: budgetsData } = useQuery({
    queryKey: ['budgets'],
    queryFn: () => apiClient<{ budgets: Budget[] }>('/budgets'),
  });

  const budgets = budgetsData?.budgets || [];
  const activeBudgetId = selectedBudgetId || budgets[0]?.id || '';
  const activeBudget = budgets.find((b) => b.id === activeBudgetId) || null;

  const { data: tagsData } = useTags({ isActive: true });
  const tagName = useMemo(() => {
    if (!activeBudget?.tagId) return null;
    return tagsData?.tags?.find((t) => t.id === activeBudget.tagId)?.name ?? null;
  }, [activeBudget, tagsData]);

  const {
    data: report,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['budgets', activeBudgetId, 'tag-actuals'],
    queryFn: () => apiClient<ActualsReport>(`/budgets/${activeBudgetId}/tag-actuals`),
    enabled: !!activeBudgetId,
    retry: false,
  });

  const downloadCsv = () => {
    if (!report) return;
    const header = [
      'Account',
      'Type',
      ...labelsFor(report.fiscalYearStart).flatMap((m) => [`${m} Budget`, `${m} Actual`, `${m} Var`]),
      'Total Budget',
      'Total Actual',
      'Total Var',
      'Total Var %',
    ];
    const rows = report.rows.map((r) => [
      `${r.accountNumber || ''} ${r.accountName}`.trim(),
      r.accountType,
      ...r.cells.flatMap((c) => [c.budget.toFixed(2), c.actual.toFixed(2), c.variance.toFixed(2)]),
      r.rowTotal.budget.toFixed(2),
      r.rowTotal.actual.toFixed(2),
      r.rowTotal.variance.toFixed(2),
      fmtPct(r.rowTotal.variancePct),
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `budget-vs-actuals-${activeBudget?.name || 'report'}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const drillThrough = (accountId: string, periodIndex: number) => {
    if (!report) return;
    // Compute the period's start / end dates from the fiscal year start.
    // UTC arithmetic: the local setMonth/setDate version rolled Feb's
    // window into March for day-31 fiscal starts and drifted a day in
    // non-UTC browsers, so drill results didn't foot to the cell.
    const fyStart = new Date(report.fiscalYearStart.slice(0, 10) + 'T00:00:00Z');
    const monthsPerPeriod =
      report.budget.periodType === 'monthly' ? 1 :
      report.budget.periodType === 'quarterly' ? 3 : 12;
    const startDate = new Date(Date.UTC(
      fyStart.getUTCFullYear(),
      fyStart.getUTCMonth() + (periodIndex - 1) * monthsPerPeriod,
      1,
    ));
    const endDate = new Date(Date.UTC(
      startDate.getUTCFullYear(),
      startDate.getUTCMonth() + monthsPerPeriod,
      0,
    ));
    const params = new URLSearchParams({
      accountId,
      startDate: startDate.toISOString().split('T')[0]!,
      endDate: endDate.toISOString().split('T')[0]!,
    });
    if (report.tagId) params.set('tagId', report.tagId);
    navigate(`/transactions?${params.toString()}`);
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Budget vs. Actuals</h1>
        <div className="flex items-center gap-2">
          <select
            value={activeBudgetId}
            onChange={(e) => setSelectedBudgetId(e.target.value)}
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
          >
            {budgets.length === 0 && <option value="">No budgets found</option>}
            {budgets.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.fiscalYear})
              </option>
            ))}
          </select>
          <Button variant="secondary" onClick={downloadCsv} disabled={!report}>
            <Download className="h-4 w-4 mr-1" /> CSV
          </Button>
        </div>
      </div>

      {activeBudget && (
        <div className="mb-4 flex items-center gap-3 text-sm text-gray-600">
          <span>
            <span className="font-medium text-gray-900">{activeBudget.name}</span>
            {' '}· Fiscal year {activeBudget.fiscalYear}
            {' '}· {activeBudget.periodType}
            {' '}· {activeBudget.status}
          </span>
          {tagName ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-primary-50 text-primary-700 px-2 py-0.5 text-xs font-medium">
              Tag: {tagName}
            </span>
          ) : (
            <span className="inline-flex items-center rounded-full bg-gray-100 text-gray-600 px-2 py-0.5 text-xs">
              Company-wide
            </span>
          )}
        </div>
      )}

      {!activeBudgetId && (
        <div className="bg-white rounded-lg border border-gray-200 p-12 text-center text-gray-500">
          Create a budget first to see Budget vs Actuals.
        </div>
      )}

      {isLoading && <LoadingSpinner className="py-12" />}
      {isError && (() => {
        // TAG_BUDGETS_V1 off on the server → the tag-scoped endpoint
        // returns a 400 with "TAG_BUDGETS_V1 feature flag is not enabled".
        // Don't surface it as a red error; direct the user to the legacy
        // /vs-actual report instead so they still get something useful.
        const msg = error instanceof Error ? error.message : '';
        const flagOff = msg.includes('TAG_BUDGETS_V1');
        if (flagOff) {
          return (
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-6 text-sm text-amber-900 space-y-2">
              <p className="font-medium">Tag-scoped Budget vs. Actuals is disabled on this deployment.</p>
              <p className="text-amber-800">
                Ask your admin to set <code className="bg-amber-100 px-1 rounded">TAG_BUDGETS_V1=true</code> in the API environment to turn on this view.
                Until then, the legacy <a className="underline" href={`/api/v1/budgets/${activeBudgetId}/vs-actual`} target="_blank" rel="noreferrer">Budget vs. Actual</a> endpoint still works company-wide.
              </p>
            </div>
          );
        }
        return (
          <div>
            <ErrorMessage onRetry={() => refetch()} />
            {error instanceof Error && <p className="text-sm text-red-600 mt-2">{error.message}</p>}
          </div>
        );
      })()}

      {report && report.rows.length === 0 && (
        <div className="bg-white rounded-lg border border-gray-200 p-12 text-center text-gray-500">
          This budget has no lines yet. Add amounts in the Budget Editor first.
        </div>
      )}

      {report && report.rows.length > 0 && (
        <div className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 sticky top-0">
              <tr>
                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase sticky left-0 bg-gray-50 z-10 min-w-[200px]">Account</th>
                {labelsFor(report?.fiscalYearStart).map((m, i) => (
                  <th key={i} className="px-2 py-2 text-right text-xs font-medium text-gray-500 uppercase">{m}</th>
                ))}
                <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 uppercase bg-gray-100">Total Budget</th>
                <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 uppercase bg-gray-100">Total Actual</th>
                <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 uppercase bg-gray-100">Variance</th>
                <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 uppercase bg-gray-100">%</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {(() => {
                const { revenue, expenses } = groupBudgetRows(report.rows);
                const periods = report.totals.perMonth.length;
                const revTotal = sectionTotal(revenue, periods, 'revenue');
                const expTotal = sectionTotal(expenses, periods, 'expense');
                const net = netTotal(revTotal, expTotal);
                const cols = periods + 5;
                const renderRow = (row: Row) => (
                  <tr key={row.accountId} className="hover:bg-gray-50">
                    <td className="px-3 py-2 sticky left-0 bg-white z-10">
                      <span className="font-medium">
                        {row.accountNumber ? `${row.accountNumber} — ` : ''}{row.accountName}
                      </span>
                      <span className="ml-2 text-xs text-gray-400">{accountTypeLabel(row.accountType)}</span>
                    </td>
                    {row.cells.map((cell) => {
                      const hasData = cell.budget !== 0 || cell.actual !== 0;
                      return (
                        <td key={cell.periodIndex} className="px-2 py-2 text-right font-mono text-xs whitespace-nowrap">
                          {hasData ? (
                            <button
                              type="button"
                              onClick={() => drillThrough(row.accountId, cell.periodIndex)}
                              className="hover:text-primary-600 hover:underline text-right"
                              title={`Budget: ${money(cell.budget)} · Actual: ${money(cell.actual)} · Variance: ${money(cell.variance)}`}
                            >
                              <span className={cell.budget !== 0 && cell.variance < 0 ? 'text-red-700' : ''}>{money(cell.actual)}</span>
                              {cell.budget !== 0 && <span className="block whitespace-nowrap text-[11px] text-gray-400">of {money(cell.budget)}</span>}
                            </button>
                          ) : (
                            <span className="text-gray-300">—</span>
                          )}
                        </td>
                      );
                    })}
                    <TotalCells total={row.rowTotal} />
                  </tr>
                );
                const totalRow = (label: string, t: SectionTotal, strong = false) => (
                  <tr className={strong ? 'font-semibold bg-gray-100 border-t-2 border-gray-300' : 'font-medium bg-gray-50'}>
                    <td className={`px-3 py-2 sticky left-0 z-10 ${strong ? 'bg-gray-100' : 'bg-gray-50'}`}>{label}</td>
                    {t.perPeriod.map((c, i) => (
                      <td key={i} className="px-2 py-2 text-right font-mono text-xs whitespace-nowrap">
                        {money(c.actual)}
                        {c.budget !== 0 && <span className="block whitespace-nowrap text-[11px] font-normal text-gray-400">of {money(c.budget)}</span>}
                      </td>
                    ))}
                    <TotalCells total={t.total} />
                  </tr>
                );
                return (
                  <>
                    {revenue.length > 0 && (
                      <>
                        <tr><td colSpan={cols} className="px-3 pt-3 pb-1 text-xs font-semibold uppercase text-gray-500 sticky left-0 bg-white">Revenue</td></tr>
                        {revenue.map(renderRow)}
                        {totalRow('Total Revenue', revTotal)}
                      </>
                    )}
                    {expenses.length > 0 && (
                      <>
                        <tr><td colSpan={cols} className="px-3 pt-3 pb-1 text-xs font-semibold uppercase text-gray-500 sticky left-0 bg-white">Expenses</td></tr>
                        {expenses.map(renderRow)}
                        {totalRow('Total Expenses', expTotal)}
                      </>
                    )}
                    {totalRow('Net Income', net, true)}
                  </>
                );
              })()}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
