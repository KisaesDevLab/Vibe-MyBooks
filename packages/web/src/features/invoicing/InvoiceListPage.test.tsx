// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

// Mock the data hook BEFORE the component is imported so the component
// picks up the mock. vi.mock is hoisted to the top of the file.
const useInvoicesMock = vi.fn();
vi.mock('../../api/hooks/useInvoices', () => ({
  useInvoices: (...args: unknown[]) => useInvoicesMock(...args),
}));

// Stub /tags calls made by useTags() inside the filter dropdown. Without
// this the network call happens even when the Tag filter is hidden, and
// any fetch failure creates a noisy promise rejection in the test log.
vi.mock('../../api/hooks/useTags', () => ({
  useTags: () => ({ data: { tags: [] }, isLoading: false }),
}));

import { InvoiceListPage } from './InvoiceListPage';
import { todayLocalISO, toLocalISODate } from '../../utils/date';

function wrap(ui: ReactNode) {
  // Fresh QueryClient per render so one test's cache can't bleed into
  // another. retry:false keeps error-state tests deterministic.
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('InvoiceListPage', () => {
  it('shows the loading spinner while the query is pending', () => {
    useInvoicesMock.mockReturnValue({
      data: undefined, isLoading: true, isError: false, refetch: vi.fn(),
    });
    wrap(<InvoiceListPage />);
    expect(screen.getByRole('status', { name: /loading/i })).toBeInTheDocument();
  });

  it('shows the error state with a retry button when the query errors', () => {
    const refetch = vi.fn();
    useInvoicesMock.mockReturnValue({
      data: undefined, isLoading: false, isError: true, refetch,
    });
    wrap(<InvoiceListPage />);
    // The ErrorMessage component provides a retry button. Exact copy may
    // differ by component; check for either the Try again affordance.
    expect(screen.getByRole('button', { name: /try again|retry/i })).toBeInTheDocument();
  });

  it('shows the empty-state copy when the server returns zero invoices', () => {
    useInvoicesMock.mockReturnValue({
      data: { data: [], total: 0 }, isLoading: false, isError: false, refetch: vi.fn(),
    });
    wrap(<InvoiceListPage />);
    expect(screen.getByText(/no invoices found/i)).toBeInTheDocument();
    // Pagination component renders "0 invoices" in its no-pages branch.
    expect(screen.getByText(/0 invoices/i)).toBeInTheDocument();
  });

  it('renders a table row for each invoice and shows the correct count', () => {
    useInvoicesMock.mockReturnValue({
      data: {
        total: 2,
        data: [
          {
            id: 'a1', txnNumber: 'INV-001', txnDate: '2026-01-15',
            dueDate: '2026-02-14', invoiceStatus: 'sent',
            total: '150.00', balanceDue: '150.00',
          },
          {
            id: 'a2', txnNumber: 'INV-002', txnDate: '2026-01-20',
            dueDate: null, invoiceStatus: 'paid',
            total: '42.50', balanceDue: '0.00',
          },
        ],
      },
      isLoading: false, isError: false, refetch: vi.fn(),
    });
    wrap(<InvoiceListPage />);
    expect(screen.getByText('INV-001')).toBeInTheDocument();
    expect(screen.getByText('INV-002')).toBeInTheDocument();
    // Status chips
    expect(screen.getByText(/^sent$/i)).toBeInTheDocument();
    expect(screen.getByText(/^paid$/i)).toBeInTheDocument();
    // Single-page pagination strip should still show the count
    expect(screen.getByText(/2 invoices/i)).toBeInTheDocument();
  });

  it('an invoice due today is not overdue; one due yesterday is', () => {
    const today = todayLocalISO();
    const y = new Date();
    y.setDate(y.getDate() - 1);
    const yesterday = toLocalISODate(y);
    useInvoicesMock.mockReturnValue({
      data: {
        total: 3,
        data: [
          { id: 't1', txnNumber: 'INV-020', txnDate: '2020-01-01', dueDate: today, invoiceStatus: 'sent', total: '10.00', balanceDue: '10.00' },
          { id: 'y1', txnNumber: 'INV-021', txnDate: '2020-01-01', dueDate: yesterday, invoiceStatus: 'sent', total: '10.00', balanceDue: '10.00' },
          { id: 'y2', txnNumber: 'INV-022', txnDate: '2020-01-01', dueDate: yesterday, invoiceStatus: 'draft', total: '10.00', balanceDue: '10.00' },
        ],
      },
      isLoading: false, isError: false, refetch: vi.fn(),
    });
    wrap(<InvoiceListPage />);
    expect(screen.getAllByText('OVERDUE')).toHaveLength(1);
    expect(screen.getByText('INV-021').closest('tr')).toHaveTextContent('OVERDUE');
    expect(screen.getByText('INV-020').closest('tr')).not.toHaveTextContent('OVERDUE');
  });

  it('flags a sent invoice past due as overdue but not a draft, and formats amounts with separators', () => {
    useInvoicesMock.mockReturnValue({
      data: {
        total: 2,
        data: [
          { id: 'd1', txnNumber: 'INV-010', txnDate: '2020-01-01', dueDate: '2020-01-31', invoiceStatus: 'draft', total: '5635.85', balanceDue: '5635.85' },
          { id: 's1', txnNumber: 'INV-011', txnDate: '2020-01-01', dueDate: '2020-01-31', invoiceStatus: 'sent', total: '120.00', balanceDue: '120.00' },
        ],
      },
      isLoading: false, isError: false, refetch: vi.fn(),
    });
    wrap(<InvoiceListPage />);
    expect(screen.getAllByText('OVERDUE')).toHaveLength(1);
    expect(screen.getByText('INV-011').closest('tr')).toHaveTextContent('OVERDUE');
    expect(screen.getByText('INV-010').closest('tr')).not.toHaveTextContent('OVERDUE');
    expect(screen.getAllByText('$5,635.85').length).toBeGreaterThan(0);
  });
});
