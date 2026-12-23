// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useReconciliations, useUndoReconciliation } from '../../api/hooks/useBanking';
import { useAccount } from '../../api/hooks/useAccounts';
import { printedStatementBalance } from './statementSign';
import { AccountSelector } from '../../components/forms/AccountSelector';
import { Button } from '../../components/ui/Button';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { ErrorMessage } from '../../components/ui/ErrorMessage';
import { useToast } from '../../components/ui/Toaster';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { SortableTh } from '../../components/ui/SortableTh';
import { useColumnView } from '../../hooks/useColumnView';
import { selectRows } from '../../utils/columnView';
import { reconSignoffBadge } from '@kis-books/shared';
import { ReconSignoffStatusBadge } from '../reports/reconciliation/ReconProofSections';
import { reconcileErrorMessage } from './reconcileErrors';
import { useClosedPeriodPrompt, type ClosedPeriodAnswer } from '../../components/ui/ClosedPeriodDialog';

import { formatMoney } from '../../utils/money';
type HistorySortKey = 'statementDate' | 'endingBalance' | 'status' | 'completed';

export function ReconciliationHistoryPage() {
  const [accountId, setAccountId] = useState('');
  const { data, isLoading, isError, refetch } = useReconciliations(accountId);
  // A card's ending balance is shown as the statement prints it (owed =
  // positive), like the worksheet; the engine stores it in books sign.
  const { data: accountData } = useAccount(accountId);
  const accountType = accountData?.account?.accountType;
  const printedEnding = (stored: string) => parseFloat(printedStatementBalance(stored, accountType)) || 0;
  const undoRecon = useUndoReconciliation();
  const toast = useToast();
  // Undo is open to staff with banking rights, as it was before (owner
  // decision 2026-12-02). The engine decides: in server mode its banking
  // write permission; a refusal shows the engine's reason.
  // Column sort for display only; the undo gate below reads the server
  // order (newest first), never the sorted rows.
  const view = useColumnView<HistorySortKey>('vibe:reconcile-history:view', {
    sortKeys: ['statementDate', 'endingBalance', 'status', 'completed'],
    defaultDir: (k) => (k === 'statementDate' || k === 'completed' ? 'desc' : 'asc'),
  });
  const rows = selectRows(data?.reconciliations ?? [], view, {
    sortValue: {
      statementDate: (r) => r.statementDate,
      endingBalance: (r) => printedEnding(r.statementEndingBalance),
      status: (r) => r.status,
      completed: (r) => r.completedAt ?? null,
    },
  });
  // History is ordered by statement date DESC, so the first completed row is the
  // most recent — the ONLY one eligible to undo (server enforces this too).
  const latestCompleteId = data?.reconciliations.find((r) => r.status === 'complete')?.id;
  // clear_checks: reopen with every line unticked, as this screen always did.
  // A closed period asks for the closing date password (or a staff
  // confirmation when none is set) and the undo is sent again with it.
  const closedPeriod = useClosedPeriodPrompt('Undo reconciliation');
  // Undo removes every tick and both sign-offs, so it asks first.
  const [confirmUndo, setConfirmUndo] = useState<{ id: string; statementDate: string } | null>(null);
  const onUndo = (id: string, answer: ClosedPeriodAnswer = {}) => undoRecon.mutate({ id, mode: 'clear_checks', ...answer }, {
    onSuccess: () => toast.success('Reconciliation undone.'),
    onError: (err) => {
      if (closedPeriod.handle(err, (next) => onUndo(id, next))) return;
      toast.error(reconcileErrorMessage(err, 'Could not undo reconciliation.'));
    },
  });

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Reconciliation History</h1>
      <div className="max-w-xs mb-4">
        <AccountSelector label="Bank / Credit Card Account" value={accountId} onChange={setAccountId} accountTypeFilter={['asset', 'liability']} />
      </div>

      {!accountId ? (
        <p className="text-sm text-gray-500">Select an account to view history.</p>
      ) : isLoading ? (
        <LoadingSpinner className="py-12" />
      ) : isError ? (
        <ErrorMessage message="Couldn't load reconciliation history." onRetry={() => refetch()} />
      ) : !data?.reconciliations.length ? (
        <p className="text-sm text-gray-500">No reconciliations for this account.</p>
      ) : (
        <div className="bg-white rounded-lg border shadow-sm overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-sm">
            <thead className="bg-gray-50 text-xs font-medium uppercase text-gray-500">
              <tr>
                <SortableTh padding="px-4 py-2" label="Statement Date" {...view.thProps('statementDate')} />
                <SortableTh padding="px-4 py-2" label="Ending Balance" align="right" {...view.thProps('endingBalance')} />
                <SortableTh padding="px-4 py-2" label="Status" align="center" {...view.thProps('status')} />
                <SortableTh padding="px-4 py-2" label="Completed" {...view.thProps('completed')} />
                <th className="px-4 py-2 text-left">Sign-off</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-2">{r.statementDate}</td>
                  <td className="px-4 py-2 text-right font-mono">{formatMoney(printedEnding(r.statementEndingBalance))}</td>
                  <td className="px-4 py-2 text-center">
                    <span className={`text-xs px-2 py-0.5 rounded-full ${r.status === 'complete' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
                      {r.status}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-sm text-gray-500">{r.completedAt ? new Date(r.completedAt).toLocaleDateString() : '—'}</td>
                  <td className="px-4 py-2">
                    {r.signoffs && (r.status === 'complete' || reconSignoffBadge(r.signoffs) !== 'unsigned') ? <ReconSignoffStatusBadge signoffs={r.signoffs} /> : <span className="text-xs text-gray-400">—</span>}
                  </td>
                  <td className="px-4 py-2 text-right whitespace-nowrap">
                    {r.status === 'complete' && (
                      <Link
                        to={`/reports/reconciliation-detail?reconciliation_id=${r.id}`}
                        className="text-sm text-primary-600 hover:underline mr-3"
                      >
                        Report
                      </Link>
                    )}
                    {r.status === 'complete' && (
                      <Link
                        to={`/reports/bank-reconciliation-summary?reconciliation_id=${r.id}`}
                        className="text-sm text-primary-600 hover:underline mr-3"
                      >
                        Summary
                      </Link>
                    )}
                    {r.status === 'complete' && r.id === latestCompleteId ? (
                      <Button variant="ghost" size="sm" onClick={() => setConfirmUndo({ id: r.id, statementDate: r.statementDate })} loading={undoRecon.isPending}>Undo</Button>
                    ) : r.status === 'complete' ? (
                      <span className="text-xs text-gray-400" title="Undo a newer reconciliation first">Locked</span>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ConfirmDialog
        open={confirmUndo !== null}
        title="Undo this reconciliation?"
        message={`Undo the reconciliation of ${confirmUndo?.statementDate ?? ''}? Every tick is removed and both sign-offs are cancelled. No ledger entry changes.`}
        confirmLabel="Yes, undo it"
        variant="danger"
        onConfirm={() => {
          const target = confirmUndo;
          setConfirmUndo(null);
          if (target) onUndo(target.id);
        }}
        onCancel={() => setConfirmUndo(null)}
      />
      {closedPeriod.dialog}
    </div>
  );
}
