// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// AJE register (Phase 5): the firm's adjusting entries per fiscal
// year, with reverse / duplicate / void actions (5.5) and drill-down
// to the transaction detail.

import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, isApiError } from '../../api/client';
import { useTbYearOverride, activeCompanyId, publishTbChange } from './workpaperShared';
import { Button } from '../../components/ui/Button';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { Pagination } from '../../components/ui/Pagination';
import { useToast } from '../../components/ui/Toaster';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { useClosedPeriodPrompt, type ClosedPeriodAnswer } from '../../components/ui/ClosedPeriodDialog';
import { SortableTh } from '../../components/ui/SortableTh';
import { useColumnView } from '../../hooks/useColumnView';
import { STICKY_TABLE_CARD, STICKY_THEAD } from '../../components/ui/stickyTable';

interface AjeLine {
  id: string;
  accountId: string;
  debit: string;
  credit: string;
  description: string | null;
}

interface Aje {
  id: string;
  txnDate: string;
  memo: string | null;
  status: string;
  basis: string;
  ajeNumber: number | null;
  ajeNumberLabel: string | null;
  lines: AjeLine[];
}

const PAGE_SIZE = 50;
type SortKey = 'ajeNumber' | 'txnDate' | 'memo' | 'basis' | 'total' | 'status';
const SORT_KEYS: readonly SortKey[] = ['ajeNumber', 'txnDate', 'memo', 'basis', 'total', 'status'];
const usd = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });

// First day of the month after the entry's date: the date the server puts on
// a reversing entry (firstOfNextMonth in the engine's aje.service).
export function reversalDateFor(dateIso: string): string {
  const d = new Date(`${dateIso}T00:00:00Z`);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)).toISOString().slice(0, 10);
}

export function AjeListPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [yearOverride, setYearOverride] = useTbYearOverride();
  const fiscalYear = yearOverride ?? new Date().getFullYear();
  const setFiscalYear = (y: number) => setYearOverride(y);
  const [includeVoid, setIncludeVoid] = useState(false);
  const [page, setPage] = useState(0);
  const [voidTarget, setVoidTarget] = useState<Aje | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [reverseTarget, setReverseTarget] = useState<Aje | null>(null);
  // Sort is server-side (the list paginates).
  const view = useColumnView<SortKey>('vibe:tb-ajes:view', {
    sortKeys: SORT_KEYS, defaultSort: { col: 'txnDate', dir: 'desc' },
    defaultDir: (col) => (col === 'txnDate' || col === 'ajeNumber' || col === 'total' ? 'desc' : 'asc'),
  });
  useEffect(() => setPage(0), [view.signature]);
  const sortQs = view.sortCol ? `&sortBy=${view.sortCol}&sortDir=${view.sortDir}` : '';

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['tb', 'ajes', fiscalYear, includeVoid, page, view.sortCol, view.sortDir],
    queryFn: () => apiClient<{ ajes: Aje[]; total: number }>(
      `/tb/ajes?fiscalYear=${fiscalYear}&includeVoid=${includeVoid}&limit=${PAGE_SIZE}&offset=${page * PAGE_SIZE}${sortQs}`,
    ),
  });

  // With a closing date password set, reversing or voiding an AJE in the
  // closed period is refused until the password is entered: ask, then resend.
  const closedPeriod = useClosedPeriodPrompt('Continue');
  const act = useMutation({
    mutationFn: ({ id, action, reason, answer }: { id: string; action: 'reverse' | 'duplicate' | 'void'; reason?: string; answer?: ClosedPeriodAnswer }) =>
      apiClient(`/tb/ajes/${id}/${action}`, {
        method: 'POST',
        body: reason || answer ? JSON.stringify({ ...(reason ? { reason } : {}), ...answer }) : undefined,
      }),
    onSuccess: (_res, { action }) => {
      queryClient.invalidateQueries({ queryKey: ['tb'] });
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      publishTbChange(activeCompanyId());
      toast.success(action === 'void' ? 'AJE voided' : action === 'reverse' ? 'Reversing AJE posted' : 'AJE duplicated');
    },
    onError: (e, vars) => {
      if (closedPeriod.handle(e, (answer) => act.mutate({ ...vars, answer }))) return;
      toast.error(isApiError(e) ? e.message : 'Action failed');
    },
  });

  const closeVoid = () => { setVoidTarget(null); setVoidReason(''); };
  useEffect(() => {
    if (!voidTarget) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setVoidTarget(null); setVoidReason(''); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [voidTarget]);
  // A reversal carries "Reversal of AJE-00N" in its memo. Only the entries on
  // this page are looked at, so no match is not proof that none exists. The
  // server is the check: it refuses a second reversal while the first is not
  // void (409 AJE_ALREADY_REVERSED), and its message is shown as the error.
  const reversalOf = (aje: Aje): Aje | undefined => (aje.ajeNumberLabel
    ? data?.ajes.find((o) => o.id !== aje.id && o.status !== 'void'
      && (o.memo === `Reversal of ${aje.ajeNumberLabel}` || (o.memo ?? '').startsWith(`Reversal of ${aje.ajeNumberLabel} `)))
    : undefined);
  const earlierReversal = reverseTarget ? reversalOf(reverseTarget) : undefined;

  const total = (aje: Aje) => aje.lines.reduce((sum, l) => sum + (parseFloat(l.debit) || 0), 0);

  return (
    <div className="p-6">
      {closedPeriod.dialog}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Adjusting Entries</h1>
          <p className="text-gray-600 text-sm">Firm AJEs post to the general ledger and appear on client reports read-only.</p>
        </div>
        <Button onClick={() => navigate('/tb/ajes/new')}>New AJE</Button>
      </div>

      <div className="flex flex-wrap items-center gap-3 mb-4">
        <label className="text-sm text-gray-700" htmlFor="aje-fy">Fiscal year</label>
        <input id="aje-fy" type="number" value={fiscalYear}
          onChange={(e) => { const v = Number(e.target.value); if (v >= 2000 && v <= 2100) { setFiscalYear(v); setPage(0); } }}
          className="w-24 rounded-lg border border-gray-300 px-3 py-2 text-sm" />
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" checked={includeVoid} onChange={(e) => { setIncludeVoid(e.target.checked); setPage(0); }} />
          Include void
        </label>
      </div>

      {isLoading && <LoadingSpinner className="py-12" />}
      {isError && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
          Failed to load AJEs. <button onClick={() => refetch()} className="underline font-medium">Retry</button>
        </div>
      )}
      {data && data.ajes.length === 0 && (
        <p className="text-sm text-gray-500 py-8">No adjusting entries for FY{fiscalYear}.</p>
      )}
      {data && data.ajes.length > 0 && (
        <>
          <div className={`rounded-lg border border-gray-200 bg-white ${STICKY_TABLE_CARD}`}>
            <table className="w-full text-sm">
              <thead className={`bg-white ${STICKY_THEAD}`}>
                <tr className="text-left text-xs uppercase text-gray-500 border-b border-gray-200">
                  <SortableTh padding="px-4 py-2" label="#" {...view.thProps('ajeNumber')} />
                  <SortableTh padding="px-4 py-2" label="Date" {...view.thProps('txnDate')} />
                  <SortableTh padding="px-4 py-2" label="Memo" {...view.thProps('memo')} />
                  <SortableTh padding="px-4 py-2" label="Basis" {...view.thProps('basis')} />
                  <SortableTh padding="px-4 py-2" align="right" label="Amount" {...view.thProps('total')} />
                  <SortableTh padding="px-4 py-2" label="Status" {...view.thProps('status')} />
                  <th className="px-4 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {data.ajes.map((aje) => (
                  <tr key={aje.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="px-4 py-2">
                      <Link to={`/transactions/${aje.id}`} className="font-mono text-xs text-purple-700 font-medium">
                        {aje.ajeNumberLabel ?? '—'}
                      </Link>
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap">{aje.txnDate}</td>
                    <td className="px-4 py-2 max-w-md truncate">{aje.memo || '—'}</td>
                    <td className="px-4 py-2">{aje.basis === 'both' ? '—' : aje.basis}</td>
                    <td className="px-4 py-2 text-right font-mono tabular-nums">{usd(total(aje))}</td>
                    <td className="px-4 py-2">
                      {aje.status === 'void'
                        ? <span className="text-xs px-2 py-0.5 rounded-full bg-red-100 text-red-700">void</span>
                        : <span className="text-xs px-2 py-0.5 rounded-full bg-green-100 text-green-700">posted</span>}
                    </td>
                    <td className="px-4 py-2 text-right whitespace-nowrap">
                      {aje.status !== 'void' && (
                        <>
                          <button className="text-xs text-gray-500 hover:text-blue-600 underline mr-3"
                            onClick={() => navigate(`/tb/ajes/${aje.id}/edit`)}>edit</button>
                          <button className="text-xs text-gray-500 hover:text-blue-600 underline mr-3"
                            disabled={act.isPending}
                            onClick={() => setReverseTarget(aje)}
                            title="Post a reversing entry dated the first day of the next month">
                            reverse
                          </button>
                          <button className="text-xs text-gray-500 hover:text-blue-600 underline mr-3"
                            onClick={() => navigate(`/tb/ajes/new?from=${aje.id}`)}
                            title="Open a copy to change before it is posted">duplicate</button>
                          <button className="text-xs text-gray-500 hover:text-red-600 underline"
                            onClick={() => setVoidTarget(aje)}>void</button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3">
            <Pagination total={data.total} limit={PAGE_SIZE} offset={page * PAGE_SIZE}
              onChange={(offset) => setPage(Math.floor(offset / PAGE_SIZE))} unit="entries" />
          </div>
        </>
      )}

      <ConfirmDialog
        open={reverseTarget !== null}
        title={`Post a reversing entry for ${reverseTarget?.ajeNumberLabel ?? 'this AJE'}?`}
        message={reverseTarget
          ? `It posts to the ledger at once, dated ${reversalDateFor(reverseTarget.txnDate)}, with the debits and credits swapped. To undo it, void the new entry.${
            earlierReversal ? ` ${earlierReversal.ajeNumberLabel ?? 'Another entry'} (${earlierReversal.txnDate}) already looks like a reversal of this entry. If it is, void it before you reverse this entry again.` : ''}`
          : undefined}
        confirmLabel="Post reversing entry"
        variant={earlierReversal ? 'danger' : 'primary'}
        onConfirm={() => {
          if (reverseTarget) act.mutate({ id: reverseTarget.id, action: 'reverse' });
          setReverseTarget(null);
        }}
        onCancel={() => setReverseTarget(null)}
      />

      {/* Void: asks for the reason (it is kept in the audit trail). */}
      {voidTarget && (
        <div role="dialog" aria-modal="true" aria-labelledby="aje-void-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <form className="bg-white rounded-lg shadow-xl w-full max-w-md mx-4"
            onSubmit={(e) => {
              e.preventDefault();
              const reason = voidReason.trim();
              if (!reason) return;
              act.mutate({ id: voidTarget.id, action: 'void', reason });
              closeVoid();
            }}>
            <div className="px-6 py-4 border-b border-gray-200">
              <h3 id="aje-void-title" className="text-lg font-semibold text-gray-900">Void {voidTarget.ajeNumberLabel ?? 'AJE'}?</h3>
            </div>
            <div className="px-6 py-4 space-y-3 text-sm text-gray-600">
              <p>Voiding posts reversing lines to the ledger at once. The entry stays in the history, marked void. This cannot be undone.</p>
              <div>
                <label htmlFor="aje-void-reason" className="block text-sm font-medium text-gray-700 mb-1">Reason</label>
                <textarea id="aje-void-reason" value={voidReason} onChange={(e) => setVoidReason(e.target.value)} rows={3} autoFocus
                  className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" placeholder="Why is this entry being voided?" />
              </div>
            </div>
            <div className="flex justify-end gap-3 px-6 py-4 border-t border-gray-200">
              <Button type="button" variant="secondary" onClick={closeVoid}>Cancel</Button>
              <Button type="submit" variant="danger" disabled={!voidReason.trim()}>Void AJE</Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
