// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useEffect, useMemo, useRef, useState } from 'react';
import type { InvoiceStatus, TransactionSortKey } from '@kis-books/shared';
import { SortableTh } from '../../components/ui/SortableTh';
import { useColumnView } from '../../hooks/useColumnView';
import { useNavigate } from 'react-router-dom';
import { useInvoices } from '../../api/hooks/useInvoices';
import { useSessionState } from '../../hooks/useSessionState';
import { useTags } from '../../api/hooks/useTags';
import { useContacts } from '../../api/hooks/useContacts';
import { Button } from '../../components/ui/Button';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { ErrorMessage } from '../../components/ui/ErrorMessage';
import { Pagination } from '../../components/ui/Pagination';
import { Can } from '../../components/ui/Can';
import { Plus, Search, Columns } from 'lucide-react';
import { CommitInput } from '../../components/forms/CommitInput';
import { STICKY_TABLE_CARD, STICKY_THEAD } from '../../components/ui/stickyTable';

import { formatMoney } from '../../utils/money';
import { todayLocalISO } from '../../utils/date';
const PAGE_SIZE = 50;

// Column keys on this page; 'customer' maps to the endpoint's 'payee' sort.
type InvoiceSortKey = 'number' | 'date' | 'customer' | 'dueDate' | 'invoiceStatus' | 'amount' | 'balanceDue';
const INVOICE_SORT_KEYS: readonly InvoiceSortKey[] = ['number', 'date', 'customer', 'dueDate', 'invoiceStatus', 'amount', 'balanceDue'];
const INVOICE_SORT_MAP: Record<InvoiceSortKey, TransactionSortKey> = {
  number: 'number', date: 'date', customer: 'payee', dueDate: 'dueDate', invoiceStatus: 'invoiceStatus', amount: 'amount', balanceDue: 'balanceDue',
};
const INVOICE_STATUS_OPTIONS: Array<{ value: InvoiceStatus; label: string }> = [
  { value: 'draft', label: 'Draft' }, { value: 'sent', label: 'Sent' }, { value: 'viewed', label: 'Viewed' },
  { value: 'partial', label: 'Partially paid' }, { value: 'paid', label: 'Paid' }, { value: 'void', label: 'Void' },
];

const statusColors: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-700',
  sent: 'bg-blue-100 text-blue-700',
  viewed: 'bg-indigo-100 text-indigo-700',
  partial: 'bg-yellow-100 text-yellow-700',
  paid: 'bg-green-100 text-green-700',
  void: 'bg-red-100 text-red-700',
};

// Build-plan Phase 8 — per-user column customizer for the invoices
// list. Preferences persist in localStorage so every subsequent tab
// and reload honors the user's choice. The keys map 1:1 to rendered
// columns below; add a new key here and a header+cell block to extend.
type InvoiceColumnKey = 'number' | 'date' | 'customer' | 'due' | 'status' | 'total' | 'balance';

const INVOICE_COLUMNS: Array<{ key: InvoiceColumnKey; label: string; defaultOn: boolean }> = [
  { key: 'number',   label: 'Number',      defaultOn: true  },
  { key: 'date',     label: 'Date',        defaultOn: true  },
  { key: 'customer', label: 'Customer',    defaultOn: true  },
  { key: 'due',      label: 'Due Date',    defaultOn: true  },
  { key: 'status',   label: 'Status',      defaultOn: true  },
  { key: 'total',    label: 'Total',       defaultOn: true  },
  { key: 'balance',  label: 'Balance Due', defaultOn: true  },
];

const COLUMN_PREFS_KEY = 'vb_invoiceListColumns_v1';

function loadColumnPrefs(): Record<InvoiceColumnKey, boolean> {
  const defaults = Object.fromEntries(INVOICE_COLUMNS.map((c) => [c.key, c.defaultOn])) as Record<InvoiceColumnKey, boolean>;
  try {
    const raw = window.localStorage.getItem(COLUMN_PREFS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<Record<InvoiceColumnKey, boolean>>;
    // Merge with defaults so removing a stored key (or adding a new one
    // in code) never leaves the user on a blank table.
    return { ...defaults, ...parsed };
  } catch {
    return defaults;
  }
}

function saveColumnPrefs(prefs: Record<InvoiceColumnKey, boolean>) {
  try { window.localStorage.setItem(COLUMN_PREFS_KEY, JSON.stringify(prefs)); } catch { /* quota / privacy mode */ }
}

export function InvoiceListPage() {
  const navigate = useNavigate();
  // Filters persist for the tab session (sessionStorage) so a refresh
  // doesn't reset the list criteria. Pagination offset intentionally
  // does NOT persist.
  const [statusFilter, setStatusFilterRaw] = useSessionState('vibe:invoices:status', '');
  const [search, setSearchRaw] = useSessionState('vibe:invoices:search', '');
  // ADR / build-plan Phase 8 — Invoices list gets customer + date range
  // + tag filters. All reset offset on change.
  // Sort + the Customer / Status header filters in one persisted view. The
  // Customer select shares the customer entry (one value ↔ the select,
  // several ↔ "All customers").
  const view = useColumnView<InvoiceSortKey>('vibe:invoices:view', {
    sortKeys: INVOICE_SORT_KEYS, defaultDir: (k) => (k === 'date' || k === 'dueDate' ? 'desc' : 'asc'),
  });
  const customerSet = view.filterFor('customer');
  const customerFilter = customerSet.size === 1 ? [...customerSet][0]! : '';
  const invoiceStatusSet = view.filterFor('invoiceStatus');
  const [startDate, setStartDateRaw] = useSessionState('vibe:invoices:startDate', '');
  const [endDate, setEndDateRaw] = useSessionState('vibe:invoices:endDate', '');
  const [tagFilter, setTagFilterRaw] = useSessionState('vibe:invoices:tag', '');
  const [offset, setOffset] = useState(0);
  // Typing stays responsive; the query only fires once the value is
  // stable (and, for dates, complete — native date inputs fire a change
  // per segment).
  const debouncedSearch = search;
  const debStartDate = startDate;
  const debEndDate = endDate;

  const setStatusFilter = (v: string) => { setStatusFilterRaw(v); setOffset(0); };
  const setSearch = (v: string) => { setSearchRaw(v); setOffset(0); };
  const setCustomerFilter = (v: string) => view.setFilter('customer', new Set(v ? [v] : []));
  useEffect(() => { setOffset(0); }, [view.signature]);
  const setStartDate = (v: string) => { setStartDateRaw(v); setOffset(0); };
  const setEndDate = (v: string) => { setEndDateRaw(v); setOffset(0); };
  const setTagFilter = (v: string) => { setTagFilterRaw(v); setOffset(0); };

  // Column-customizer state. The menu opens inline; an outside-click
  // listener closes it so the user doesn't have to hunt for a close
  // button. Preferences flush to localStorage on every change.
  const [columnMenuOpen, setColumnMenuOpen] = useState(false);
  const [columnPrefs, setColumnPrefs] = useState<Record<InvoiceColumnKey, boolean>>(() => loadColumnPrefs());
  const columnMenuRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => { saveColumnPrefs(columnPrefs); }, [columnPrefs]);
  useEffect(() => {
    if (!columnMenuOpen) return;
    const onClick = (e: MouseEvent) => {
      if (columnMenuRef.current && !columnMenuRef.current.contains(e.target as Node)) setColumnMenuOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [columnMenuOpen]);
  const visibleColumnCount = useMemo(() => INVOICE_COLUMNS.filter((c) => columnPrefs[c.key]).length, [columnPrefs]);

  const { data, isLoading, isError, refetch } = useInvoices({
    status: statusFilter ? statusFilter as 'posted' | 'draft' | 'void' : undefined,
    contactId: customerSet.size > 0 ? [...customerSet] : undefined,
    invoiceStatus: invoiceStatusSet.size > 0 ? ([...invoiceStatusSet] as InvoiceStatus[]) : undefined,
    sortBy: view.sortCol ? (INVOICE_SORT_MAP[view.sortCol]) : undefined,
    sortDir: view.sortCol ? view.sortDir : undefined,
    startDate: debStartDate || undefined,
    endDate: debEndDate || undefined,
    tagId: tagFilter || undefined,
    search: debouncedSearch || undefined,
    limit: PAGE_SIZE,
    offset,
  });

  const { data: tagsData } = useTags({ isActive: true });
  const tagsList = tagsData?.tags || [];
  const { data: contactsData } = useContacts({ limit: 500, isActive: true });
  const customersList = (contactsData?.data || []).filter((c) =>
    c.contactType === 'customer' || c.contactType === 'both',
  );

  if (isLoading) return <LoadingSpinner className="py-12" />;
  if (isError) return <ErrorMessage onRetry={() => refetch()} />;

  const invoices = data?.data || [];

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Invoices</h1>
        <div className="flex items-center gap-2">
          <div className="relative" ref={columnMenuRef}>
            <Button size="sm" variant="secondary" onClick={() => setColumnMenuOpen((v) => !v)}>
              <Columns className="h-4 w-4 mr-1" /> Columns
            </Button>
            {columnMenuOpen && (
              <div className="absolute right-0 mt-2 z-20 w-56 bg-white border border-gray-200 rounded-lg shadow-lg py-2 text-sm">
                <div className="px-3 pb-2 text-xs uppercase text-gray-500 font-medium">Show columns</div>
                {INVOICE_COLUMNS.map((c) => {
                  const only = visibleColumnCount === 1 && columnPrefs[c.key];
                  return (
                    <label key={c.key} className={`flex items-center gap-2 px-3 py-1.5 hover:bg-gray-50 cursor-pointer ${only ? 'opacity-60 cursor-not-allowed' : ''}`} title={only ? 'At least one column must remain visible' : undefined}>
                      <input
                        type="checkbox"
                        checked={columnPrefs[c.key]}
                        disabled={only}
                        onChange={(e) => setColumnPrefs((p) => ({ ...p, [c.key]: e.target.checked }))}
                      />
                      <span>{c.label}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>
          <Can resource="invoices" action="create">
            <Button size="sm" onClick={() => navigate('/invoices/new')}>
              <Plus className="h-4 w-4 mr-1" /> New Invoice
            </Button>
          </Can>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-4 mb-4 space-y-3">
        <div className="flex gap-3 flex-wrap items-end">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <label className="block text-xs font-medium text-gray-500 mb-1">Search</label>
            <Search className="absolute left-3 bottom-2.5 h-4 w-4 text-gray-400" />
            <CommitInput placeholder="Search invoices..." value={search} onCommit={setSearch}
              className="block w-full rounded-lg border border-gray-300 pl-9 pr-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Status</label>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm">
              <option value="">All</option>
              <option value="draft">Draft</option>
              <option value="posted">Posted</option>
              <option value="void">Void</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Customer</label>
            <select value={customerFilter} onChange={(e) => setCustomerFilter(e.target.value)}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm max-w-[220px]">
              <option value="">All Customers</option>
              {customersList.map((c) => (
                <option key={c.id} value={c.id}>{c.displayName}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Tag</label>
            <select value={tagFilter} onChange={(e) => setTagFilter(e.target.value)}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm max-w-[200px]">
              <option value="">All Tags</option>
              {tagsList.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">From</label>
            <CommitInput type="date" value={startDate} onCommit={setStartDate}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">To</label>
            <CommitInput type="date" value={endDate} onCommit={setEndDate}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm" />
          </div>
        </div>
      </div>

      {invoices.length === 0 ? (
        <div className="bg-white rounded-lg border border-gray-200 p-12 text-center text-gray-500">
          No invoices found. Create your first invoice.
        </div>
      ) : (
        <div className={`bg-white rounded-lg border border-gray-200 shadow-sm ${STICKY_TABLE_CARD}`}>
          <table className="min-w-full divide-y divide-gray-200">
            <thead className={`bg-gray-50 text-xs font-medium uppercase text-gray-500 ${STICKY_THEAD}`}>
              <tr>
                {columnPrefs.number   && <SortableTh padding="px-6 py-3" label="Number" {...view.thProps('number')} />}
                {columnPrefs.date     && <SortableTh padding="px-6 py-3" label="Date" {...view.thProps('date')} />}
                {columnPrefs.customer && <SortableTh padding="px-6 py-3" label="Customer" {...view.thProps('customer')} filter={view.filterProps('customer', customersList.map((c) => ({ value: c.id, label: c.displayName })), { ariaLabel: 'Filter Customer', searchable: true })} />}
                {columnPrefs.due      && <SortableTh padding="px-6 py-3" label="Due Date" {...view.thProps('dueDate')} />}
                {columnPrefs.status   && <SortableTh padding="px-6 py-3" label="Status" {...view.thProps('invoiceStatus')} filter={view.filterProps('invoiceStatus', INVOICE_STATUS_OPTIONS, { ariaLabel: 'Filter Status' })} />}
                {columnPrefs.total    && <SortableTh padding="px-6 py-3" label="Total" align="right" {...view.thProps('amount')} />}
                {columnPrefs.balance  && <SortableTh padding="px-6 py-3" label="Balance Due" align="right" {...view.thProps('balanceDue')} />}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {invoices.map((inv) => {
                const today = todayLocalISO();
                // A draft hasn't been sent, so it can't be overdue.
                // Overdue starts the day after the due date. Both are calendar
                // days (YYYY-MM-DD) in the user's own time zone, compared as text:
                // new Date('2026-12-22') is midnight UTC, already past all due day.
                const isOverdue = !!inv.dueDate && String(inv.dueDate).slice(0, 10) < today && !['paid', 'void', 'draft'].includes(inv.invoiceStatus ?? '');
                return (
                  <tr key={inv.id} className="hover:bg-gray-50 cursor-pointer" onClick={() => navigate(`/invoices/${inv.id}`)}>
                    {columnPrefs.number   && <td className="px-6 py-3 text-sm font-medium text-gray-900">{inv.txnNumber || '—'}</td>}
                    {columnPrefs.date     && <td className="px-6 py-3 text-sm text-gray-500">{inv.txnDate}</td>}
                    {columnPrefs.customer && <td className="px-6 py-3 text-sm text-gray-700">{inv.contactName || '—'}</td>}
                    {columnPrefs.due      && (
                      <td className="px-6 py-3 text-sm text-gray-500">
                        {inv.dueDate || '—'}
                        {isOverdue && <span className="ml-2 text-xs text-red-600 font-medium">OVERDUE</span>}
                      </td>
                    )}
                    {columnPrefs.status && (
                      <td className="px-6 py-3">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${statusColors[inv.invoiceStatus || 'draft'] || statusColors['draft']}`}>
                          {inv.invoiceStatus || 'draft'}
                        </span>
                      </td>
                    )}
                    {columnPrefs.total   && <td className="px-6 py-3 text-sm text-gray-900 text-right font-mono">{formatMoney(parseFloat(inv.total || '0'))}</td>}
                    {columnPrefs.balance && <td className="px-6 py-3 text-sm text-gray-900 text-right font-mono">{formatMoney(parseFloat(inv.balanceDue || '0'))}</td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <Pagination
        total={data?.total ?? 0}
        limit={PAGE_SIZE}
        offset={offset}
        onChange={setOffset}
        unit="invoices"
      />
    </div>
  );
}
