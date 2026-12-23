// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useState, useEffect, useRef, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { reconcileErrorMessage } from '../banking/reconcileErrors';
import { CHECK_LAYOUTS, CHECK_MEMO_PRINT_LIMIT, STEP_UP_REQUIRED, type CheckLayout } from '@kis-books/shared';
import { usePrintQueue, usePrintChecks, useCheckSettings, useUpdateCheckMemo, CHECK_MEMO_MUTATION_KEY } from '../../api/hooks/useChecks';
import { useMySignatures, useStepUpMethod, useStepUp } from '../../api/hooks/useCheckSignatures';
import { useMutation, useIsMutating } from '@tanstack/react-query';
import { apiClient, isApiError } from '../../api/client';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { ErrorMessage } from '../../components/ui/ErrorMessage';
import { AccountSelector } from '../../components/forms/AccountSelector';
import { SortableTh } from '../../components/ui/SortableTh';
import { useColumnView } from '../../hooks/useColumnView';
import { distinctOptions, selectRows } from '../../utils/columnView';
import { CheckCircle, Printer, AlertTriangle, RotateCcw, Mail, PenLine, ShieldCheck } from 'lucide-react';

import { formatMoney } from '../../utils/money';
type FlowStep = 'select' | 'rendering' | 'confirm';

// The queue loads whole (no paging), so it sorts and filters client-side.
type QueueSortKey = 'date' | 'payee' | 'amount' | 'memo';
const QUEUE_SORT_KEYS: readonly QueueSortKey[] = ['date', 'payee', 'amount', 'memo'];

/**
 * The memo line as it will print, editable in place. `printedMemo` wins over
 * the internal memo and an empty string is a real value meaning "no memo",
 * hence `??` rather than `||`.
 */
function MemoCell({ checkId, printedMemo, memo }: {
  checkId: string;
  printedMemo: string | null;
  memo?: string | null;
}) {
  const current = printedMemo ?? memo ?? '';
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(current);
  const updateMemo = useUpdateCheckMemo();

  const open = () => { setDraft(current); setEditing(true); };
  const commit = () => {
    setEditing(false);
    if (draft === current) return;
    updateMemo.mutate({ id: checkId, printedMemo: draft });
  };

  if (editing) {
    return (
      <div>
        <input
          autoFocus
          value={draft}
          maxLength={255}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') { e.preventDefault(); commit(); }
            if (e.key === 'Escape') { e.preventDefault(); setEditing(false); }
          }}
          className="block w-full rounded border border-primary-400 px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
          aria-label="Memo printed on this check"
        />
        {draft.length > CHECK_MEMO_PRINT_LIMIT && (
          <p className="mt-1 text-xs text-amber-600">
            Only about the first {CHECK_MEMO_PRINT_LIMIT} characters fit on the memo line.
          </p>
        )}
      </div>
    );
  }

  return (
    <div>
      <button
        type="button"
        onClick={open}
        className="group flex w-full items-center gap-1.5 text-left text-sm text-gray-500 hover:text-gray-900"
        title="Click to edit the memo that prints on this check"
      >
        <span className={current ? '' : 'italic text-gray-400'}>
          {updateMemo.isPending ? draft : current || 'Add memo'}
        </span>
        <PenLine className="h-3 w-3 shrink-0 text-gray-300 group-hover:text-primary-600" />
      </button>
      {/* The list refetches on failure, so without this the memo would just
          snap back to its old value with no explanation. */}
      {updateMemo.isError && (
        <p className="mt-1 text-xs text-red-600">{updateMemo.error.message}</p>
      )}
    </div>
  );
}

export function PrintChecksPage() {
  const navigate = useNavigate();

  const [bankAccountId, setBankAccountId] = useState('');
  const [startingCheckNumber, setStartingCheckNumber] = useState('');
  const [format, setFormat] = useState<CheckLayout>('voucher');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [flowStep, setFlowStep] = useState<FlowStep>('select');
  const [printedCheckIds, setPrintedCheckIds] = useState<string[]>([]);
  // The starting number actually used for the batch being confirmed. Captured
  // at print time so the confirm dialog shows the printed range, not the
  // next batch's (which the post-print settings refetch would otherwise show).
  const [printedStartNumber, setPrintedStartNumber] = useState(0);
  const [printError, setPrintError] = useState('');
  // The batch being confirmed, captured at print time (the queue refetch
  // drops printed checks, so payee and amount are not there to look up
  // later). Numbers run in this order from the starting number.
  const [printedChecks, setPrintedChecks] = useState<Array<{ id: string; payee: string; amount: string; number: number }>>([]);
  // Ticked in the "Did the checks print correctly?" box: the ones that did not.
  const [badPrintIds, setBadPrintIds] = useState<Set<string>>(new Set());
  const [requeueError, setRequeueError] = useState('');
  const [requeueNote, setRequeueNote] = useState('');

  const { data: settingsData } = useCheckSettings();
  const { data, isLoading, isError, refetch } = usePrintQueue(bankAccountId || undefined);
  const printChecks = usePrintChecks();
  // In-flight inline memo edits from the queue table (see MemoCell).
  const memoSaving = useIsMutating({ mutationKey: CHECK_MEMO_MUTATION_KEY });

  // Signature selection: none available = today's behavior; exactly one =
  // auto-selected; several = dropdown (plus an explicit "no signature").
  const { data: mySigData } = useMySignatures();
  const mySignatures = mySigData?.signatures || [];
  const [signatureId, setSignatureId] = useState('');
  const sigDefaulted = useRef(false);
  useEffect(() => {
    if (!sigDefaulted.current && mySignatures.length === 1) {
      setSignatureId(mySignatures[0]!.id);
      sigDefaulted.current = true;
    }
  }, [mySignatures]);
  const selectedSignature = mySignatures.find((s) => s.id === signatureId);

  // Step-up: a short-lived server-issued token proves fresh re-auth. Kept in
  // memory only; when it expires mid-session the server's 403 re-prompts.
  const [stepUp, setStepUp] = useState<{ token: string; expiresAt: string } | null>(null);
  const [showStepUpModal, setShowStepUpModal] = useState(false);
  const stepUpIsFresh = !!stepUp && new Date(stepUp.expiresAt).getTime() - 15000 > Date.now();
  const { data: stepUpMethodData } = useStepUpMethod(!!signatureId);
  const stepUpMutation = useStepUp();
  const [stepUpCredential, setStepUpCredential] = useState('');
  const [stepUpError, setStepUpError] = useState('');

  // Default the layout to the tenant's configured check-printing format
  // (Settings → Check Printing). Runs once when settings first load, so a
  // manual change by the user afterward is preserved.
  const formatDefaulted = useRef(false);
  useEffect(() => {
    const f = settingsData?.settings?.format as CheckLayout | undefined;
    if (!formatDefaulted.current && f && CHECK_LAYOUTS.some((l) => l.value === f)) {
      setFormat(f);
      formatDefaulted.current = true;
    }
  }, [settingsData]);

  // "Print #10 Envelopes" from the confirm step — opens an envelope PDF for
  // the just-printed checks WITHOUT dismissing the popup (the operator still
  // has to answer whether the checks printed).
  const [envelopeError, setEnvelopeError] = useState('');
  const [envelopeLoading, setEnvelopeLoading] = useState(false);
  const handlePrintEnvelopes = async () => {
    setEnvelopeError('');
    setEnvelopeLoading(true);
    try {
      const token = localStorage.getItem('accessToken');
      const res = await fetch(`${import.meta.env.BASE_URL}api/v1/checks/envelopes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ checkIds: printedCheckIds }),
      });
      if (!res.ok) throw new Error('Failed to render envelopes');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank');
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err) {
      setEnvelopeError(err instanceof Error ? err.message : 'Envelope print failed');
    } finally {
      setEnvelopeLoading(false);
    }
  };

  const requeueMutation = useMutation({
    mutationFn: (checkIds: string[]) =>
      apiClient<{ skipped?: Array<{ id: string; reason: string }> }>('/checks/requeue', { method: 'POST', body: JSON.stringify({ checkIds }) }),
    onSuccess: () => refetch(),
  });

  const allItems = data?.data || [];
  const view = useColumnView<QueueSortKey>('vibe:print-checks:view', {
    sortKeys: QUEUE_SORT_KEYS,
    defaultDir: (k) => (k === 'date' ? 'desc' : 'asc'),
  });
  const payeeOf = (i: (typeof allItems)[number]) => i.payeeNameOnCheck || i.contactName || '';
  const items = selectRows(allItems, view, {
    filterValue: { payee: payeeOf },
    sortValue: {
      date: (i) => i.txnDate,
      payee: payeeOf,
      amount: (i) => parseFloat(i.amount) || 0,
      memo: (i) => i.printedMemo ?? i.memo ?? '',
    },
  });
  const payeeOptions = distinctOptions(allItems.map(payeeOf));
  // A row hidden by a filter must never stay selected — it would print.
  useEffect(() => {
    setSelected((prev) => {
      const visible = new Set(items.map((i) => i.id));
      const next = new Set([...prev].filter((id) => visible.has(id)));
      return next.size === prev.size ? prev : next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.signature, allItems]);
  // Next check number is tracked per bank account; fall back to the legacy
  // company-wide value, then 1. A manual entry in the input overrides it.
  const perAccountNext = bankAccountId
    ? settingsData?.settings?.nextCheckNumbers?.[bankAccountId]
    : undefined;
  const effectiveStartNumber = startingCheckNumber
    || String(perAccountNext ?? settingsData?.settings?.nextCheckNumber ?? 1);

  const toggleSelect = (id: string) => {
    setSelected((prev) => { const next = new Set(prev); next.has(id) ? next.delete(id) : next.add(id); return next; });
  };

  const toggleAll = () => {
    setSelected(items.length > 0 && selected.size === items.length ? new Set() : new Set(items.map((i) => i.id)));
  };

  const selectedItems = items.filter((i) => selected.has(i.id));
  const selectedTotal = selectedItems.reduce((sum, i) => sum + (parseFloat(i.amount) || 0), 0);

  // Over-cap checks in the selection print with a blank signature line —
  // derived from data already on the page so the warning shows BEFORE the
  // operator hits Print (the server enforces the same rule at render/print).
  const overCapItems = selectedSignature?.maxAmount
    ? selectedItems.filter((i) => (parseFloat(i.amount) || 0) > Number(selectedSignature.maxAmount))
    : [];

  const handlePrint = async (e: FormEvent) => {
    e.preventDefault();
    if (selected.size === 0 || !bankAccountId) return;
    // Signature-bearing prints require fresh re-authentication first.
    if (signatureId && !stepUpIsFresh) {
      setStepUpCredential('');
      setStepUpError('');
      setShowStepUpModal(true);
      return;
    }
    await doPrint(signatureId ? stepUp?.token : undefined);
  };

  const handleStepUpSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setStepUpError('');
    try {
      const method = stepUpMethodData?.method || 'password';
      const result = await stepUpMutation.mutateAsync(
        method === 'totp' ? { totpCode: stepUpCredential } : { password: stepUpCredential },
      );
      setStepUp({ token: result.stepUpToken, expiresAt: result.expiresAt });
      setShowStepUpModal(false);
      await doPrint(result.stepUpToken);
    } catch (err) {
      setStepUpError(err instanceof Error ? err.message : 'Verification failed');
    }
  };

  const doPrint = async (stepUpToken?: string) => {
    const checkIds = Array.from(selected);
    // Resolve the starting number ONCE for this batch so render and print use
    // the identical value even if the settings query refetches mid-flight.
    const startNum = Number(effectiveStartNumber);
    setPrintedCheckIds(checkIds);
    setPrintedStartNumber(startNum);
    setPrintedChecks(checkIds.map((id, i) => {
      const item = allItems.find((q) => q.id === id);
      return { id, payee: item?.payeeNameOnCheck || item?.contactName || '', amount: item?.amount || '0', number: startNum + i };
    }));
    setBadPrintIds(new Set());
    setRequeueError('');
    setRequeueNote('');
    setFlowStep('rendering');
    setPrintError('');

    try {
      // Step 1: Generate the check PDF. startNum is passed so the rendered
      // checks carry the same numbers (and MICR serials) that the /print call
      // below will record.
      const token = localStorage.getItem('accessToken');
      const res = await fetch(`${import.meta.env.BASE_URL}api/v1/checks/render`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          checkIds, format, startingCheckNumber: startNum,
          ...(signatureId ? { signatureId, stepUpToken } : {}),
        }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => null);
        if (body?.error?.code === 'STEP_UP_REQUIRED') {
          // Grace window expired between prints — clear and re-prompt.
          setStepUp(null);
          setFlowStep('select');
          setStepUpCredential('');
          setStepUpError('');
          setShowStepUpModal(true);
          return;
        }
        throw new Error(body?.error?.message || 'Failed to render checks');
      }

      // Server-rendered PDF (vector layout + MICR — print at 100% /
      // "Actual size", never "Fit to page").
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const printWindow = window.open(url, '_blank');
      if (printWindow) {
        printWindow.focus();
      }
      // Clean up after a delay
      setTimeout(() => URL.revokeObjectURL(url), 60000);

      // Step 2: Mark checks as printed in the database
      await printChecks.mutateAsync({
        bankAccountId,
        checkIds,
        startingCheckNumber: startNum,
        format,
        ...(signatureId ? { signatureId, stepUpToken } : {}),
      });

      // A manual starting number applies to THIS batch only — clear it so the
      // next batch defaults to the (now advanced) per-account counter instead
      // of reusing the same number and printing duplicate check serials.
      setStartingCheckNumber('');

      // Step 3: Show confirmation
      setFlowStep('confirm');
    } catch (err) {
      // The grace token can also expire between render and print — the
      // /print 403 must re-prompt just like the render one (the print is
      // atomic server-side, so nothing was recorded; safe to redo).
      if (isApiError(err) && err.code === STEP_UP_REQUIRED) {
        setStepUp(null);
        setFlowStep('select');
        setStepUpCredential('');
        setStepUpError('');
        setShowStepUpModal(true);
        return;
      }
      setPrintError(err instanceof Error ? err.message : 'Print failed');
      setFlowStep('select');
    }
  };

  const handleConfirmPrinted = () => {
    // All good — clear and refresh
    setSelected(new Set());
    setPrintedCheckIds([]);
    setFlowStep('select');
    refetch();
  };

  const handleDidNotPrint = async () => {
    // Send back the ticked checks, or the whole batch when none is ticked.
    // A refusal (closed period, a check that is no longer there) is said in
    // the box, which stays open: nothing was sent back.
    const ids = badPrintIds.size > 0 ? printedCheckIds.filter((id) => badPrintIds.has(id)) : printedCheckIds;
    setRequeueError('');
    try {
      const result = await requeueMutation.mutateAsync(ids);
      const skipped = result?.skipped?.length ?? 0;
      setRequeueNote(
        `${ids.length - skipped} check${ids.length - skipped === 1 ? '' : 's'} returned to the print queue. `
        + 'The old check numbers are recorded as spoiled.'
        + (skipped > 0 ? ` ${skipped} void or deleted check${skipped === 1 ? ' was' : 's were'} left as ${skipped === 1 ? 'it is' : 'they are'}.` : ''),
      );
      setSelected(new Set());
      setPrintedCheckIds([]);
      setPrintedChecks([]);
      setBadPrintIds(new Set());
      setFlowStep('select');
    } catch (err) {
      setRequeueError(reconcileErrorMessage(err, 'The checks could not be returned to the queue. Nothing was changed.'));
    }
  };

  const formatAmount = (amount: string) => formatMoney((parseFloat(amount) || 0));

  if (isLoading) return <LoadingSpinner className="py-12" />;
  if (isError) return <ErrorMessage onRetry={() => refetch()} />;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Print Checks</h1>
        <Link to="/checks/printed" className="text-sm text-primary-600 hover:underline">
          Printed checks and reprints
        </Link>
      </div>

      {requeueNote && (
        <div role="status" className="mb-4 flex items-center justify-between rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
          <span>{requeueNote}</span>
          <button type="button" onClick={() => setRequeueNote('')} className="text-xs underline">Dismiss</button>
        </div>
      )}

      {printError && (
        <div
          role="alert"
          className="mb-4 flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          <span>{printError}</span>
          <button
            type="button"
            onClick={() => setPrintError('')}
            className="text-red-500 hover:text-red-700 text-xs underline"
          >
            Dismiss
          </button>
        </div>
      )}

      <form onSubmit={handlePrint} className="space-y-6">
        {/* Controls */}
        <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-6">
          <div className="grid grid-cols-3 gap-4">
            <AccountSelector label="Bank Account" value={bankAccountId}
              onChange={(val) => { setBankAccountId(val); setSelected(new Set()); }}
              accountTypeFilter="asset" required />
            <Input label="Starting Check Number" type="number"
              value={startingCheckNumber || String(perAccountNext ?? settingsData?.settings?.nextCheckNumber ?? '')}
              onChange={(e) => setStartingCheckNumber(e.target.value)} min={1} required />
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Format</label>
              <div className="flex flex-wrap gap-2 mt-1">
                {CHECK_LAYOUTS.map((f) => (
                  <button key={f.value} type="button" onClick={() => setFormat(f.value)} title={f.description}
                    className={`px-4 py-2 text-sm rounded-lg border transition-colors ${
                      format === f.value ? 'bg-primary-50 border-primary-300 text-primary-700 font-medium' : 'border-gray-200 text-gray-600 hover:bg-gray-50'
                    }`}>
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Signature — only shown when this user is authorized for one */}
          {mySignatures.length > 0 && (
            <div className="mt-4 pt-4 border-t border-gray-100 flex items-center gap-3">
              <PenLine className="h-4 w-4 text-gray-500" />
              {mySignatures.length === 1 ? (
                <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                  <input type="checkbox" className="rounded" checked={!!signatureId}
                    onChange={(e) => setSignatureId(e.target.checked ? mySignatures[0]!.id : '')} />
                  Sign checks as <span className="font-medium">{mySignatures[0]!.label}</span>
                </label>
              ) : (
                <label className="flex items-center gap-2 text-sm text-gray-700">
                  Sign checks as
                  <select value={signatureId} onChange={(e) => setSignatureId(e.target.value)}
                    className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm text-gray-700">
                    <option value="">No signature</option>
                    {mySignatures.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                  </select>
                </label>
              )}
              {selectedSignature?.maxAmount && (
                <span className="text-xs text-gray-500">
                  signs up to {formatMoney(Number(selectedSignature.maxAmount))}
                </span>
              )}
              {signatureId && (
                <span className="ml-auto inline-flex items-center gap-1 text-xs text-gray-500">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {stepUpIsFresh ? 'Identity verified' : 'Verification required at print'}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Over-cap warning — shown BEFORE printing so the operator knows
            exactly which checks will come out unsigned. */}
        {signatureId && overCapItems.length > 0 && (
          <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            <p className="flex items-center gap-2 font-medium">
              <AlertTriangle className="h-4 w-4" />
              {overCapItems.length} of {selectedItems.length} selected check{overCapItems.length > 1 ? 's exceed' : ' exceeds'} the
              {formatMoney(Number(selectedSignature!.maxAmount))} limit for “{selectedSignature!.label}” and will print
              <span className="font-semibold"> without a signature</span>:
            </p>
            <ul className="mt-1 ml-6 list-disc">
              {overCapItems.slice(0, 5).map((i) => (
                <li key={i.id}>{i.payeeNameOnCheck || i.contactName} — {formatAmount(i.amount)}</li>
              ))}
              {overCapItems.length > 5 && <li>…and {overCapItems.length - 5} more</li>}
            </ul>
          </div>
        )}

        {/* Print Queue Table */}
        <div className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-x-auto">
          <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-gray-700">Checks Queued for Printing</h2>
            {selected.size > 0 && <div className="text-sm font-medium text-primary-700">{selected.size} selected</div>}
          </div>

          {allItems.length === 0 ? (
            <div className="p-8 text-center text-gray-500 text-sm">
              No checks in the print queue.{!bankAccountId && ' Select a bank account to view queued checks.'}
            </div>
          ) : items.length === 0 ? (
            <div className="p-8 text-center text-gray-500 text-sm">
              No queued checks match the payee filter.{' '}
              <button type="button" className="text-primary-700 underline" onClick={() => view.clearAll()}>Clear filter</button>
            </div>
          ) : (
            <>
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50 text-xs font-medium uppercase text-gray-500">
                  <tr>
                    <th className="px-6 py-3 text-center w-10">
                      <input type="checkbox" checked={items.length > 0 && selected.size === items.length}
                        onChange={toggleAll} className="rounded" />
                    </th>
                    <SortableTh padding="px-6 py-3" label="Date" {...view.thProps('date')} />
                    <SortableTh padding="px-6 py-3" label="Payee" {...view.thProps('payee')} filter={view.filterProps('payee', payeeOptions, { ariaLabel: 'Filter Payee' })} />
                    <SortableTh padding="px-6 py-3" label="Amount" align="right" {...view.thProps('amount')} />
                    <SortableTh padding="px-6 py-3" label="Memo" {...view.thProps('memo')} />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {items.map((item) => (
                    <tr key={item.id} className={`hover:bg-gray-50 cursor-pointer ${selected.has(item.id) ? 'bg-primary-50' : ''}`}
                      onClick={() => toggleSelect(item.id)}>
                      <td className="px-6 py-3 text-center">
                        <input type="checkbox" checked={selected.has(item.id)} onChange={() => toggleSelect(item.id)}
                          onClick={(e) => e.stopPropagation()} className="rounded" />
                      </td>
                      <td className="px-6 py-3 text-sm text-gray-500">{item.txnDate}</td>
                      <td className="px-6 py-3 text-sm text-gray-900">
                        {item.payeeNameOnCheck || item.contactName}
                        {item.source === 'client_portal' && (
                          <span className="ml-2 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-indigo-50 text-indigo-700 border border-indigo-200 align-middle">
                            Client requested
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-3 text-sm text-gray-900 text-right font-mono">{formatAmount(item.amount)}</td>
                      {/* Row click toggles selection; keep memo edits out of it. */}
                      <td className="px-6 py-3" onClick={(e) => e.stopPropagation()}>
                        <MemoCell checkId={item.id} printedMemo={item.printedMemo} memo={item.memo} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="px-6 py-4 border-t border-gray-200 bg-gray-50 flex justify-between items-center">
                <div className="text-sm text-gray-600">{selected.size} of {items.length} checks selected</div>
                <div className="text-right">
                  <p className="text-xs text-gray-500 uppercase">Selected Total</p>
                  <p className="text-xl font-mono font-bold text-gray-900">{formatMoney(selectedTotal)}</p>
                </div>
              </div>
            </>
          )}
        </div>

        {printChecks.error && <p className="text-sm text-red-600">{printChecks.error.message}</p>}

        {/* Actions */}
        <div className="flex justify-end gap-3">
          <Button type="button" variant="secondary" onClick={() => navigate('/transactions')}>Cancel</Button>
          {/* A memo edit commits on blur, so clicking Print straight from the
              input races the save. Hold the print until it lands, or the PDF
              carries the old memo while the record keeps the new one. */}
          <Button
            type="submit"
            loading={flowStep === 'rendering' || memoSaving > 0}
            disabled={selected.size === 0 || !bankAccountId || memoSaving > 0}
          >
            <Printer className="h-4 w-4 mr-2" />
            Print {selected.size > 0 ? `${selected.size} Check${selected.size > 1 ? 's' : ''}` : 'Checks'}
          </Button>
        </div>
      </form>

      {/* Step-up re-authentication — required before any signed print */}
      {showStepUpModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50">
          <form onSubmit={handleStepUpSubmit} className="bg-white rounded-lg shadow-xl w-full max-w-sm mx-4 p-6 space-y-4">
            <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-primary-600" /> Verify it’s you
            </h2>
            <p className="text-sm text-gray-600">
              Printing checks with the “{selectedSignature?.label}” signature requires re-authentication.
              {stepUpMethodData?.method === 'totp'
                ? ' Enter the 6-digit code from your authenticator app.'
                : ' Enter your account password.'}
            </p>
            <Input
              label={stepUpMethodData?.method === 'totp' ? 'Authenticator code' : 'Password'}
              type={stepUpMethodData?.method === 'totp' ? 'text' : 'password'}
              inputMode={stepUpMethodData?.method === 'totp' ? 'numeric' : undefined}
              autoFocus
              value={stepUpCredential}
              onChange={(e) => setStepUpCredential(e.target.value)}
            />
            {stepUpError && <p className="text-sm text-red-600">{stepUpError}</p>}
            <div className="flex justify-end gap-3">
              <Button type="button" variant="secondary" onClick={() => setShowStepUpModal(false)}>Cancel</Button>
              <Button type="submit" loading={stepUpMutation.isPending} disabled={!stepUpCredential}>
                Verify &amp; Print
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Post-Print Confirmation Dialog */}
      {flowStep === 'confirm' && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md mx-4 p-6 space-y-4">
            <h2 className="text-lg font-semibold text-gray-900">Did the checks print correctly?</h2>
            <p className="text-sm text-gray-600">
              {printedCheckIds.length === 1
                ? `Check number ${printedStartNumber} has been assigned.`
                : `Check numbers ${printedStartNumber}–${printedStartNumber + printedCheckIds.length - 1} have been assigned.`}{' '}
              Verify the printed checks match before confirming.
            </p>
            {printedChecks.length > 1 && (
              <div>
                <p className="text-sm text-gray-700 mb-1">If only some went wrong, tick the ones that did not print correctly:</p>
                <ul className="max-h-48 overflow-y-auto rounded-lg border border-gray-200 divide-y divide-gray-100">
                  {printedChecks.map((ch) => (
                    <li key={ch.id}>
                      <label className="flex items-center gap-2 px-3 py-1.5 text-sm cursor-pointer">
                        <input
                          type="checkbox"
                          className="rounded border-gray-300"
                          checked={badPrintIds.has(ch.id)}
                          onChange={() => setBadPrintIds((prev) => {
                            const next = new Set(prev);
                            if (next.has(ch.id)) next.delete(ch.id); else next.add(ch.id);
                            return next;
                          })}
                        />
                        <span className="font-mono">#{ch.number}</span>
                        <span className="flex-1 truncate">{ch.payee || 'No payee'}</span>
                        <span className="font-mono">{formatAmount(ch.amount)}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <p className="text-xs text-gray-500">
              A check returned to the queue is not voided. It prints again under a new number, and its old number is recorded as spoiled.
            </p>
            {requeueError && <p role="alert" className="text-sm text-red-600">{requeueError}</p>}
            <div className="flex flex-col gap-2">
              <Button onClick={handleConfirmPrinted} disabled={badPrintIds.size > 0}>
                <CheckCircle className="h-4 w-4 mr-2" /> Yes, all printed correctly
              </Button>
              <Button variant="danger" onClick={handleDidNotPrint} loading={requeueMutation.isPending}>
                <RotateCcw className="h-4 w-4 mr-2" />{' '}
                {badPrintIds.size > 0
                  ? `Return ${badPrintIds.size} ticked check${badPrintIds.size === 1 ? '' : 's'} to queue`
                  : printedChecks.length > 1 ? 'No, return all to queue' : 'No, return to queue'}
              </Button>
              <Button variant="secondary" onClick={handlePrintEnvelopes} loading={envelopeLoading}>
                <Mail className="h-4 w-4 mr-2" /> Print #10 Envelopes
              </Button>
            </div>
            {envelopeError && (
              <p className="text-sm text-red-600">{envelopeError}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
