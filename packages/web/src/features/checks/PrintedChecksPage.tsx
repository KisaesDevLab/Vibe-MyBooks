// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Printed Checks: find a check that already printed and send it back to the
// print queue to print again. Nothing is voided: the check keeps its amount
// and its place in the books, prints under a new number, and the number it
// carried is recorded as spoiled (listed at the bottom of the page).

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { RotateCcw } from 'lucide-react';
import { usePrintedChecks, useSpoiledCheckNumbers, useRequeueChecks } from '../../api/hooks/usePrintedChecks';
import { useCheckSettings } from '../../api/hooks/useChecks';
import { AccountSelector } from '../../components/forms/AccountSelector';
import { DatePicker } from '../../components/forms/DatePicker';
import { Button } from '../../components/ui/Button';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { ErrorMessage } from '../../components/ui/ErrorMessage';
import { Pagination } from '../../components/ui/Pagination';
import { reconcileErrorMessage } from '../banking/reconcileErrors';
import { formatMoney } from '../../utils/money';

const PAGE_SIZE = 50;

const SPOILED_REASON: Record<string, string> = {
  requeue: 'Returned to queue',
  reprint: 'Batch reprinted',
  edit_reprint: 'Edited and reprinted',
};

const dateOnly = (v: string | null | undefined) => (v ? String(v).slice(0, 10) : '—');
const dateTime = (v: string | null | undefined) => {
  if (!v) return '—';
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString();
};

export function PrintedChecksPage() {
  const { data: settingsData } = useCheckSettings();
  const [bankAccountId, setBankAccountId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState(false);
  const [requeueError, setRequeueError] = useState('');
  const [note, setNote] = useState('');

  // Start on the check-printing default bank account, once.
  const defaultBank = settingsData?.settings?.defaultBankAccountId || '';
  useEffect(() => {
    if (defaultBank) setBankAccountId((cur) => cur || defaultBank);
  }, [defaultBank]);

  // A changed filter starts at page one with nothing ticked.
  useEffect(() => { setOffset(0); setSelected(new Set()); }, [bankAccountId, startDate, endDate]);

  const printed = usePrintedChecks({
    bankAccountId, startDate: startDate || undefined, endDate: endDate || undefined, limit: PAGE_SIZE, offset,
  });
  const spoiled = useSpoiledCheckNumbers(bankAccountId);
  const requeue = useRequeueChecks();

  const rows = printed.data?.data ?? [];
  // A void or deleted check stays as it is; only posted checks can go back.
  const canReturn = (r: { status: string }) => r.status === 'posted';
  const returnable = rows.filter(canReturn);
  const allTicked = returnable.length > 0 && returnable.every((r) => selected.has(r.id));

  const toggle = (id: string) => setSelected((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const toggleAll = () => setSelected(allTicked ? new Set() : new Set(returnable.map((r) => r.id)));

  const tickedRows = rows.filter((r) => selected.has(r.id));
  const tickedNumbers = tickedRows.map((r) => r.checkNumber).filter((n) => n !== null && n !== undefined).join(', ');

  const handleReturn = async () => {
    setRequeueError('');
    try {
      const ids = tickedRows.map((r) => r.id);
      const result = await requeue.mutateAsync(ids);
      const skipped = result?.skipped?.length ?? 0;
      const sent = ids.length - skipped;
      setNote(
        `${sent} check${sent === 1 ? '' : 's'} returned to the print queue.`
        + (skipped > 0 ? ` ${skipped} void or deleted check${skipped === 1 ? ' was' : 's were'} left as ${skipped === 1 ? 'it is' : 'they are'}.` : ''),
      );
      setSelected(new Set());
      setConfirming(false);
    } catch (err) {
      // Closed period, a check that is gone, ...: nothing was sent back.
      setRequeueError(reconcileErrorMessage(err, 'The checks could not be returned to the queue. Nothing was changed.'));
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <h1 className="text-2xl font-bold text-gray-900">Printed Checks</h1>
        <Link to="/checks/print" className="text-sm text-primary-600 hover:underline">Go to Print Checks</Link>
      </div>
      <p className="text-sm text-gray-600 mb-6 max-w-3xl">
        To print a check again, tick it and choose Return to print queue, then print it from Print Checks.
        The check is not voided. It prints under a new number, and the number it had is recorded as spoiled.
      </p>

      {note && (
        <div role="status" className="mb-4 flex items-center justify-between rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
          <span>{note} <Link to="/checks/print" className="underline font-medium">Print them now</Link></span>
          <button type="button" onClick={() => setNote('')} className="text-xs underline">Dismiss</button>
        </div>
      )}

      <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-6 mb-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <AccountSelector label="Bank Account" value={bankAccountId} onChange={setBankAccountId} accountTypeFilter="asset" required />
          <DatePicker label="Check date from" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          <DatePicker label="Check date to" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden mb-2">
        {!bankAccountId ? (
          <p className="p-6 text-sm text-gray-500">Choose a bank account to see its printed checks.</p>
        ) : printed.isLoading ? (
          <LoadingSpinner className="py-12" />
        ) : printed.isError ? (
          <ErrorMessage message="Couldn't load the printed checks." onRetry={() => { void printed.refetch(); }} />
        ) : rows.length === 0 ? (
          <p className="p-6 text-sm text-gray-500">No printed checks for this account{startDate || endDate ? ' in these dates' : ''}.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead>
                <tr className="border-b bg-gray-50">
                  <th className="w-10 py-2 px-3">
                    <input type="checkbox" aria-label="Tick all" checked={allTicked} onChange={toggleAll} disabled={returnable.length === 0} />
                  </th>
                  <th className="text-left text-xs font-medium text-gray-500 uppercase py-2 px-3">Check #</th>
                  <th className="text-left text-xs font-medium text-gray-500 uppercase py-2 px-3">Check date</th>
                  <th className="text-left text-xs font-medium text-gray-500 uppercase py-2 px-3">Payee</th>
                  <th className="text-right text-xs font-medium text-gray-500 uppercase py-2 px-3">Amount</th>
                  <th className="text-left text-xs font-medium text-gray-500 uppercase py-2 px-3">Printed</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b last:border-0">
                    <td className="py-2 px-3">
                      {canReturn(r) && (
                        <input
                          type="checkbox"
                          aria-label={`Check ${r.checkNumber ?? ''}`}
                          checked={selected.has(r.id)}
                          onChange={() => toggle(r.id)}
                        />
                      )}
                    </td>
                    <td className="py-2 px-3 text-sm font-mono">
                      <Link to={`/transactions/${r.id}`} className="text-primary-600 hover:underline">{r.checkNumber ?? '—'}</Link>
                      {!canReturn(r) && (
                        <span className="ml-2 inline-block px-2 py-0.5 text-xs rounded bg-gray-200 text-gray-700 font-sans">
                          {r.status === 'void' ? 'Void' : r.status}
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-3 text-sm">{dateOnly(r.txnDate)}</td>
                    <td className="py-2 px-3 text-sm">{r.contactName || r.payeeNameOnCheck || '—'}</td>
                    <td className="py-2 px-3 text-sm text-right font-mono">{formatMoney(parseFloat(r.amount || '0') || 0)}</td>
                    <td className="py-2 px-3 text-sm text-gray-600">{dateTime(r.printedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {bankAccountId && printed.data && rows.length > 0 && (
        <Pagination
          total={printed.data.total}
          limit={PAGE_SIZE}
          offset={offset}
          onChange={(next) => { setOffset(next); setSelected(new Set()); }}
          unit="checks"
        />
      )}

      <div className="mt-4 mb-8">
        <Button
          type="button"
          variant="secondary"
          disabled={tickedRows.length === 0}
          onClick={() => { setRequeueError(''); setConfirming(true); }}
        >
          <RotateCcw className="h-4 w-4 mr-2" />
          Return to print queue{tickedRows.length > 0 ? ` (${tickedRows.length})` : ''}
        </Button>
      </div>

      <h2 className="text-lg font-semibold text-gray-900 mb-1">Spoiled check numbers</h2>
      <p className="text-sm text-gray-600 mb-3 max-w-3xl">
        Numbers that were printed and then given up, so a gap in the check numbers can be explained.
      </p>
      <div className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
        {!bankAccountId ? (
          <p className="p-6 text-sm text-gray-500">Choose a bank account above.</p>
        ) : spoiled.isLoading ? (
          <LoadingSpinner className="py-8" />
        ) : spoiled.isError ? (
          <ErrorMessage message="Couldn't load the spoiled numbers." onRetry={() => { void spoiled.refetch(); }} />
        ) : (spoiled.data?.data ?? []).length === 0 ? (
          <p className="p-6 text-sm text-gray-500">No spoiled check numbers for this account.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead>
                <tr className="border-b bg-gray-50">
                  <th className="text-left text-xs font-medium text-gray-500 uppercase py-2 px-3">Number</th>
                  <th className="text-left text-xs font-medium text-gray-500 uppercase py-2 px-3">Check date</th>
                  <th className="text-left text-xs font-medium text-gray-500 uppercase py-2 px-3">Why</th>
                  <th className="text-left text-xs font-medium text-gray-500 uppercase py-2 px-3">When</th>
                  <th className="text-left text-xs font-medium text-gray-500 uppercase py-2 px-3">By</th>
                  <th className="text-left text-xs font-medium text-gray-500 uppercase py-2 px-3">Check</th>
                </tr>
              </thead>
              <tbody>
                {(spoiled.data?.data ?? []).map((s) => (
                  <tr key={`${s.checkId}-${s.checkNumber}-${s.spoiledAt}`} className="border-b last:border-0">
                    <td className="py-2 px-3 text-sm font-mono">{s.checkNumber}</td>
                    <td className="py-2 px-3 text-sm">{dateOnly(s.txnDate)}</td>
                    <td className="py-2 px-3 text-sm">{SPOILED_REASON[s.reason] ?? s.reason}</td>
                    <td className="py-2 px-3 text-sm text-gray-600">{dateTime(s.spoiledAt)}</td>
                    <td className="py-2 px-3 text-sm">{s.spoiledByName || '—'}</td>
                    <td className="py-2 px-3 text-sm">
                      <Link to={`/transactions/${s.checkId}`} className="text-primary-600 hover:underline">Open</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {confirming && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50">
          <div role="dialog" aria-modal="true" aria-label="Return to print queue" className="bg-white rounded-lg shadow-xl w-full max-w-md mx-4 p-6 space-y-4">
            <h2 className="text-lg font-semibold text-gray-900">
              Return {tickedRows.length === 1 ? 'this check' : `these ${tickedRows.length} checks`} to the print queue?
            </h2>
            <p className="text-sm text-gray-600">
              {tickedRows.length === 1 ? 'The check is' : 'The checks are'} not voided and the books do not change.
              {tickedNumbers ? ` Number${tickedRows.length === 1 ? '' : 's'} ${tickedNumbers} will be recorded as spoiled, ` : ' The old numbers will be recorded as spoiled, '}
              and {tickedRows.length === 1 ? 'the check gets a new number' : 'the checks get new numbers'} when printed again. Destroy the old paper {tickedRows.length === 1 ? 'check' : 'checks'}.
            </p>
            {requeueError && <p role="alert" className="text-sm text-red-600">{requeueError}</p>}
            <div className="flex justify-end gap-3">
              <Button type="button" variant="secondary" onClick={() => setConfirming(false)}>Cancel</Button>
              <Button type="button" onClick={() => { void handleReturn(); }} loading={requeue.isPending}>
                Return to print queue
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
