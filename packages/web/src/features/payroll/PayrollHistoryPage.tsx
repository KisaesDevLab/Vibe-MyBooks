// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import {
  usePayrollSessions,
  useDeletePayrollSession,
  useReversePayroll,
} from '../../api/hooks/usePayrollImport';
import type { PayrollSessionStatus, PayrollSessionSortKey } from '@kis-books/shared';
import { SortableTh } from '../../components/ui/SortableTh';
import { useColumnView } from '../../hooks/useColumnView';
import { usePermissions } from '../../api/hooks/usePermissions';
import { reconcileErrorMessage } from '../banking/reconcileErrors';

const STATUS_BADGES: Record<string, { bg: string; text: string; label: string }> = {
  uploaded: { bg: 'bg-gray-100', text: 'text-gray-700', label: 'Uploaded' },
  mapped: { bg: 'bg-blue-100', text: 'text-blue-700', label: 'Mapped' },
  validated: { bg: 'bg-yellow-100', text: 'text-yellow-700', label: 'Validated' },
  posted: { bg: 'bg-green-100', text: 'text-green-700', label: 'Posted' },
  failed: { bg: 'bg-red-100', text: 'text-red-700', label: 'Failed' },
  cancelled: { bg: 'bg-gray-100', text: 'text-gray-500 line-through', label: 'Reversed' },
};

const SORT_KEYS: readonly PayrollSessionSortKey[] = ['payPeriod', 'originalFilename', 'importMode', 'status', 'rowCount', 'errorCount', 'jeCount', 'createdAt'];
// Keep in lockstep with the status <select> below — the Status popover
// offers the same choices and mirrors the select.
const STATUS_OPTIONS: Array<{ value: PayrollSessionStatus; label: string }> = [
  { value: 'uploaded', label: 'Uploaded' }, { value: 'mapped', label: 'Mapped' }, { value: 'validated', label: 'Validated' },
  { value: 'posted', label: 'Posted' }, { value: 'failed', label: 'Failed' }, { value: 'cancelled', label: 'Reversed' },
];
const TH = 'text-xs font-medium text-gray-500';

export function PayrollHistoryPage() {
  const navigate = useNavigate();
  const [statusFilter, setStatusFilter] = useState<PayrollSessionStatus | ''>('');
  const [page, setPage] = useState(0);
  const limit = 25;
  // Sort is server-side (the history paginates). No sort = newest import first.
  const view = useColumnView<PayrollSessionSortKey>('vibe:payroll-history:view', {
    sortKeys: SORT_KEYS, defaultSort: null,
    defaultDir: (col) => (col === 'originalFilename' || col === 'importMode' || col === 'status' ? 'asc' : 'desc'),
  });
  useEffect(() => setPage(0), [view.signature]);

  // Only the active company's imports: the list used to show every
  // company's imports with nothing to tell them apart.
  const activeCompanyId = localStorage.getItem('activeCompanyId') || undefined;
  // View-only members can read the history but not change it.
  const canWrite = usePermissions().can('payroll_import', 'update');
  const { data, isLoading, isError, refetch } = usePayrollSessions({
    companyId: activeCompanyId,
    status: statusFilter || undefined,
    ...(view.sortCol ? { sortBy: view.sortCol, sortDir: view.sortDir } : {}),
    limit,
    offset: page * limit,
  });
  const statusPopover = {
    ...view.filterProps('status', STATUS_OPTIONS),
    selected: statusFilter ? new Set<string>([statusFilter]) : new Set<string>(),
    onApply: (sel: Set<string>) => { setStatusFilter(sel.size === 1 ? ([...sel][0] as PayrollSessionStatus) : ''); setPage(0); },
  };
  const deleteMutation = useDeletePayrollSession();
  const reverseMutation = useReversePayroll();

  const sessions = data?.data || [];
  const total = data?.total || 0;

  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [reverseId, setReverseId] = useState<string | null>(null);
  const [reverseReason, setReverseReason] = useState('');
  // A refusal from the server (closed period, reconciled entry, ...) is
  // shown in the box, which stays open; it used to vanish without a word.
  const [reverseError, setReverseError] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleDelete = (id: string) => { setDeleteError(null); setDeleteId(id); };

  const handleReverse = (id: string) => {
    setReverseId(id);
    setReverseReason('');
    setReverseError(null);
  };

  const performReverse = async () => {
    if (!reverseId || !reverseReason.trim()) return;
    setReverseError(null);
    try {
      await reverseMutation.mutateAsync({ sessionId: reverseId, reason: reverseReason.trim() });
    } catch (err) {
      setReverseError(reconcileErrorMessage(err, 'The payroll could not be reversed. Nothing was changed.'));
      return;
    }
    setReverseId(null);
    setReverseReason('');
  };

  const performDelete = async () => {
    if (!deleteId) return;
    setDeleteError(null);
    try {
      await deleteMutation.mutateAsync(deleteId);
    } catch (err) {
      setDeleteError(reconcileErrorMessage(err, 'The import could not be deleted.'));
      return;
    }
    setDeleteId(null);
  };

  return (
    <div>
      <ConfirmDialog
        open={!!deleteId}
        title="Delete import session?"
        message={deleteError
          ? `Not deleted: ${deleteError}`
          : 'This permanently removes the session record. If it has been posted, reverse it first.'}
        confirmLabel={deleteError ? 'Try again' : 'Delete'}
        variant="danger"
        onCancel={() => { setDeleteId(null); setDeleteError(null); }}
        onConfirm={() => { void performDelete(); }}
      />
      {reverseId && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reverse-payroll-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
        >
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md mx-4" onClick={(e) => e.stopPropagation()}>
            <div className="px-6 py-4 border-b border-gray-200">
              <h3 id="reverse-payroll-title" className="text-lg font-semibold text-gray-900">Reverse payroll?</h3>
            </div>
            <div className="px-6 py-4 space-y-3">
              <p className="text-sm text-gray-600">
                Reversing creates offsetting journal entries. Provide a reason that will be stored in the audit log.
              </p>
              <Input
                label="Reason"
                value={reverseReason}
                onChange={(e) => setReverseReason(e.target.value)}
                placeholder="e.g. Mistaken upload"
                autoFocus
              />
              {reverseError && <p role="alert" className="text-sm text-red-600">{reverseError}</p>}
            </div>
            <div className="flex justify-end gap-3 px-6 py-4 border-t border-gray-200">
              <Button variant="secondary" onClick={() => setReverseId(null)}>Cancel</Button>
              <Button variant="danger" onClick={performReverse} disabled={!reverseReason.trim()} loading={reverseMutation.isPending}>
                Reverse
              </Button>
            </div>
          </div>
        </div>
      )}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Payroll Import History</h1>
        {canWrite && <Button onClick={() => navigate('/payroll/import')}>New Import</Button>}
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-4 mb-4">
        <div className="flex gap-4">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Status</label>
            <select
              className="rounded-md border border-gray-300 px-3 py-1.5 text-sm"
              value={statusFilter}
              onChange={e => { setStatusFilter(e.target.value as PayrollSessionStatus | ''); setPage(0); }}
            >
              <option value="">All</option>
              <option value="uploaded">Uploaded</option>
              <option value="mapped">Mapped</option>
              <option value="validated">Validated</option>
              <option value="posted">Posted</option>
              <option value="failed">Failed</option>
              <option value="cancelled">Reversed</option>
            </select>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-x-auto">
        {isLoading ? (
          <div className="p-8 text-center text-gray-500">Loading...</div>
        ) : isError ? (
          <div className="p-8 text-center text-sm text-red-700">
            <p>Could not load the payroll imports.</p>
            <Button className="mt-4" variant="secondary" onClick={() => refetch?.()}>Try again</Button>
          </div>
        ) : sessions.length === 0 ? (
          <div className="p-8 text-center text-gray-500">
            <p>No payroll imports yet.</p>
            {canWrite && <Button className="mt-4" onClick={() => navigate('/payroll/import')}>Import Payroll</Button>}
          </div>
        ) : (
          <>
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <SortableTh padding="px-4 py-3" className={TH} label="Pay Period" {...view.thProps('payPeriod')} />
                  <SortableTh padding="px-4 py-3" className={TH} label="File" {...view.thProps('originalFilename')} />
                  <SortableTh padding="px-4 py-3" className={TH} label="Mode" {...view.thProps('importMode')} />
                  <SortableTh padding="px-4 py-3" className={TH} label="Status" {...view.thProps('status')} filter={statusPopover} />
                  <SortableTh padding="px-4 py-3" className={TH} align="right" label="Rows" {...view.thProps('rowCount')} />
                  <SortableTh padding="px-4 py-3" className={TH} align="right" label="Errors" {...view.thProps('errorCount')} />
                  <SortableTh padding="px-4 py-3" className={TH} align="right" label="JEs" {...view.thProps('jeCount')} />
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {sessions.map(s => {
                  const badge = STATUS_BADGES[s.status] || STATUS_BADGES['uploaded']!;
                  return (
                    <tr key={s.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 text-gray-700 whitespace-nowrap">
                        {/* The dates the payroll RELATES to (pay period / check
                            date), not when it was imported. Import date shown
                            secondarily. */}
                        {s.payPeriodStart && s.payPeriodEnd
                          ? `${s.payPeriodStart} → ${s.payPeriodEnd}`
                          : s.checkDate
                            ? `Check ${s.checkDate}`
                            : '—'}
                        <div className="text-[11px] text-gray-400">
                          Imported {new Date(s.createdAt).toLocaleDateString()}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-gray-900 font-medium truncate max-w-[200px]">
                        {s.originalFilename}
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-xs text-gray-500">
                          {s.importMode === 'prebuilt_je' ? 'Mode B' : s.importMode === 'check_register' ? 'Checks' : 'Mode A'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${badge.bg} ${badge.text}`}>
                          {badge.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right text-gray-600">{s.rowCount}</td>
                      <td className="px-4 py-3 text-right">
                        {s.errorCount > 0 ? (
                          <span className="text-red-600">{s.errorCount}</span>
                        ) : (
                          <span className="text-gray-400">0</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right text-gray-600">{s.jeCount}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex gap-2 justify-end">
                          {/* Resume an in-progress import (not yet posted) —
                              return to the wizard to finish or review it. */}
                          {canWrite && ['uploaded', 'mapped', 'validated'].includes(s.status) && (
                            <Link
                              to={`/payroll/import?session=${s.id}`}
                              className="text-xs text-primary-600 hover:text-primary-700"
                            >
                              Resume
                            </Link>
                          )}
                          {canWrite && s.status === 'posted' && (
                            <button
                              onClick={() => handleReverse(s.id)}
                              className="text-xs text-red-600 hover:text-red-700"
                            >
                              Reverse
                            </button>
                          )}
                          {/* Anything not yet posted can be deleted (the server
                              only blocks deleting a posted session). */}
                          {canWrite && ['uploaded', 'mapped', 'validated', 'failed'].includes(s.status) && (
                            <button
                              onClick={() => handleDelete(s.id)}
                              className="text-xs text-red-600 hover:text-red-700"
                            >
                              Delete
                            </button>
                          )}
                          {s.journalEntryId && (
                            <Link
                              to={`/transactions/${s.journalEntryId}`}
                              className="text-xs text-primary-600 hover:text-primary-700"
                            >
                              View JE
                            </Link>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* Pagination */}
            {total > limit && (
              <div className="flex items-center justify-between px-4 py-3 border-t border-gray-200">
                <p className="text-sm text-gray-600">
                  Showing {page * limit + 1}–{Math.min((page + 1) * limit, total)} of {total}
                </p>
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" disabled={page === 0} onClick={() => setPage(p => p - 1)}>
                    Previous
                  </Button>
                  <Button size="sm" variant="secondary" disabled={(page + 1) * limit >= total} onClick={() => setPage(p => p + 1)}>
                    Next
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
