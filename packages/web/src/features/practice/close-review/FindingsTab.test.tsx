// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderRoute } from '../../../test-utils';

const mockTransition = vi.fn();
const mockBulkTransition = vi.fn();
const mockRunChecks = vi.fn();

const findingsStore: { rows: unknown[]; isLoading: boolean } = { rows: [], isLoading: false };
const summaryStore: { data: unknown } = { data: undefined };
const registryStore: { data: unknown } = { data: { checks: [] } };
const runsStore: { data: unknown } = { data: { runs: [] } };

vi.mock('../../../providers/CompanyProvider', () => ({
  useCompanyContext: () => ({
    activeCompanyId: 'company-1',
    activeCompanyName: 'Test Co',
    companies: [],
  }),
}));

const countsStore: { counts: Array<{ checkKey: string; open: number; accepted: number; excluded: number }> } = { counts: [] };
const infiniteArgs: Array<Record<string, unknown>> = [];

vi.mock('../../../api/hooks/useReviewChecks', async () => {
  return {
    useCheckRegistry: () => registryStore.data
      ? { data: registryStore.data, isLoading: false }
      : { data: undefined, isLoading: true },
    useFindings: () => ({
      data: { rows: findingsStore.rows, nextCursor: null },
      isLoading: findingsStore.isLoading,
    }),
    useFindingsInfinite: (input: Record<string, unknown>) => { infiniteArgs.push(input); return {
      data: { pages: [{ rows: findingsStore.rows, nextCursor: null }], pageParams: [undefined] },
      isLoading: findingsStore.isLoading,
      hasNextPage: false,
      isFetchingNextPage: false,
      fetchNextPage: vi.fn(),
    }; },
    useFinding: () => ({ data: undefined, isLoading: false }),
    useFindingEvents: () => ({ data: { events: [] }, isLoading: false }),
    useFindingsSummary: () => ({ data: summaryStore.data }),
    useRunChecks: () => ({ mutate: mockRunChecks, isPending: false }),
    useRunAiJudgment: () => ({ mutate: vi.fn(), isPending: false }),
    useCheckRuns: () => ({ data: runsStore.data }),
    useTransitionFinding: () => ({ mutate: mockTransition, isPending: false }),
    useBulkTransitionFindings: () => ({ mutate: mockBulkTransition, isPending: false }),
    useSuppressions: () => ({ data: { suppressions: [] } }),
    useCreateSuppression: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false }),
    useReportCounts: () => ({ data: { counts: countsStore.counts } }),
    usePayeeHistory: () => ({ data: undefined }),
    useFindingAi: () => ({ data: undefined }),
    useExplainFinding: () => ({ mutate: vi.fn(), isPending: false }),
  };
});

// useFeatureFlag is consumed by RunChecksBar to toggle the AI
// button. Default false in tests so the AI button stays hidden.
vi.mock('../../../api/hooks/useFeatureFlag', () => ({
  useFeatureFlag: () => false,
  useFeatureFlags: () => ({ data: undefined }),
}));

import { FindingsTab } from './FindingsTab';
import type { ClosePeriod } from './ClosePeriodSelector';

const TEST_PERIOD: ClosePeriod = {
  label: 'July 2026',
  periodStart: '2026-07-01T00:00:00.000Z',
  periodEnd: '2026-08-01T00:00:00.000Z',
};

beforeEach(() => {
  mockTransition.mockReset();
  mockBulkTransition.mockReset();
  mockRunChecks.mockReset();
  findingsStore.rows = [];
  findingsStore.isLoading = false;
  summaryStore.data = {
    byStatus: { open: 1, assigned: 0, in_review: 0, resolved: 0, ignored: 0 },
    bySeverity: { low: 0, med: 0, high: 1, critical: 0 },
    total: 1,
  };
  registryStore.data = {
    checks: [
      {
        checkKey: 'transaction_above_materiality',
        name: 'Above materiality threshold',
        description: null,
        handlerName: 'transaction_above_materiality',
        defaultSeverity: 'high',
        defaultParams: {},
        category: 'close',
        enabled: true,
        createdAt: new Date().toISOString(),
      },
    ],
  };
  runsStore.data = {
    runs: [
      {
        id: 'run-1',
        tenantId: 't',
        companyId: 'c',
        startedAt: new Date(Date.now() - 60_000).toISOString(),
        completedAt: new Date(Date.now() - 30_000).toISOString(),
        checksExecuted: 13,
        findingsCreated: 1,
        truncated: false,
        error: null,
      },
    ],
  };
});

describe('FindingsTab', () => {
  it('renders the run-checks bar and empty state when no findings', () => {
    renderRoute(<FindingsTab period={TEST_PERIOD} />);
    expect(screen.getByRole('button', { name: /Run checks now/ })).toBeInTheDocument();
    expect(screen.getByText(/Nothing to review/)).toBeInTheDocument();
  });

  it('renders the findings table when rows are present', () => {
    findingsStore.rows = [
      {
        id: 'f1',
        tenantId: 't',
        companyId: 'c',
        checkKey: 'transaction_above_materiality',
        transactionId: 'txn-1',
        vendorId: null,
        severity: 'high',
        status: 'open',
        assignedTo: null,
        payload: { amount: 25000, vendorName: 'Acme' },
        createdAt: new Date().toISOString(),
        resolvedAt: null,
        resolutionNote: null,
      },
    ];
    renderRoute(<FindingsTab period={TEST_PERIOD} />);
    // Filter dropdown also lists the same name; pick the table cell.
    const cell = document.querySelector('table tbody tr td:nth-child(3)');
    expect(cell?.textContent).toContain('Above materiality threshold');
    expect(screen.getByText(/Acme/)).toBeInTheDocument();
  });

  it('asks for a note before ignoring a high finding, and keeps the note when the server refuses', async () => {
    findingsStore.rows = [{
      id: 'f1', tenantId: 't', companyId: 'c', checkKey: 'transaction_above_materiality', transactionId: null, vendorId: null,
      severity: 'high', status: 'open', assignedTo: null, payload: { amount: 25000, vendorName: 'Acme' },
      createdAt: new Date().toISOString(), resolvedAt: null, resolutionNote: null,
    }];
    renderRoute(<FindingsTab period={TEST_PERIOD} />);
    fireEvent.click(document.querySelector('table tbody tr td:nth-child(3)')!);
    const drawer = await screen.findByRole('dialog');
    fireEvent.click(within(drawer).getByRole('button', { name: 'Ignore' }));
    expect(mockTransition).not.toHaveBeenCalled();

    const box = within(drawer).getByPlaceholderText(/audit trail/);
    fireEvent.change(box, { target: { value: 'Known one-off' } });
    fireEvent.click(within(drawer).getByRole('button', { name: 'Ignore' }));
    expect(mockTransition.mock.calls[0]![0]).toMatchObject({ id: 'f1', status: 'ignored', note: 'Known one-off' });
    expect(box).toHaveValue('Known one-off');
  });

  it('opens the detail drawer when a row is clicked', async () => {
    findingsStore.rows = [
      {
        id: 'f1',
        tenantId: 't',
        companyId: 'c',
        checkKey: 'transaction_above_materiality',
        transactionId: null,
        vendorId: null,
        severity: 'med',
        status: 'open',
        assignedTo: null,
        payload: {},
        createdAt: new Date().toISOString(),
        resolvedAt: null,
        resolutionNote: null,
      },
    ];
    renderRoute(<FindingsTab period={TEST_PERIOD} />);
    const row = document.querySelector('table tbody tr');
    expect(row).toBeTruthy();
    fireEvent.click(row!);
    const dialog = await waitFor(() => screen.getByRole('dialog'));
    expect(within(dialog).getByRole('button', { name: /Resolve/ })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /Mark in review/ })).toBeInTheDocument();
  });

  it('triggers run-checks mutation when the toolbar button is pressed', () => {
    renderRoute(<FindingsTab period={TEST_PERIOD} />);
    fireEvent.click(screen.getByRole('button', { name: /Run checks now/ }));
    expect(mockRunChecks).toHaveBeenCalledTimes(1);
  });

  it('drawer surfaces summary/reason/suggestion and hides raw ids behind Technical details', async () => {
    findingsStore.rows = [
      {
        id: 'f1',
        tenantId: 't',
        companyId: 'c',
        checkKey: 'transaction_above_materiality',
        transactionId: 'txn-1',
        vendorId: null,
        severity: 'low',
        status: 'open',
        assignedTo: null,
        payload: {
          summary: '2026-07-06 · Acme Corp · $25,000.00',
          reason: 'This expense is $25,000.00, at or above the materiality threshold.',
          suggestion: 'Confirm the amount and attach supporting documentation.',
          total: 25000,
          auditId: 'aud-123',
          dedupe_key: 'txn:txn-1',
        },
        createdAt: new Date().toISOString(),
        resolvedAt: null,
        resolutionNote: null,
      },
    ];
    renderRoute(<FindingsTab period={TEST_PERIOD} />);
    fireEvent.click(document.querySelector('table tbody tr')!);
    const dialog = await waitFor(() => screen.getByRole('dialog'));
    const d = within(dialog);
    // The reviewer-facing trio is prominent…
    expect(d.getByText('2026-07-06 · Acme Corp · $25,000.00')).toBeInTheDocument();
    expect(d.getByText(/Suggested action:/)).toBeInTheDocument();
    // …the framing line tells them what to decide…
    expect(d.getByText(/Give this material transaction a second look/)).toBeInTheDocument();
    // …amounts are formatted as currency in the Details grid…
    expect(d.getByText('$25,000.00', { selector: 'dd' })).toBeInTheDocument();
    // …raw identifiers live behind a collapsed Technical details block.
    expect(d.getByText('Technical details')).toBeInTheDocument();
    expect(d.getByText('aud-123').closest('details')).toBeTruthy();
    // The deep link to the transaction renders.
    expect(d.getByRole('link', { name: /Open transaction/ })).toBeInTheDocument();
    // Low severity → no resolution-note field (it is never required here).
    expect(d.queryByPlaceholderText(/Required for high\/critical/)).toBeNull();
  });

  it('drawer requires a resolution note only for high severity', async () => {
    findingsStore.rows = [
      {
        id: 'f2',
        tenantId: 't',
        companyId: 'c',
        checkKey: 'transaction_above_materiality',
        transactionId: null,
        vendorId: null,
        severity: 'high',
        status: 'open',
        assignedTo: null,
        payload: {},
        createdAt: new Date().toISOString(),
        resolvedAt: null,
        resolutionNote: null,
      },
    ];
    renderRoute(<FindingsTab period={TEST_PERIOD} />);
    fireEvent.click(document.querySelector('table tbody tr')!);
    const dialog = await waitFor(() => screen.getByRole('dialog'));
    expect(within(dialog).getByPlaceholderText(/Required for high\/critical/)).toBeInTheDocument();
  });

  it('lists reports by section with open counts, and a report click scopes the list', () => {
    countsStore.counts = [
      { checkKey: 'expense_without_payee', open: 4, accepted: 1, excluded: 0 },
      { checkKey: 'vendor_1099_threshold_no_w9', open: 2, accepted: 0, excluded: 0 },
    ];
    renderRoute(<FindingsTab period={TEST_PERIOD} />);
    expect(screen.getByText('Transaction review')).toBeInTheDocument();
    expect(screen.getByText('Payee review')).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Review reports' });
    expect(nav.textContent).toMatch(/All reports\s*6/);
    fireEvent.click(screen.getByRole('button', { name: /Transactions without a payee/ }));
    expect(infiniteArgs.at(-1)).toMatchObject({ checkKey: 'expense_without_payee', status: 'open' });
    fireEvent.click(screen.getByRole('tab', { name: 'Accepted' }));
    expect(infiniteArgs.at(-1)).toMatchObject({ checkKey: 'expense_without_payee', status: 'resolved' });
    countsStore.counts = [];
  });
});
