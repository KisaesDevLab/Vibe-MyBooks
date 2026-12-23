// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.


import { todayLocalISO } from '../../utils/date';
import { useState, useMemo, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  useStartReconciliation, useReconciliation, useUpdateReconciliationLines, useCompleteReconciliation,
  useReconciliations, useUpdateReconciliation, useCancelReconciliation, useRefreshReconciliation,
  useBankStatements, useAutoClearStatement, type BankStatementRow,
  useDismissStatementGaps, useRestoreStatementGaps, type StatementGapInfo,
  useMatchStatement, useStatementMatches, useReconciliationProof, useConfirmStatementLine, useRejectStatementLine,
  useExcludeStatementLine, useCreateFromStatementLine,
  type StatementMatchResult, type StatementMatchCandidate, type StatementMatchSuggestion,
  type StatementLineSummary, type StatementGroupCandidate, type ConfirmStatementLinePayload,
  type StatementMatchesView,
} from '../../api/hooks/useBanking';
import { apiClient } from '../../api/client';
import { useAccount } from '../../api/hooks/useAccounts';
import { useClosedPeriodPrompt, type ClosedPeriodAnswer } from '../../components/ui/ClosedPeriodDialog';
import { printedStatementBalance } from './statementSign';
import { openAttachmentInTab } from '../attachments/openAttachmentInTab';
import { useSessionState } from '../../hooks/useSessionState';
import { useColumnView } from '../../hooks/useColumnView';
import { selectRows } from '../../utils/columnView';
import { SortableTh } from '../../components/ui/SortableTh';
import { useVoidTransaction } from '../../api/hooks/useTransactions';
import { AccountSelector } from '../../components/forms/AccountSelector';
import { ContactSelector } from '../../components/forms/ContactSelector';
import { DatePicker } from '../../components/forms/DatePicker';
import { MoneyInput } from '../../components/forms/MoneyInput';
import { NumericInput } from '../../components/forms/NumericInput';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { ErrorMessage } from '../../components/ui/ErrorMessage';
import { Pagination } from '../../components/ui/Pagination';
import { useToast } from '../../components/ui/Toaster';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { AlertTriangle, FileText, Sparkles, Wand2, Check, X, Plus, Pencil, RefreshCw, ChevronUp, ChevronDown, FileUp, Ban } from 'lucide-react';
import { CommitInput } from '../../components/forms/CommitInput';
import type { ReconItemFlag } from '@kis-books/shared';
import { ReconProofPanel } from './ReconProofPanel';
import { ReconSignoffPanel } from './ReconSignoffPanel';
import { ReconFlagBadge } from '../reports/reconciliation/ReconProofSections';
import { STICKY_TABLE_CARD, STICKY_THEAD } from '../../components/ui/stickyTable';
import { formatExactMoney, exactAbs, isExactZero, formatMoney } from '../../utils/money';
import { reconcileErrorMessage } from './reconcileErrors';

const money = (v: string | number | null | undefined) =>
  v == null || v === '' ? '—' : formatMoney(parseFloat(String(v)));

function StatementStatusChip({ status }: { status: BankStatementRow['status'] }) {
  const styles: Record<BankStatementRow['status'], string> = {
    reconciled: 'bg-green-100 text-green-700',
    in_progress: 'bg-yellow-100 text-yellow-700',
    not_reconciled: 'bg-gray-100 text-gray-600',
  };
  const labels: Record<BankStatementRow['status'], string> = {
    reconciled: 'Reconciled',
    in_progress: 'In progress',
    not_reconciled: 'Not reconciled',
  };
  return <span className={`text-xs px-2 py-0.5 rounded-full whitespace-nowrap ${styles[status]}`}>{labels[status]}</span>;
}

// Rows-per-page choices for the statements table — GET /banking/statements
// caps limit at 200.
const STMT_PAGE_SIZE_OPTIONS = ['25', '50', '100', '200'];
const STMT_DEFAULT_PAGE_SIZE = '50';

// Statements on file for the tenant (optionally filtered by account), each
// with derived reconciliation status, readiness, and a one-click Reconcile.
interface OfxImportSummary {
  transactionCount: number;
  periodStart: string | null;
  periodEnd: string | null;
  closingBalance: string | null;
  maskedAccountNumber: string | null;
  institutionName: string | null;
}

type OfxImportResponse =
  | { needsAccount: true; summary: OfxImportSummary }
  | { needsAccount?: false; statementId: string; lineCount: number; periodEnd: string; closingBalance: string; accountId: string };

// "No statement on file" warnings. Each month (or a whole account's list)
// can be dismissed for the tenant — e.g. a statement the bank never issued —
// and dismissed months can be brought back.
function StatementGapsBanner({ gaps }: { gaps: StatementGapInfo[] }) {
  const dismiss = useDismissStatementGaps();
  const restore = useRestoreStatementGaps();
  const toast = useToast();
  const onError = (e: unknown) =>
    toast.error(e instanceof Error ? e.message : 'Could not update the statement warning.');
  const open = gaps.filter((g) => g.missingMonths.length > 0);
  const hidden = gaps.filter((g) => (g.dismissedMonths?.length ?? 0) > 0);
  const busy = dismiss.isPending || restore.isPending;
  if (open.length === 0 && hidden.length === 0) return null;
  return (
    <div className="mb-3 space-y-1">
      {open.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-sm text-amber-800 space-y-1">
          {open.map((g) => (
            <p key={g.accountId} className="flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 mt-0.5 flex-shrink-0" />
              <span className="flex flex-wrap items-center gap-x-1 gap-y-1">
                <span className="font-medium">{g.accountName}:</span>
                <span>no statement on file for</span>
                {g.missingMonths.map((m) => (
                  <span key={m} className="inline-flex items-center gap-0.5 rounded bg-amber-100 pl-1.5 pr-0.5">
                    {m}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => dismiss.mutate({ accountId: g.accountId, months: [m] }, { onError })}
                      className="rounded p-0.5 text-amber-700 hover:bg-amber-200 disabled:opacity-50"
                      aria-label={`Dismiss ${m} for ${g.accountName}`}
                      title="Dismiss this month"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
                {g.missingMonths.length > 1 && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => dismiss.mutate({ accountId: g.accountId, months: g.missingMonths }, { onError })}
                    className="ml-1 text-xs text-amber-700 underline hover:text-amber-900 disabled:opacity-50"
                  >
                    Dismiss all
                  </button>
                )}
              </span>
            </p>
          ))}
        </div>
      )}
      {hidden.length > 0 && (
        <p className="text-xs text-gray-500 flex flex-wrap gap-x-3">
          {hidden.map((g) => (
            <span key={g.accountId}>
              {g.accountName}: {g.dismissedMonths!.length} dismissed month{g.dismissedMonths!.length === 1 ? '' : 's'}{' '}
              <span className="text-gray-400">({g.dismissedMonths!.join(', ')})</span>{' '}
              <button
                type="button"
                disabled={busy}
                onClick={() => restore.mutate({ accountId: g.accountId }, { onError })}
                className="text-primary-600 hover:underline disabled:opacity-50"
              >
                Restore
              </button>
            </span>
          ))}
        </p>
      )}
    </div>
  );
}

function StatementsTable({ onStarted }: { onStarted: (reconId: string) => void }) {
  const navigate = useNavigate();
  const [accountFilter, setAccountFilter] = useSessionState('vibe:reconcile:accountFilter', '');
  // Default to "not reconciled" so the operator lands on the statements that
  // still need work; '' = All. Applied client-side to the fetched page (the
  // endpoint takes no status param).
  const [statusFilter, setStatusFilter] = useSessionState<BankStatementRow['status'] | ''>('vibe:reconcile:statusFilter', 'not_reconciled');
  // Server-side pagination — filter changes reset to page 1.
  const [pageSize, setPageSize] = useState(STMT_DEFAULT_PAGE_SIZE);
  const [offset, setOffset] = useState(0);
  const limit = parseInt(pageSize, 10);
  const { data, isLoading, isError, refetch } = useBankStatements(accountFilter || undefined, { limit, offset });
  const startRecon = useStartReconciliation();
  const toast = useToast();
  const qc = useQueryClient();
  const [startingId, setStartingId] = useState('');

  // OFX/QFX/QBO reconcile-only import. The file is read as text and posted;
  // if the server can't infer the account from the file's masked account
  // number, it answers needsAccount and a small picker dialog re-posts with
  // the chosen account.
  const ofxInputRef = useRef<HTMLInputElement>(null);
  const [ofxPending, setOfxPending] = useState<{ content: string; fileName: string; summary: OfxImportSummary } | null>(null);
  const [ofxAccountId, setOfxAccountId] = useState('');
  const importOfx = useMutation({
    mutationFn: (body: { content: string; fileName: string; accountId?: string }) =>
      apiClient<OfxImportResponse>('/banking/statements/import-ofx', { method: 'POST', body: JSON.stringify(body) }),
  });
  const handleOfxResponse = (res: OfxImportResponse, content: string, fileName: string) => {
    if ('needsAccount' in res && res.needsAccount) {
      setOfxAccountId('');
      setOfxPending({ content, fileName, summary: res.summary });
      return;
    }
    setOfxPending(null);
    qc.invalidateQueries({ queryKey: ['bank-statements'] });
    toast.success(`Statement imported — ${res.lineCount} transaction${res.lineCount === 1 ? '' : 's'}, period ending ${res.periodEnd}. Click Reconcile to start matching.`);
  };
  const handleOfxFile = async (file: File) => {
    const content = await file.text();
    importOfx.mutate({ content, fileName: file.name }, {
      onSuccess: (res) => handleOfxResponse(res, content, file.name),
      onError: (err) => toast.error(err instanceof Error ? err.message : 'Could not import the bank file.'),
    });
  };
  const handleOfxConfirmAccount = () => {
    if (!ofxPending || !ofxAccountId) return;
    importOfx.mutate({ content: ofxPending.content, fileName: ofxPending.fileName, accountId: ofxAccountId }, {
      onSuccess: (res) => handleOfxResponse(res, ofxPending.content, ofxPending.fileName),
      onError: (err) => toast.error(err instanceof Error ? err.message : 'Could not import the bank file.'),
    });
  };

  const visibleStatements = (data?.statements ?? []).filter(
    (s) => !statusFilter || s.status === statusFilter,
  );

  const handleReconcile = (stmt: BankStatementRow) => {
    if (stmt.unpostedCount > 0) {
      const ok = window.confirm(
        `${stmt.unpostedCount} imported item${stmt.unpostedCount === 1 ? '' : 's'} from this statement ` +
        `${stmt.unpostedCount === 1 ? 'is' : 'are'} not posted yet — they won't appear on the worksheet ` +
        'until categorized or matched. Start the reconciliation anyway?',
      );
      if (!ok) return;
    }
    setStartingId(stmt.id);
    startRecon.mutate({ statementId: stmt.id }, {
      onSuccess: (res) => onStarted(res.reconciliation.id),
      onError: (err) => toast.error(reconcileErrorMessage(err, 'Could not start reconciliation.')),
      onSettled: () => setStartingId(''),
    });
  };

  return (
    <div className="mb-8">
      <div className="flex items-center gap-4 mb-3 flex-wrap">
        <h2 className="text-lg font-semibold text-gray-900">Statements on File</h2>
        <Button variant="secondary" size="sm" onClick={() => navigate('/banking/statement-upload')}>
          <FileUp className="h-4 w-4 mr-1" /> Import statement (PDF)
        </Button>
        <input
          ref={ofxInputRef}
          type="file"
          accept=".ofx,.qfx,.qbo,application/x-ofx"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleOfxFile(f);
            e.target.value = '';
          }}
        />
        <Button variant="secondary" size="sm" loading={importOfx.isPending && !ofxPending}
          onClick={() => ofxInputRef.current?.click()}>
          <FileUp className="h-4 w-4 mr-1" /> Import bank file (QFX/OFX/QBO)
        </Button>
        {/* This picker only narrows the list below; it does not choose the
            account for "Start Manually" further down. */}
        <div className="w-64">
          <AccountSelector label="Show statements for (empty = all accounts)" value={accountFilter} onChange={(v) => { setAccountFilter(v); setOffset(0); }} accountTypeFilter={['asset', 'liability']} />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value as BankStatementRow['status'] | ''); setOffset(0); }}
          className="rounded-md border-gray-300 text-sm px-3 py-2"
          aria-label="Filter by reconciliation status"
        >
          <option value="">All statuses</option>
          <option value="not_reconciled">Not reconciled</option>
          <option value="in_progress">In progress</option>
          <option value="reconciled">Reconciled</option>
        </select>
        {accountFilter && (
          <button className="text-xs text-gray-500 hover:text-gray-700 underline" onClick={() => { setAccountFilter(''); setOffset(0); }}>
            Clear filter
          </button>
        )}
      </div>

      {isLoading ? (
        <LoadingSpinner className="py-8" />
      ) : isError ? (
        <ErrorMessage message="Couldn't load statements." onRetry={() => refetch()} />
      ) : !data || data.statements.length === 0 ? (
        <div className="bg-white rounded-lg border-2 border-dashed border-gray-300 p-10 text-center">
          <FileUp className="h-10 w-10 text-gray-300 mx-auto mb-3" />
          <p className="text-sm text-gray-600">No statements on file yet.</p>
          <p className="text-xs text-gray-400 mt-1">
            Upload a bank statement PDF (or image) — we’ll extract the lines so you can reconcile against your books.
          </p>
          <div className="mt-4">
            <Button onClick={() => navigate('/banking/statement-upload')}>
              <FileUp className="h-4 w-4 mr-1" /> Upload statement (PDF)
            </Button>
          </div>
        </div>
      ) : (
        <>
          {/* Statement coverage gaps per account */}
          <StatementGapsBanner gaps={data.gaps} />

          {visibleStatements.length === 0 ? (
            <div className="bg-white rounded-lg border p-6 text-sm text-gray-500">
              No statements match this filter.{' '}
              <button className="text-primary-600 hover:underline" onClick={() => setStatusFilter('')}>Show all</button>
            </div>
          ) : (
          <div className="bg-white rounded-lg border shadow-sm overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Account</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Period</th>
                  <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase">Ending Balance</th>
                  <th className="px-4 py-2 text-center text-xs font-medium text-gray-500 uppercase">Readiness</th>
                  <th className="px-4 py-2 text-center text-xs font-medium text-gray-500 uppercase">Status</th>
                  <th className="px-4 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {visibleStatements.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-2">
                      <span className="font-medium text-gray-900">{s.accountName}</span>
                      {s.maskedAccountNumber && <span className="text-gray-400 ml-1">··{s.maskedAccountNumber.slice(-4)}</span>}
                      {s.institutionName && <div className="text-xs text-gray-500">{s.institutionName}</div>}
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap">
                      {s.periodStart ? `${s.periodStart} – ` : ''}{s.periodEnd}
                      {s.goldenRuleStatus === 'discrepancy' && (
                        <span
                          className="inline-flex ml-2 text-amber-600 align-middle"
                          title={`Statement didn't reconcile at import (opening + transactions ≠ closing)${s.goldenRuleDelta ? ` — off by ${formatMoney(Math.abs(parseFloat(s.goldenRuleDelta)))}` : ''}`}
                        >
                          <AlertTriangle className="h-4 w-4" />
                        </span>
                      )}
                      {s.continuityWarning && (
                        <span
                          className="inline-flex ml-1 text-amber-600 align-middle"
                          title={`Opening balance (${money(s.continuityWarning.actual)}) doesn't match the last reconciled ending balance (${money(s.continuityWarning.expected)})`}
                        >
                          <AlertTriangle className="h-4 w-4" />
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2 text-right font-mono">{money(s.closingBalance)}</td>
                    <td className="px-4 py-2 text-center">
                      {s.unpostedCount > 0 ? (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 whitespace-nowrap">
                          {s.unpostedCount} not posted
                        </span>
                      ) : (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-green-100 text-green-700">Ready</span>
                      )}
                    </td>
                    <td className="px-4 py-2 text-center"><StatementStatusChip status={s.status} /></td>
                    <td className="px-4 py-2 text-right whitespace-nowrap">
                      {s.attachmentId && (
                        <Button variant="ghost" size="sm" onClick={() => { void openAttachmentInTab(s.attachmentId!); }} title={s.fileName ?? 'View statement'}>
                          <FileText className="h-4 w-4 mr-1" /> View
                        </Button>
                      )}
                      {s.status === 'not_reconciled' && (
                        <span title={s.accountHasInProgress ? 'A reconciliation is already in progress for this account — finish or cancel it first.' : undefined}>
                          <Button
                            size="sm"
                            onClick={() => handleReconcile(s)}
                            disabled={s.accountHasInProgress || startRecon.isPending}
                            loading={startingId === s.id && startRecon.isPending}
                          >
                            Reconcile
                          </Button>
                        </span>
                      )}
                      {s.status === 'in_progress' && s.reconciliationId && (
                        <Button variant="secondary" size="sm" onClick={() => onStarted(s.reconciliationId!)}>Resume</Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          )}
          <Pagination
            total={data.total}
            limit={limit}
            offset={offset}
            onChange={setOffset}
            unit="statements"
            pageSize={pageSize}
            pageSizeOptions={STMT_PAGE_SIZE_OPTIONS}
            onPageSizeChange={(size) => { setPageSize(size); setOffset(0); }}
          />
        </>
      )}

      {/* OFX import — account picker (file's masked number wasn't seen before) */}
      {ofxPending && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" role="dialog" aria-modal="true" aria-label="Choose account for imported statement">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md mx-4 p-6 space-y-4">
            <h2 className="text-lg font-semibold">Which account is this statement for?</h2>
            <div className="text-sm text-gray-600 space-y-1">
              <p>
                {ofxPending.summary.institutionName ? `${ofxPending.summary.institutionName} — ` : ''}
                {ofxPending.summary.maskedAccountNumber ? `account ··${ofxPending.summary.maskedAccountNumber}, ` : ''}
                {ofxPending.summary.transactionCount} transaction{ofxPending.summary.transactionCount === 1 ? '' : 's'}
                {ofxPending.summary.periodEnd ? `, period ending ${ofxPending.summary.periodEnd}` : ''}
                {ofxPending.summary.closingBalance ? `, ending balance ${formatMoney(parseFloat(ofxPending.summary.closingBalance))}` : ''}.
              </p>
              <p className="text-xs text-gray-400">Your choice is remembered — future files for this account number import without asking.</p>
            </div>
            <AccountSelector value={ofxAccountId} onChange={setOfxAccountId} accountTypeFilter={['asset', 'liability']} />
            <div className="flex justify-end gap-3">
              <Button variant="secondary" onClick={() => setOfxPending(null)}>Cancel</Button>
              <Button onClick={handleOfxConfirmAccount} disabled={!ofxAccountId} loading={importOfx.isPending}>Import statement</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Statement Match Engine (wave 1) ────────────────────────────────

const fmtMoney = (v: string | number) => {
  const n = typeof v === 'number' ? v : parseFloat(v);
  return `${n < 0 ? '-' : ''}${formatMoney(Math.abs(n))}`;
};

// Human evidence chips for one candidate: why the engine thinks this is it.
function evidenceChips(c: StatementMatchCandidate): string[] {
  const chips: string[] = [];
  if (c.idLinked) chips.push('Matched via bank feed');
  if (c.pool === 'A') chips.push('Exact amount');
  else chips.push(`Amount differs by ${formatMoney(Math.abs(c.amountDelta))}`);
  const d = Math.abs(c.dateDiffDays);
  chips.push(d === 0 ? 'Same day' : `${d} day${d === 1 ? '' : 's'} apart`);
  if (c.checkExact && c.checkNumber != null) chips.push(`Check #${c.checkNumber}`);
  else if (!c.idLinked && c.nameScore > 0) chips.push(`Payee ${Math.round(c.nameScore * 100)}%`);
  return chips;
}

// Evidence chips for a grouped set: exact sum is the headline signal.
function groupEvidenceChips(g: StatementGroupCandidate): string[] {
  const n = g.kind === 'one_to_many' ? g.journalLines.length : g.memberStatementLines.length;
  return [
    'Sums exactly',
    `${n} items`,
    g.dateSpanDays === 0 ? 'Same day' : `${g.dateSpanDays}-day span`,
  ];
}

// Wave 2: grouped suggestion — "1 deposit ↔ 3 receipts" with the member
// rows listed, a single Confirm for the whole set, and a set picker when
// the engine found more than one exact-sum set.
function GroupSuggestionCard({
  suggestion, disabled, onConfirm, onReject, pending,
}: {
  suggestion: StatementMatchSuggestion;
  disabled: boolean;
  onConfirm: (payload: ConfirmStatementLinePayload) => void;
  onReject: (lineId: string) => void;
  pending: boolean;
}) {
  const { statementLine: sl } = suggestion;
  const sets = suggestion.groupCandidates ?? [];
  const [pickedIdx, setPickedIdx] = useState(0);
  const g = sets[Math.min(pickedIdx, sets.length - 1)];
  if (!g) return null;

  const isDeposit = parseFloat(sl.amount) > 0;
  const header = g.kind === 'one_to_many'
    ? `1 ${isDeposit ? 'deposit' : 'withdrawal'} ↔ ${g.journalLines.length} ${isDeposit ? 'receipts' : 'payments'}`
    : `${g.memberStatementLines.length} statement lines ↔ 1 book transaction`;

  const handleConfirm = () => {
    if (g.kind === 'one_to_many') {
      onConfirm({ lineId: sl.id, journalLineIds: g.journalLines.map((j) => j.journalLineId) });
    } else {
      onConfirm({
        lineId: sl.id,
        journalLineId: g.journalLines[0]!.journalLineId,
        memberStatementLineIds: g.memberStatementLines.filter((m) => m.id !== sl.id).map((m) => m.id),
      });
    }
  };

  return (
    <div className="border rounded-lg p-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="text-sm min-w-0">
          <p className="text-xs text-gray-500 uppercase mb-0.5">Grouped match — {header}</p>
          <p className="text-gray-900">
            <span className="font-mono">{sl.lineDate}</span>
            <span className="mx-2">·</span>{sl.description || sl.payee || '—'}
            <span className="mx-2">·</span><span className="font-mono font-medium">{fmtMoney(sl.amount)}</span>
          </p>
        </div>
        <div className="flex gap-2 flex-shrink-0">
          <Button size="sm" disabled={disabled} loading={pending} onClick={handleConfirm}>
            <Check className="h-4 w-4 mr-1" /> Confirm set
          </Button>
          <Button size="sm" variant="secondary" disabled={disabled} onClick={() => onReject(sl.id)}>
            <X className="h-4 w-4 mr-1" /> Reject
          </Button>
        </div>
      </div>

      {sets.length > 1 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {sets.map((_, i) => (
            <button key={i} onClick={() => setPickedIdx(i)}
              className={`text-xs px-2 py-1 rounded-md border ${i === pickedIdx ? 'bg-primary-600 text-white border-primary-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}>
              Set {i + 1}
            </button>
          ))}
          <span className="text-xs text-gray-500 self-center">Multiple exact-sum sets found — pick one to confirm.</span>
        </div>
      )}

      <div className="mt-2 space-y-1">
        {(g.kind === 'one_to_many' ? g.journalLines : []).map((m) => (
          <div key={m.journalLineId} className="flex flex-wrap items-center gap-2 rounded-md px-2 py-1.5 text-sm bg-gray-50">
            <span className="font-mono">{m.txnDate}</span>
            <span className="text-gray-500">{m.txnType}{m.txnNumber ? ` #${m.txnNumber}` : ''}{m.checkNumber != null ? ` · check ${m.checkNumber}` : ''}</span>
            <span className="text-gray-900 truncate max-w-[16rem]">{m.payee || m.description || '—'}</span>
            <span className="font-mono font-medium ml-auto">{fmtMoney(m.amount)}</span>
          </div>
        ))}
        {g.kind === 'many_to_one' && (
          <>
            {g.memberStatementLines.map((m) => (
              <div key={m.id} className="flex flex-wrap items-center gap-2 rounded-md px-2 py-1.5 text-sm bg-gray-50">
                <span className="font-mono">{m.lineDate}</span>
                <span className="text-gray-900 truncate max-w-[16rem]">{m.description || m.payee || '—'}</span>
                <span className="font-mono font-medium ml-auto">{fmtMoney(m.amount)}</span>
              </div>
            ))}
            <div className="flex flex-wrap items-center gap-2 rounded-md px-2 py-1.5 text-sm border border-primary-200 bg-primary-50">
              <span className="text-xs text-gray-500 uppercase">In your books</span>
              <span className="font-mono">{g.journalLines[0]!.txnDate}</span>
              <span className="text-gray-900 truncate max-w-[16rem]">{g.journalLines[0]!.payee || g.journalLines[0]!.description || '—'}</span>
              <span className="font-mono font-medium ml-auto">{fmtMoney(g.journalLines[0]!.amount)}</span>
            </div>
          </>
        )}
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-1">
        <span className="text-sm text-gray-600 mr-1">
          Set total <span className="font-mono font-medium">{fmtMoney(g.sum)}</span> = statement line
        </span>
        {groupEvidenceChips(g).map((chip) => (
          <span key={chip} className="text-xs px-1.5 py-0.5 rounded-full bg-green-100 text-green-700 whitespace-nowrap">{chip}</span>
        ))}
      </div>
    </div>
  );
}

function SuggestionCard({
  suggestion, disabled, onConfirm, onReject, pending,
}: {
  suggestion: StatementMatchSuggestion;
  disabled: boolean;
  onConfirm: (payload: ConfirmStatementLinePayload) => void;
  onReject: (lineId: string) => void;
  pending: boolean;
}) {
  const { statementLine: sl, candidates } = suggestion;
  const [pickedId, setPickedId] = useState(candidates[0]?.journalLineId ?? '');

  // Wave 2: group-only suggestions render the grouped card instead.
  if (candidates.length === 0 && (suggestion.groupCandidates?.length ?? 0) > 0) {
    return (
      <GroupSuggestionCard
        suggestion={suggestion}
        disabled={disabled}
        onConfirm={onConfirm}
        onReject={onReject}
        pending={pending}
      />
    );
  }

  const picked = candidates.find((c) => c.journalLineId === pickedId) ?? candidates[0];

  return (
    <div className="border rounded-lg p-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="text-sm min-w-0">
          <p className="text-xs text-gray-500 uppercase mb-0.5">On the statement</p>
          <p className="text-gray-900">
            <span className="font-mono">{sl.lineDate}</span>
            <span className="mx-2">·</span>{sl.description || sl.payee || '—'}
            <span className="mx-2">·</span><span className="font-mono font-medium">{fmtMoney(sl.amount)}</span>
          </p>
        </div>
        <div className="flex gap-2 flex-shrink-0">
          <Button size="sm" disabled={disabled || !picked} loading={pending}
            onClick={() => picked && onConfirm({ lineId: sl.id, journalLineId: picked.journalLineId })}>
            <Check className="h-4 w-4 mr-1" /> Confirm
          </Button>
          <Button size="sm" variant="secondary" disabled={disabled} onClick={() => onReject(sl.id)}>
            <X className="h-4 w-4 mr-1" /> Reject
          </Button>
        </div>
      </div>

      <div className="mt-2 space-y-1">
        {candidates.map((c) => (
          <label key={c.journalLineId}
            className={`flex flex-wrap items-center gap-2 rounded-md px-2 py-1.5 text-sm cursor-pointer ${
              c.journalLineId === picked?.journalLineId ? 'bg-primary-50 border border-primary-200' : 'border border-transparent hover:bg-gray-50'
            }`}>
            {candidates.length > 1 && (
              <input type="radio" className="rounded-full" checked={c.journalLineId === picked?.journalLineId}
                onChange={() => setPickedId(c.journalLineId)} />
            )}
            <span className="font-mono">{c.txnDate}</span>
            <span className="text-gray-500">{c.txnType}{c.txnNumber ? ` #${c.txnNumber}` : ''}{c.checkNumber != null ? ` · check ${c.checkNumber}` : ''}</span>
            <span className="text-gray-900 truncate max-w-[16rem]">{c.payee || c.description || '—'}</span>
            <span className="font-mono font-medium">{fmtMoney(c.amount)}</span>
            <span className="flex flex-wrap gap-1 ml-auto">
              {evidenceChips(c).map((chip) => (
                <span key={chip} className="text-xs px-1.5 py-0.5 rounded-full bg-gray-100 text-gray-600 whitespace-nowrap">{chip}</span>
              ))}
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}

// Wave 2 Feature B: "Add to books" — create a posted transaction from an
// unmatched statement line. Date and amount come from the line (read-only);
// the user picks the category account (and optionally a contact / memo).
function AddToBooksModal({
  line, onClose,
}: {
  line: StatementLineSummary;
  onClose: () => void;
}) {
  const [accountId, setAccountId] = useState('');
  const [contactId, setContactId] = useState('');
  const [memo, setMemo] = useState(line.description ?? '');
  const createFromLine = useCreateFromStatementLine();
  const toast = useToast();
  const isDeposit = parseFloat(line.amount) > 0;

  const handleCreate = () => {
    createFromLine.mutate({
      lineId: line.id,
      accountId,
      ...(contactId ? { contactId } : {}),
      ...(memo.trim() ? { memo: memo.trim() } : {}),
    }, {
      onSuccess: () => {
        toast.success('Transaction created and cleared on the worksheet.');
        onClose();
      },
      onError: (err) => toast.error(err instanceof Error ? err.message : 'Could not create the transaction.'),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-md p-6 space-y-4">
        <h3 className="text-lg font-semibold text-gray-900">Add to books</h3>
        <div className="text-sm text-gray-700 bg-gray-50 rounded-md p-3 space-y-1">
          <div className="flex justify-between"><span className="text-gray-500">Date</span><span className="font-mono">{line.lineDate}</span></div>
          <div className="flex justify-between"><span className="text-gray-500">Amount</span><span className="font-mono font-medium">{fmtMoney(line.amount)} ({isDeposit ? 'deposit' : 'money out'})</span></div>
          {(line.payee || line.description) && (
            <div className="flex justify-between gap-3"><span className="text-gray-500">Payee</span><span className="truncate">{line.payee || line.description}</span></div>
          )}
          {line.checkNumber && (
            <div className="flex justify-between"><span className="text-gray-500">Check #</span><span className="font-mono">{line.checkNumber}</span></div>
          )}
        </div>
        <AccountSelector
          label={isDeposit ? 'Income category' : 'Expense category'}
          value={accountId}
          onChange={setAccountId}
          required
        />
        <ContactSelector label="Contact (optional)" value={contactId} onChange={setContactId} />
        <Input label="Memo" value={memo} onChange={(e) => setMemo(e.target.value)} />
        {createFromLine.isError && (
          <p className="text-sm text-red-600">
            {createFromLine.error instanceof Error ? createFromLine.error.message : 'Could not create the transaction.'}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={createFromLine.isPending}>Cancel</Button>
          <Button onClick={handleCreate} disabled={!accountId} loading={createFromLine.isPending}>
            Create transaction
          </Button>
        </div>
      </div>
    </div>
  );
}

// Suggestions + unmatched statement lines + outstanding chip, driven by the
// persisted match state (survives reloads).
// The confirm payload a suggestion resolves to on its own — the top-ranked
// candidate for a single match, or the FIRST exact-sum set for a grouped one.
// Used by "Confirm all"; mirrors each card's own Confirm handler. Returns null
// when a suggestion has nothing to confirm.
function defaultConfirmPayload(s: StatementMatchSuggestion): ConfirmStatementLinePayload | null {
  const sl = s.statementLine;
  if (s.candidates.length > 0 && s.candidates[0]) {
    return { lineId: sl.id, journalLineId: s.candidates[0].journalLineId };
  }
  const g = s.groupCandidates?.[0];
  if (g && g.journalLines[0]) {
    if (g.kind === 'one_to_many') {
      return { lineId: sl.id, journalLineIds: g.journalLines.map((j) => j.journalLineId) };
    }
    return {
      lineId: sl.id,
      journalLineId: g.journalLines[0].journalLineId,
      memberStatementLineIds: g.memberStatementLines.filter((m) => m.id !== sl.id).map((m) => m.id),
    };
  }
  return null;
}

// STATEMENT_CHECK_PAYEE_V2 — report from POST /banking/check-payees/backfill.
interface CheckPayeeBackfillReport {
  scannedTransactions: number;
  payeesApplied: number;
  contactsLinked: number;
  memosFilled: number;
  fromStatementLines: number;
  fromPayrollRegister: number;
  rescan?: { statementsScanned: number; checksRead: number; payeesApplied: number };
}

function StatementMatchPanel({
  reconId, isComplete, onShowUncleared,
}: {
  reconId: string;
  isComplete: boolean;
  onShowUncleared: () => void;
}) {
  const { data, isLoading, isError, refetch } = useStatementMatches(reconId, true);
  const confirmLine = useConfirmStatementLine();
  const rejectLine = useRejectStatementLine();
  const excludeLine = useExcludeStatementLine();
  const toast = useToast();
  const qc = useQueryClient();
  // Wave 2 Feature B: the statement line the "Add to books" modal is open for.
  const [addToBooksLine, setAddToBooksLine] = useState<StatementLineSummary | null>(null);
  const [showExcluded, setShowExcluded] = useState(false);
  // STATEMENT_CHECK_PAYEE_V2 — inline "Set payee" editor for check lines with
  // no payee, plus the "Backfill check payees" tool + its confirm dialog.
  const [payeeEditLineId, setPayeeEditLineId] = useState<string | null>(null);
  const [payeeDraft, setPayeeDraft] = useState('');
  const [showBackfillConfirm, setShowBackfillConfirm] = useState(false);
  const [backfillRescan, setBackfillRescan] = useState(false);
  const setPayee = useMutation({
    mutationFn: ({ lineId, payee }: { lineId: string; payee: string }) =>
      apiClient<{ line: StatementLineSummary; transactionUpdated: boolean }>(
        `/banking/statement-lines/${lineId}/payee`,
        { method: 'PATCH', body: JSON.stringify({ payee }) },
      ),
  });
  // Misread amount on an unmatched line: correct it in place (signed — money
  // in positive, money out negative). Server clears any pending suggestion so
  // the next match run re-scores the line.
  const [amountEditLineId, setAmountEditLineId] = useState<string | null>(null);
  const [amountDraft, setAmountDraft] = useState('');
  const setAmount = useMutation({
    mutationFn: ({ lineId, amount }: { lineId: string; amount: string }) =>
      apiClient<{ line: StatementLineSummary }>(
        `/banking/statement-lines/${lineId}/amount`,
        { method: 'PATCH', body: JSON.stringify({ amount }) },
      ),
  });
  const backfill = useMutation({
    mutationFn: (rescan: boolean) =>
      apiClient<CheckPayeeBackfillReport>('/banking/check-payees/backfill', {
        method: 'POST', body: JSON.stringify({ rescan }),
      }),
  });

  if (isLoading) return <LoadingSpinner className="py-6" />;
  if (isError) return <ErrorMessage message="Couldn't load statement match results." onRetry={() => refetch()} />;
  if (!data) return null;

  const handleSavePayee = (lineId: string) => {
    const payee = payeeDraft.trim();
    if (!payee) return;
    setPayee.mutate({ lineId, payee }, {
      onSuccess: ({ line, transactionUpdated }) => {
        // Patch the returned line into the cached match view in place — no
        // refetch needed, the payee is the only thing that changed.
        qc.setQueryData<StatementMatchesView>(['statement-matches', reconId], (prev) => prev && ({
          ...prev,
          suggestions: prev.suggestions.map((s) => (s.statementLine.id === line.id ? { ...s, statementLine: line } : s)),
          unmatchedLines: prev.unmatchedLines.map((l) => (l.id === line.id ? line : l)),
          excludedLines: prev.excludedLines.map((l) => (l.id === line.id ? line : l)),
        }));
        setPayeeEditLineId(null);
        setPayeeDraft('');
        toast.success(transactionUpdated
          ? 'Payee saved — also stamped onto the matched transaction.'
          : 'Payee saved.');
      },
      onError: (err) => toast.error(err instanceof Error ? err.message : 'Could not set the payee.'),
    });
  };

  const handleSaveAmount = (lineId: string) => {
    const raw = amountDraft.replace(/[$,\s]/g, '');
    if (!/^-?\d{1,13}(\.\d{1,2})?$/.test(raw) || parseFloat(raw) === 0) {
      toast.error('Enter a non-zero amount like -123.45 (negative = money out).');
      return;
    }
    setAmount.mutate({ lineId, amount: raw }, {
      onSuccess: ({ line }) => {
        qc.setQueryData<StatementMatchesView>(['statement-matches', reconId], (prev) => prev && ({
          ...prev,
          suggestions: prev.suggestions.filter((s) => s.statementLine.id !== line.id),
          unmatchedLines: prev.unmatchedLines.some((l) => l.id === line.id)
            ? prev.unmatchedLines.map((l) => (l.id === line.id ? line : l))
            : [...prev.unmatchedLines, line],
          excludedLines: prev.excludedLines.map((l) => (l.id === line.id ? line : l)),
        }));
        setAmountEditLineId(null);
        setAmountDraft('');
        toast.success('Amount corrected. Run the match again to re-score this line.');
      },
      onError: (err) => toast.error(err instanceof Error ? err.message : 'Could not correct the amount.'),
    });
  };

  const handleBackfill = () => {
    setShowBackfillConfirm(false);
    backfill.mutate(backfillRescan, {
      onSuccess: (r) => {
        // Payees may have landed on statement lines / transactions shown here.
        qc.invalidateQueries({ queryKey: ['statement-matches'] });
        qc.invalidateQueries({ queryKey: ['reconciliation'] });
        const parts = [
          `${r.scannedTransactions} check transaction${r.scannedTransactions === 1 ? '' : 's'} scanned`,
          `${r.payeesApplied} payee${r.payeesApplied === 1 ? '' : 's'} applied`,
          `${r.contactsLinked} contact${r.contactsLinked === 1 ? '' : 's'} linked`,
          `${r.memosFilled} memo${r.memosFilled === 1 ? '' : 's'} filled`,
          `${r.fromStatementLines} from statement lines`,
          `${r.fromPayrollRegister} from payroll register`,
        ];
        if (r.rescan) {
          parts.push(`re-scan: ${r.rescan.statementsScanned} statements, ${r.rescan.checksRead} checks read, ${r.rescan.payeesApplied} payees applied`);
        }
        toast.success(`Backfill complete — ${parts.join(' · ')}.`);
      },
      onError: (err) => toast.error(err instanceof Error ? err.message : 'Check-payee backfill failed.'),
    });
  };

  const handleConfirm = (payload: ConfirmStatementLinePayload) => {
    confirmLine.mutate(payload, {
      onSuccess: () => toast.success('Match confirmed — transaction cleared.'),
      onError: (err) => toast.error(err instanceof Error ? err.message : 'Could not confirm the match.'),
    });
  };
  const handleReject = (lineId: string) => {
    rejectLine.mutate(lineId, {
      onError: (err) => toast.error(err instanceof Error ? err.message : 'Could not reject the suggestion.'),
    });
  };

  // Bulk actions. Payloads are captured up front so the per-confirm refetches
  // don't shift the list mid-loop. Confirm posts each match (clears the txn);
  // reject just dismisses the suggestion (recoverable).
  const handleConfirmAll = () => {
    const payloads = data.suggestions
      .map(defaultConfirmPayload)
      .filter((p): p is ConfirmStatementLinePayload => p !== null);
    if (payloads.length === 0) return;
    let failed = 0;
    let settled = 0;
    payloads.forEach((p) =>
      confirmLine.mutate(p, {
        onError: () => { failed++; },
        onSettled: () => {
          settled++;
          if (settled === payloads.length) {
            const ok = payloads.length - failed;
            if (ok > 0) toast.success(`Confirmed ${ok} match${ok === 1 ? '' : 'es'}${failed ? `; ${failed} failed` : ''}.`);
            else toast.error('Could not confirm the matches.');
          }
        },
      }),
    );
  };
  const handleRejectAll = () => {
    const ids = data.suggestions.map((s) => s.statementLine.id);
    if (ids.length === 0) return;
    // Count what the server refused, as Confirm all does.
    let failed = 0;
    let settled = 0;
    ids.forEach((id) =>
      rejectLine.mutate(id, {
        onError: () => { failed++; },
        onSettled: () => {
          settled++;
          if (settled === ids.length) {
            const ok = ids.length - failed;
            if (ok > 0 && failed === 0) toast.info(`Rejected ${ok} suggestion${ok === 1 ? '' : 's'}.`);
            else if (ok > 0) toast.error(`Rejected ${ok} suggestion${ok === 1 ? '' : 's'}; ${failed} could not be rejected.`);
            else toast.error('Could not reject the suggestions.');
          }
        },
      }),
    );
  };
  const bulkPending = confirmLine.isPending || rejectLine.isPending;

  const rejected = data.unmatchedLines.filter((l) => l.matchStatus === 'rejected');
  const unmatched = data.unmatchedLines.filter((l) => l.matchStatus !== 'rejected');

  return (
    <div className="space-y-4 mb-4">
      {/* Panel header: outstanding chip + check-payee backfill tool. */}
      <div className="flex items-center gap-2 flex-wrap">
        {/* Outstanding items — in the books, not on the statement. */}
        {data.outstandingCount > 0 && (
          <button
            onClick={onShowUncleared}
            className="text-xs px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100"
            title="In your books, not on the statement — outstanding checks / deposits in transit. Click to filter the worksheet to uncleared rows."
          >
            {data.outstandingCount} outstanding item{data.outstandingCount === 1 ? '' : 's'} — in your books, not on the statement
          </button>
        )}
        <Button
          size="sm" variant="secondary" className="ml-auto"
          onClick={() => setShowBackfillConfirm(true)}
          loading={backfill.isPending}
          disabled={backfill.isPending}
          title="Fill payees onto posted check transactions that have a check number but no payee — from statement lines and the payroll check register"
        >
          <Wand2 className="h-4 w-4 mr-1" /> Backfill check payees
        </Button>
      </div>

      {data.suggestions.length > 0 && (
        <div className="bg-white rounded-lg border shadow-sm p-4">
          <div className="flex items-center justify-between gap-2 flex-wrap mb-3">
            <h3 className="text-sm font-semibold text-gray-900">
              Suggested matches ({data.suggestions.length}) — review and confirm
            </h3>
            {/* Bulk actions — act on every suggestion at once (each uses its
                top candidate / first exact-sum set). Per-row buttons remain. */}
            {!isComplete && data.suggestions.length >= 2 && (
              <div className="flex gap-2 flex-shrink-0">
                <Button size="sm" onClick={handleConfirmAll} loading={confirmLine.isPending} disabled={bulkPending}>
                  <Check className="h-4 w-4 mr-1" /> Confirm all ({data.suggestions.length})
                </Button>
                <Button size="sm" variant="secondary" onClick={handleRejectAll} disabled={bulkPending}>
                  <X className="h-4 w-4 mr-1" /> Reject all
                </Button>
              </div>
            )}
          </div>
          <div className="space-y-3">
            {data.suggestions.map((s) => (
              <SuggestionCard
                key={s.statementLine.id}
                suggestion={s}
                disabled={isComplete}
                onConfirm={handleConfirm}
                onReject={handleReject}
                pending={confirmLine.isPending}
              />
            ))}
          </div>
        </div>
      )}

      {(unmatched.length > 0 || rejected.length > 0) && (
        <div className="bg-white rounded-lg border shadow-sm p-4">
          <h3 className="text-sm font-semibold text-gray-900 mb-1">
            On the statement, not in your books ({unmatched.length + rejected.length})
          </h3>
          <p className="text-xs text-gray-500 mb-3">
            These statement lines have no matching transaction. Add them to your books directly,
            import them through the bank feed, then run the match again.
          </p>
          <ul className="divide-y divide-gray-100 text-sm">
            {[...unmatched, ...rejected].map((l: StatementLineSummary) => (
              <li key={l.id} className="py-1.5 flex flex-wrap items-center gap-2">
                <span className="font-mono">{l.lineDate}</span>
                <span className="text-gray-700 truncate max-w-[24rem]">{l.description || l.payee || '—'}</span>
                {l.checkNumber && <span className="text-xs text-gray-500">check {l.checkNumber}</span>}
                <span className="font-mono font-medium ml-auto">{fmtMoney(l.amount)}</span>
                {l.matchStatus === 'rejected' && (
                  <span className="text-xs px-1.5 py-0.5 rounded-full bg-gray-100 text-gray-500">suggestion rejected</span>
                )}
                {!isComplete && (
                  <>
                    {/* STATEMENT_CHECK_PAYEE_V2 — a check line with no payee:
                        let the operator type the name off the check image. */}
                    {l.checkNumber && !l.payee && (
                      payeeEditLineId === l.id ? (
                        <span className="flex items-center gap-1">
                          <input
                            autoFocus
                            value={payeeDraft}
                            onChange={(e) => setPayeeDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSavePayee(l.id);
                              if (e.key === 'Escape') { setPayeeEditLineId(null); setPayeeDraft(''); }
                            }}
                            placeholder="Payee name"
                            aria-label={`Payee for check ${l.checkNumber}`}
                            className="rounded-md border-gray-300 text-sm px-2 py-1 w-40"
                          />
                          <Button size="sm" onClick={() => handleSavePayee(l.id)}
                            disabled={!payeeDraft.trim()} loading={setPayee.isPending}
                            title="Save payee">
                            <Check className="h-4 w-4" />
                          </Button>
                          <Button size="sm" variant="ghost"
                            onClick={() => { setPayeeEditLineId(null); setPayeeDraft(''); }}
                            title="Cancel">
                            <X className="h-4 w-4" />
                          </Button>
                        </span>
                      ) : (
                        <Button size="sm" variant="ghost"
                          onClick={() => { setPayeeEditLineId(l.id); setPayeeDraft(''); }}
                          title="This check has no payee — set who it was written to">
                          <Pencil className="h-4 w-4 mr-1" /> Set payee
                        </Button>
                      )
                    )}
                    {/* Misread amount: fix it here (unmatched lines only). */}
                    {amountEditLineId === l.id ? (
                      <span className="flex items-center gap-1">
                        <NumericInput
                          autoFocus
                          value={amountDraft}
                          decimals={2}
                          allowNegative
                          onChange={setAmountDraft}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSaveAmount(l.id);
                            if (e.key === 'Escape') { setAmountEditLineId(null); setAmountDraft(''); }
                          }}
                          placeholder="-123.45"
                          aria-label={`Amount for statement line ${l.lineDate}`}
                          title="Negative = money out, positive = money in"
                          className="rounded-md border-gray-300 text-sm px-2 py-1 w-28 font-mono text-right"
                        />
                        <Button size="sm" onClick={() => handleSaveAmount(l.id)}
                          disabled={!amountDraft.trim()} loading={setAmount.isPending}
                          title="Save amount">
                          <Check className="h-4 w-4" />
                        </Button>
                        <Button size="sm" variant="ghost"
                          onClick={() => { setAmountEditLineId(null); setAmountDraft(''); }}
                          title="Cancel">
                          <X className="h-4 w-4" />
                        </Button>
                      </span>
                    ) : (
                      <Button size="sm" variant="ghost"
                        onClick={() => { setAmountEditLineId(l.id); setAmountDraft(parseFloat(l.amount).toFixed(2)); }}
                        title="The statement was misread — correct this line's amount">
                        <Pencil className="h-4 w-4 mr-1" /> Fix amount
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => setAddToBooksLine(l)}>
                      <Plus className="h-4 w-4 mr-1" /> Add to books
                    </Button>
                    {/* Hide an OCR error / non-transaction line (e.g. a $0.00
                        "Balance Summary" row) so it stops distorting the rec. */}
                    <Button size="sm" variant="ghost"
                      onClick={() => excludeLine.mutate({ lineId: l.id, exclude: true }, {
                        onSuccess: () => toast.success('Line excluded — hidden from this reconciliation.'),
                        onError: (err) => toast.error(err instanceof Error ? err.message : 'Could not exclude the line.'),
                      })}
                      title="Exclude — this line is an OCR error / not a real transaction">
                      <X className="h-4 w-4 mr-1" /> Exclude
                    </Button>
                  </>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Excluded OCR-error lines — hidden from the main list but restorable. */}
      {data.excludedLines.length > 0 && (
        <div className="bg-white rounded-lg border shadow-sm p-4">
          <button
            onClick={() => setShowExcluded((v) => !v)}
            className="text-sm font-medium text-gray-600 hover:text-gray-800 flex items-center gap-1"
          >
            {showExcluded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            Excluded lines ({data.excludedLines.length}) — hidden OCR errors / non-transactions
          </button>
          {showExcluded && (
            <ul className="divide-y divide-gray-100 text-sm mt-2">
              {data.excludedLines.map((l: StatementLineSummary) => (
                <li key={l.id} className="py-1.5 flex flex-wrap items-center gap-2 text-gray-500">
                  <span className="font-mono">{l.lineDate}</span>
                  <span className="truncate max-w-[24rem]">{l.description || l.payee || '—'}</span>
                  <span className="font-mono font-medium ml-auto">{fmtMoney(l.amount)}</span>
                  {!isComplete && (
                    <Button size="sm" variant="ghost"
                      onClick={() => excludeLine.mutate({ lineId: l.id, exclude: false }, {
                        onSuccess: () => toast.success('Line restored.'),
                        onError: (err) => toast.error(err instanceof Error ? err.message : 'Could not restore the line.'),
                      })}>
                      <RefreshCw className="h-4 w-4 mr-1" /> Restore
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {addToBooksLine && (
        <AddToBooksModal line={addToBooksLine} onClose={() => setAddToBooksLine(null)} />
      )}

      {/* Confirm the check-payee backfill (with the optional slow re-scan). */}
      {showBackfillConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md p-6 space-y-4">
            <h3 className="text-lg font-semibold text-gray-900">Backfill check payees?</h3>
            <p className="text-sm text-gray-600">
              Fills payees onto posted check transactions that have a check number but no payee or contact,
              using payees already read from statement lines and the payroll check register.
            </p>
            <label className="flex items-start gap-2 cursor-pointer text-sm text-gray-700">
              <input
                type="checkbox"
                className="mt-0.5 rounded"
                checked={backfillRescan}
                onChange={(e) => setBackfillRescan(e.target.checked)}
              />
              <span>
                Also re-scan stored statements (slower)
                <span className="block text-xs text-gray-500">
                  Re-reads check images from statement PDFs already on file to harvest payees older imports never read.
                </span>
              </span>
            </label>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setShowBackfillConfirm(false)}>Cancel</Button>
              <Button onClick={handleBackfill}>Run backfill</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function ReconciliationPage() {
  const [reconId, setReconId] = useState('');
  const [accountId, setAccountId] = useState('');
  const [statementDate, setStatementDate] = useState(todayLocalISO());
  const [endingBalance, setEndingBalance] = useState('');
  // Row controls (hooks must be unconditional — declared before early returns).
  const [typeFilter, setTypeFilter] = useState<'all' | 'deposits' | 'payments'>('all');
  const [search, setSearch] = useState('');
  // Column sort on the worksheet (loaded whole, so sorted client-side);
  // persisted with the page's other criteria.
  const lineView = useColumnView<'date' | 'type' | 'description' | 'amount'>('vibe:reconcile:lines:view', {
    sortKeys: ['date', 'type', 'description', 'amount'], defaultSort: { col: 'date', dir: 'asc' },
  });
  const [autoClearResult, setAutoClearResult] = useState<{ cleared: number; alreadyCleared: number; unmatched: number } | null>(null);
  // Statement Match Engine (wave 1): last run's banner + the uncleared-only
  // worksheet filter driven by the outstanding-items chip.
  const [matchResult, setMatchResult] = useState<StatementMatchResult | null>(null);
  const [unclearedOnly, setUnclearedOnly] = useState(false);
  // Inline edit of the statement ending balance (in-progress recs only).
  const [editingBalance, setEditingBalance] = useState(false);
  const [balanceDraft, setBalanceDraft] = useState('');
  // Confirm before discarding an in-progress reconciliation.
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  // "Cancel it" on the start screen asks first, like the worksheet's button.
  const [cancelStartId, setCancelStartId] = useState<string | null>(null);

  const startRecon = useStartReconciliation();
  const { data: reconData, isLoading, isError, refetch } = useReconciliation(reconId);
  // Bank-to-books proof (Section A + aged-item flags + book-side check),
  // refreshed with the worksheet on every clear/un-clear.
  const { data: proofData } = useReconciliationProof(reconId);
  const proof = proofData?.proof;
  const flagByLine = useMemo(() => {
    const m = new Map<string, { flag: ReconItemFlag; flagLabel: string | null }>();
    if (proof) {
      for (const i of [...proof.schedules.increases.items, ...proof.schedules.decreases.items]) {
        if (i.flag) m.set(i.journalLineId, { flag: i.flag, flagLabel: i.flagLabel });
      }
    }
    return m;
  }, [proof]);
  const updateLines = useUpdateReconciliationLines();
  const completeRecon = useCompleteReconciliation();
  const updateRecon = useUpdateReconciliation();
  const cancelRecon = useCancelReconciliation();
  const refreshRecon = useRefreshReconciliation();
  const autoClear = useAutoClearStatement();
  const matchStatement = useMatchStatement();
  const toast = useToast();
  // On the start screen, surface any in-progress reconciliation for the
  // chosen account so it can be resumed or discarded — otherwise the start
  // guard ("already in progress") is a dead end with no way back in.
  const { data: historyData } = useReconciliations(accountId);
  const inProgressRecon = historyData?.reconciliations.find((r) => r.status === 'in_progress');

  const handleStart = () => {
    startRecon.mutate({
      accountId,
      statementDate,
      statementEndingBalance: endingBalance,
    }, { onSuccess: (data) => setReconId(data.reconciliation.id) });
  };

  // A refused tick (the reconciliation was finished or cancelled elsewhere,
  // the line was voided) is said out loud; the box used to snap back silently.
  const onTickError = (err: unknown) => toast.error(reconcileErrorMessage(err, 'Could not save the tick. Refresh the worksheet and try again.'));
  const handleToggleLine = (journalLineId: string, isCleared: boolean) => {
    updateLines.mutate({ id: reconId, lines: [{ journalLineId, isCleared }] }, { onError: onTickError });
  };

  const handleSaveBalance = () => {
    updateRecon.mutate(
      { id: reconId, statementEndingBalance: balanceDraft },
      {
        onSuccess: () => {
          setEditingBalance(false);
          toast.success('Ending balance updated.');
        },
        onError: (err) => toast.error(reconcileErrorMessage(err, 'Could not update balance.')),
      },
    );
  };

  const handleRefresh = () => {
    refreshRecon.mutate(reconId, {
      onSuccess: (res) => {
        const removed = res.removed ?? 0;
        const parts = [];
        if (res.added > 0) parts.push(`added ${res.added} new transaction${res.added === 1 ? '' : 's'}`);
        if (removed > 0) parts.push(`removed ${removed} voided transaction${removed === 1 ? '' : 's'}`);
        if (parts.length > 0) {
          toast.success(`Worksheet refreshed — ${parts.join(' and ')}.`);
        } else {
          toast.info('Worksheet is up to date. (Anything dated after the statement date won’t appear here.)');
        }
      },
      onError: (err) => toast.error(reconcileErrorMessage(err, 'Could not refresh transactions.')),
    });
  };

  // A charge or interest dated in the closed period asks for the closing
  // date password (or a staff confirmation); the finish is sent again with it.
  const closedPeriod = useClosedPeriodPrompt('Complete reconciliation');
  const handleComplete = (answer: ClosedPeriodAnswer = {}) => {
    completeRecon.mutate(Object.keys(answer).length > 0 ? { id: reconId, ...answer } : reconId, {
      onSuccess: () => toast.success('Reconciliation complete.'),
      onError: (err) => {
        if (closedPeriod.handle(err, handleComplete)) return;
        toast.error(reconcileErrorMessage(err, 'Could not finish the reconciliation.'));
      },
    });
  };

  const handleCancelRecon = (id: string, { resetView }: { resetView: boolean }) => {
    cancelRecon.mutate(id, {
      onSuccess: () => {
        if (resetView) setReconId('');
        setShowCancelConfirm(false);
        toast.success('Reconciliation canceled.');
      },
      onError: (err) => toast.error(reconcileErrorMessage(err, 'Could not cancel reconciliation.')),
    });
  };

  const handleAutoClear = () => {
    autoClear.mutate(reconId, {
      onSuccess: (res) => {
        setAutoClearResult(res);
        toast.success(`Auto-clear: ${res.cleared} cleared, ${res.alreadyCleared} already cleared, ${res.unmatched} unmatched.`);
      },
      onError: (err) => toast.error(err instanceof Error ? err.message : 'Auto-clear failed.'),
    });
  };

  const handleMatchStatement = () => {
    matchStatement.mutate(reconId, {
      onSuccess: (res) => {
        setMatchResult(res);
        toast.success(`Statement match: ${res.autoCleared} auto-cleared, ${res.suggestions.length} suggestions.`);
      },
      onError: (err) => toast.error(err instanceof Error ? err.message : 'Statement match failed.'),
    });
  };

  const recon = reconData?.reconciliation;
  // The statement balance is shown and edited as printed (statementSign.ts),
  // and so are the Beginning and Cleared figures beside it (owner 2026-12-05:
  // a card's balances as printed everywhere; the engine sends them in books sign):
  // the account type says whether the stored figure is flipped. The editor
  // stays closed until the type is known.
  const { data: reconAccount } = useAccount(recon?.accountId ?? '');
  const accountType = reconAccount?.account?.accountType;
  const isLiability = accountType === 'liability';
  const printedBalance = printedStatementBalance(recon?.statementEndingBalance ?? '0', accountType);
  const lines = recon?.lines || [];

  // Void-duplicates-during-reconciliation: void an uncleared worksheet row
  // (typically a double entry the statement will never match) without
  // leaving the screen. Void posts reversing entries — never deletes — and
  // the worksheet refresh drops the row + recomputes totals. Transactions
  // cleared in a COMPLETED reconciliation are refused server-side.
  const voidTxn = useVoidTransaction();
  const [voidTarget, setVoidTarget] = useState<{ transactionId: string; label: string } | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const openVoidDialog = (line: (typeof lines)[number]) => {
    const amt = parseFloat(line.debit) > 0 ? line.debit : line.credit;
    setVoidTarget({
      transactionId: line.transaction_id,
      label: `${line.txn_date} · ${line.txn_type} · ${formatMoney(parseFloat(amt))} — ${line.description || line.memo || 'no description'}`,
    });
    setVoidReason(`Duplicate entry — voided during reconciliation of ${recon?.statementDate ?? ''}`.trim());
  };
  const handleVoidConfirm = () => {
    if (!voidTarget || !voidReason.trim()) return;
    voidTxn.mutate({ id: voidTarget.transactionId, reason: voidReason.trim() }, {
      onSuccess: () => {
        setVoidTarget(null);
        refreshRecon.mutate(reconId, {
          onSuccess: () => toast.success('Transaction voided and removed from the worksheet.'),
          // The void itself succeeded — never report it as a failure.
          onError: () => toast.success('Transaction voided — click Refresh transactions to update the worksheet.'),
        });
      },
      onError: (err) => toast.error(reconcileErrorMessage(err, 'Could not void the transaction.')),
    });
  };

  // Bank account (asset): deposit = debit > 0 (money in); payment = credit > 0.
  const isDeposit = (l: (typeof lines)[number]) => parseFloat(l.debit) > 0;
  const amountOf = (l: (typeof lines)[number]) => (isDeposit(l) ? parseFloat(l.debit) : parseFloat(l.credit));

  const view = useMemo(() => {
    let rows = lines;
    if (typeFilter === 'deposits') rows = rows.filter(isDeposit);
    else if (typeFilter === 'payments') rows = rows.filter((l) => !isDeposit(l));
    if (unclearedOnly) rows = rows.filter((l) => !l.is_cleared);
    if (search.trim()) {
      const q = search.toLowerCase();
      rows = rows.filter((l) => {
        // Search text fields AND the amount — both the plain "1500.00" and the
        // grouped "1,500.00" forms, so a query of 1500, 1500.00 or 1,500 hits.
        const amt = amountOf(l);
        const haystack = `${l.description ?? ''} ${l.memo ?? ''} ${l.txn_type ?? ''} ${amt.toFixed(2)} ${amt.toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
        return haystack.toLowerCase().includes(q);
      });
    }
    return selectRows(rows, lineView, {
      sortValue: {
        date: (l) => String(l.txn_date),
        type: (l) => String(l.txn_type ?? ''),
        description: (l) => String(l.description || l.memo || ''),
        amount: (l) => amountOf(l),
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines, typeFilter, search, lineView.signature, unclearedOnly]);

  if (!reconId) {
    return (
      <div>
        <h1 className="text-2xl font-bold text-gray-900 mb-6">Bank Reconciliation</h1>

        {/* Statements table — one-click reconcile from imported statements. */}
        <StatementsTable onStarted={setReconId} />

        <h2 className="text-lg font-semibold text-gray-900 mb-1">Start Manually</h2>
        <p className="text-sm text-gray-500 mb-3">
          No statement on file? Pick the account here and enter the statement details yourself.
        </p>
        <div className="max-w-md bg-white rounded-lg border border-gray-200 shadow-sm p-6 space-y-4">
          <AccountSelector label="Bank / Credit Card Account" value={accountId} onChange={setAccountId} accountTypeFilter={['asset', 'liability']} required />

          {/* An in-progress reconciliation blocks starting a new one — offer a
              way back in (resume) or out (cancel) instead of a dead-end error. */}
          {inProgressRecon && (
            <div className="bg-amber-50 border border-amber-300 rounded-lg p-3 space-y-2">
              <p className="text-sm text-amber-800">
                A reconciliation is already in progress for this account
                {inProgressRecon.createdAt ? ` (started ${new Date(inProgressRecon.createdAt).toLocaleDateString()})` : ''}.
              </p>
              <div className="flex items-center gap-2">
                <Button size="sm" onClick={() => setReconId(inProgressRecon.id)}>
                  Resume
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setCancelStartId(inProgressRecon.id)}
                  loading={cancelRecon.isPending}
                >
                  <X className="h-4 w-4 mr-1" /> Cancel it
                </Button>
              </div>
            </div>
          )}

          <DatePicker label="Statement Date" value={statementDate} onChange={(e) => setStatementDate(e.target.value)} required />
          <MoneyInput label="Statement Ending Balance" value={endingBalance} onChange={setEndingBalance} allowNegative required />
          <Button onClick={handleStart} loading={startRecon.isPending} disabled={!accountId || !endingBalance || !!inProgressRecon}>
            Start Reconciliation
          </Button>
          {startRecon.isError && (
            <p className="text-sm text-red-600">
              {reconcileErrorMessage(startRecon.error, 'Could not start reconciliation.')}
            </p>
          )}
        </div>
        <ConfirmDialog
          open={cancelStartId !== null}
          title="Cancel this reconciliation?"
          message="This discards the in-progress reconciliation and un-clears every line. Nothing is posted to the ledger, and you can start a new reconciliation afterward. This cannot be undone."
          confirmLabel="Cancel reconciliation"
          cancelLabel="Keep it"
          variant="danger"
          onConfirm={() => {
            const id = cancelStartId;
            setCancelStartId(null);
            if (id) handleCancelRecon(id, { resetView: false });
          }}
          onCancel={() => setCancelStartId(null)}
        />
      </div>
    );
  }

  if (isLoading) return <LoadingSpinner className="py-12" />;
  // Without an explicit error path, a fetch failure produced a blank
  // page (`if (!recon) return null`) — operators saw nothing happen
  // after clicking Start Reconciliation. Surface the failure with a
  // retry button so a transient network blip is recoverable without
  // re-entering the statement balance.
  if (isError) return <ErrorMessage message="Couldn't load this reconciliation." onRetry={() => refetch()} />;
  if (!recon) return <ErrorMessage message="Reconciliation not found." onRetry={() => refetch()} />;

  // Finish only at exactly zero (kisaes-gl-engine reconcile-exact-v1): the
  // exact string decides, never the rounded legacy number ("0.0040" is not
  // zero although it shows as $0.00).
  const isBalanced = isExactZero(recon.differenceExact);
  const m = (n: number) => formatMoney(n);
  const isComplete = recon.status === 'complete';
  // Select-all state is derived from the currently-visible (filtered) rows.
  const allVisibleCleared = view.length > 0 && view.every((l) => l.is_cleared);
  const someVisibleCleared = view.some((l) => l.is_cleared);

  // Cleared vs uncleared totals split by deposits vs payments (+ counts).
  const t = lines.reduce((acc, l) => {
    const key = `${isDeposit(l) ? 'dep' : 'pay'}${l.is_cleared ? 'Cleared' : 'Uncleared'}` as keyof typeof acc;
    acc[key] = { sum: acc[key].sum + amountOf(l), count: acc[key].count + 1 };
    return acc;
  }, { depCleared: { sum: 0, count: 0 }, depUncleared: { sum: 0, count: 0 }, payCleared: { sum: 0, count: 0 }, payUncleared: { sum: 0, count: 0 } });
  const depCount = t.depCleared.count + t.depUncleared.count;
  const payCount = t.payCleared.count + t.payUncleared.count;


  const TotalCard = ({ label, cleared, uncleared }: { label: string; cleared: { sum: number; count: number }; uncleared: { sum: number; count: number } }) => (
    <div className="bg-white rounded-lg border p-3">
      <p className="text-xs text-gray-500 uppercase mb-1">{label}</p>
      <div className="flex justify-between text-sm"><span className="text-green-700">Cleared</span><span className="font-mono">{m(cleared.sum)} <span className="text-gray-400">({cleared.count})</span></span></div>
      <div className="flex justify-between text-sm"><span className="text-amber-700">Uncleared</span><span className="font-mono">{m(uncleared.sum)} <span className="text-gray-400">({uncleared.count})</span></span></div>
    </div>
  );

  return (
    <div>
      <div className="flex items-center gap-3 mb-4 flex-wrap">
        <h1 className="text-2xl font-bold text-gray-900">Reconcile</h1>
        {recon.statement?.attachmentId && (
          <Button variant="ghost" size="sm" onClick={() => { void openAttachmentInTab(recon.statement!.attachmentId!); }}>
            <FileText className="h-4 w-4 mr-1" /> View statement
          </Button>
        )}
        {isComplete && (
          <Link to={`/reports/reconciliation-detail?reconciliation_id=${reconId}`} className="text-sm text-primary-600 hover:underline">
            View report
          </Link>
        )}
      </div>

      {/* Opening-balance continuity warning (statement-driven recs). */}
      {recon.continuityWarning && (
        <div className="bg-amber-50 border border-amber-300 rounded-lg p-4 mb-4 flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <p className="text-sm text-amber-800">
            Statement opening balance ({m(recon.continuityWarning.actual)}) doesn't match the last reconciled
            ending balance ({m(recon.continuityWarning.expected)}) — cleared transactions may have been changed
            or deleted since the last reconciliation.
          </p>
        </div>
      )}

      {/* Bank-to-books summary (professional reconciliation, Section A). */}
      {proof && <ReconProofPanel proof={proof} reconId={reconId} />}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
        <div className="bg-white rounded-lg border p-4 text-center">
          <p className="text-xs text-gray-500 uppercase">Statement Balance</p>
          {editingBalance && !isComplete ? (
            <div className="mt-1 space-y-1">
              <MoneyInput value={balanceDraft} onChange={setBalanceDraft} allowNegative />
              <div className="flex items-center justify-center gap-1">
                <Button size="sm" onClick={handleSaveBalance} loading={updateRecon.isPending}>
                  <Check className="h-4 w-4" />
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setEditingBalance(false)}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-center gap-1.5">
              <p className="text-lg font-mono font-bold" title={isLiability ? 'As printed on the statement (amount owed)' : undefined}>{formatMoney(parseFloat(printedBalance))}</p>
              {!isComplete && accountType && (
                <button
                  type="button"
                  onClick={() => { setBalanceDraft(printedBalance); setEditingBalance(true); }}
                  className="text-gray-400 hover:text-gray-700"
                  aria-label="Edit statement ending balance"
                  title="Edit ending balance"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}
        </div>
        <div className="bg-white rounded-lg border p-4 text-center">
          <p className="text-xs text-gray-500 uppercase">Beginning</p>
          <p className="text-lg font-mono" title={isLiability ? 'As printed on the statement (amount owed)' : undefined}>{formatMoney(parseFloat(printedStatementBalance(recon.beginningBalance, accountType)))}</p>
        </div>
        <div className="bg-white rounded-lg border p-4 text-center">
          <p className="text-xs text-gray-500 uppercase">Cleared</p>
          <p className="text-lg font-mono" title={isLiability ? 'As printed on the statement (amount owed)' : undefined}>{formatExactMoney(printedStatementBalance(recon.clearedBalanceExact, accountType))}</p>
        </div>
        <div className={`rounded-lg border p-4 text-center ${isBalanced ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'}`}>
          <p className="text-xs text-gray-500 uppercase">Difference</p>
          <p className={`text-lg font-mono font-bold ${isBalanced ? 'text-green-600' : 'text-red-600'}`}>{formatExactMoney(exactAbs(recon.differenceExact))}</p>
        </div>
      </div>

      {/* Cleared / uncleared totals split by deposits vs payments */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
        <TotalCard label="Deposits (money in)" cleared={t.depCleared} uncleared={t.depUncleared} />
        <TotalCard label="Payments (money out)" cleared={t.payCleared} uncleared={t.payUncleared} />
      </div>

      {/* Auto-clear the linked statement's transactions */}
      {recon.statement && !isComplete && (
        <div className="flex items-center gap-3 mb-4 flex-wrap">
          {/* Statement Match Engine (wave 1): scored matcher — visible when
              the linked statement has stored lines. */}
          {(recon.statement.lineCount ?? 0) > 0 && (
            <Button size="sm" onClick={handleMatchStatement} loading={matchStatement.isPending}>
              <Wand2 className="h-4 w-4 mr-1" /> Match statement
            </Button>
          )}
          <Button variant="secondary" size="sm" onClick={handleAutoClear} loading={autoClear.isPending}>
            <Sparkles className="h-4 w-4 mr-1" /> Auto-clear statement transactions
          </Button>
          {autoClearResult && (
            <span className="text-sm text-gray-600">
              {autoClearResult.cleared} cleared · {autoClearResult.alreadyCleared} already cleared · {autoClearResult.unmatched} unmatched
            </span>
          )}
        </div>
      )}

      {/* Statement match run banner */}
      {matchResult && (
        <div className="bg-primary-50 border border-primary-200 rounded-lg p-3 mb-4 text-sm text-primary-900">
          {matchResult.autoCleared} auto-cleared · {matchResult.suggestions.length} suggestion{matchResult.suggestions.length === 1 ? '' : 's'} ·{' '}
          {matchResult.unmatchedLines.length} statement line{matchResult.unmatchedLines.length === 1 ? '' : 's'} unmatched ·{' '}
          {matchResult.outstandingCount} outstanding item{matchResult.outstandingCount === 1 ? '' : 's'}
        </div>
      )}

      {/* Suggestions / unmatched / outstanding (persisted match state) */}
      {recon.statement && (recon.statement.lineCount ?? 0) > 0 && (
        <StatementMatchPanel
          reconId={reconId}
          isComplete={isComplete}
          onShowUncleared={() => setUnclearedOnly(true)}
        />
      )}

      {/* Filter buttons + search */}
      <div className="flex flex-wrap items-center gap-2 mb-3">
        {([['all', `All (${lines.length})`], ['deposits', `Deposits (${depCount})`], ['payments', `Payments (${payCount})`]] as const).map(([key, label]) => (
          <button key={key} onClick={() => setTypeFilter(key)}
            className={`px-3 py-1.5 rounded-md text-sm border ${typeFilter === key ? 'bg-primary-600 text-white border-primary-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}>
            {label}
          </button>
        ))}
        {unclearedOnly && (
          <button onClick={() => setUnclearedOnly(false)}
            className="px-3 py-1.5 rounded-md text-sm border bg-blue-600 text-white border-blue-600"
            title="Showing uncleared rows only — click to show all">
            Uncleared only ✕
          </button>
        )}
        {/* Pull in transactions entered after this reconciliation was started —
            the worksheet is snapshotted at start, so a just-added transaction
            won't appear until refreshed. */}
        {!isComplete && (
          <Button size="sm" variant="secondary" onClick={handleRefresh} loading={refreshRecon.isPending}
            title="Pull in transactions added since you started this reconciliation">
            <RefreshCw className="h-4 w-4 mr-1" /> Refresh transactions
          </Button>
        )}
        <CommitInput value={search} onCommit={setSearch} placeholder="Search description / type / amount…"
          className="ml-auto rounded-md border-gray-300 text-sm px-3 py-1.5 min-w-[14rem]" />
      </div>

      <div className={`bg-white rounded-lg border shadow-sm mb-4 ${STICKY_TABLE_CARD}`}>
        <table className="min-w-full divide-y divide-gray-200 text-sm">
          <thead className={`bg-gray-50 ${STICKY_THEAD}`}>
            <tr>
              <th className="w-10 px-4 py-2">
                {/* Clear / un-clear every currently-visible row in one call.
                    Targets the filtered `view`, so it respects the active
                    deposits/payments/uncleared/search filters. */}
                <input
                  type="checkbox"
                  className="rounded"
                  disabled={isComplete || view.length === 0 || updateLines.isPending}
                  checked={allVisibleCleared}
                  ref={(el) => { if (el) el.indeterminate = someVisibleCleared && !allVisibleCleared; }}
                  onChange={() =>
                    updateLines.mutate({
                      id: reconId,
                      lines: view.map((l) => ({ journalLineId: l.journal_line_id, isCleared: !allVisibleCleared })),
                    }, { onError: onTickError })
                  }
                  aria-label="Select all visible rows"
                  title={allVisibleCleared ? 'Un-clear all visible rows' : 'Clear all visible rows'}
                />
              </th>
                <SortableTh padding="px-4 py-2" label="Date" {...lineView.thProps('date')} />
                <SortableTh padding="px-4 py-2" label="Type" {...lineView.thProps('type')} />
                <SortableTh padding="px-4 py-2" label="Description" {...lineView.thProps('description')} />
                <SortableTh padding="px-4 py-2" label="Payment" align="right" {...lineView.thProps('amount')} />
                <SortableTh padding="px-4 py-2" label="Deposit" align="right" {...lineView.thProps('amount')} />
              {!isComplete && <th className="w-12 px-2 py-2" aria-label="Row actions" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {view.map((line) => (
              <tr key={line.id} className={line.is_cleared ? 'bg-green-50' : ''}>
                <td className="px-4 py-2">
                  <input type="checkbox" checked={line.is_cleared} disabled={isComplete}
                    onChange={(e) => handleToggleLine(line.journal_line_id, e.target.checked)} className="rounded" />
                </td>
                <td className="px-4 py-2">{line.txn_date}</td>
                <td className="px-4 py-2">{line.txn_type}</td>
                <td className="px-4 py-2">
                  {line.description || line.memo || '—'}
                  {line.likely_duplicate && !line.is_cleared && !isComplete && (
                    <span
                      className="ml-2 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-xs whitespace-nowrap"
                      title={`Same amount as a cleared ${line.duplicate_of?.txn_type ?? 'transaction'} on ${line.duplicate_of?.txn_date ?? ''}` +
                        (line.duplicate_of?.check_number != null ? ` (check #${line.duplicate_of.check_number})` : '') +
                        ' — if this is a double entry, void it.'}
                    >
                      <AlertTriangle className="h-3 w-3" /> Likely duplicate
                    </span>
                  )}
                  {!line.is_cleared && flagByLine.has(line.journal_line_id) && (
                    <ReconFlagBadge item={flagByLine.get(line.journal_line_id)!} />
                  )}
                </td>
                <td className="px-4 py-2 text-right font-mono">{parseFloat(line.credit) > 0 ? formatMoney(parseFloat(line.credit)) : ''}</td>
                <td className="px-4 py-2 text-right font-mono">{parseFloat(line.debit) > 0 ? formatMoney(parseFloat(line.debit)) : ''}</td>
                {!isComplete && (
                  <td className="px-2 py-2 text-right">
                    {!line.is_cleared && (
                      <button
                        type="button"
                        onClick={() => openVoidDialog(line)}
                        className="text-gray-300 hover:text-red-600"
                        title="Void this transaction (e.g. a duplicate entry) — it will be removed from the worksheet"
                        aria-label="Void transaction"
                      >
                        <Ban className="h-4 w-4" />
                      </button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {view.length === 0 && (
          <div className="p-8 text-center text-sm text-gray-500">
            {lines.length === 0
              ? 'No uncleared transactions for this account up to the statement date. Check the account and statement date, or post the transactions first.'
              : 'No rows match the current filter.'}
          </div>
        )}
      </div>

      {!isComplete && (
        <div className="flex items-center gap-3 flex-wrap">
          <Button onClick={() => handleComplete()} disabled={!isBalanced} loading={completeRecon.isPending}>
            Complete Reconciliation
          </Button>
          <Button variant="secondary" onClick={() => setShowCancelConfirm(true)}>
            <X className="h-4 w-4 mr-1" /> Cancel reconciliation
          </Button>
        </div>
      )}
      {isComplete && (
        <div className="bg-green-50 border border-green-200 rounded-lg p-4 text-sm text-green-800 flex items-center gap-3 flex-wrap">
          <span>Reconciliation complete.</span>
          <Link to={`/reports/reconciliation-detail?reconciliation_id=${reconId}`} className="text-primary-600 hover:underline font-medium">
            View reconciliation report
          </Link>
        </div>
      )}

      {/* Electronic sign-off: preparer, then a different firm-staff reviewer
          (completed reconciliations; disabled with a hint while in progress). */}
      <div className="mt-4">
        <ReconSignoffPanel reconId={reconId} />
      </div>

      {/* Void dialog (duplicate cleanup without leaving the worksheet) */}
      {voidTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" role="dialog" aria-modal="true" aria-label="Void transaction">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md mx-4 p-6 space-y-4">
            <h2 className="text-lg font-semibold">Void Transaction</h2>
            <p className="text-sm text-gray-700">{voidTarget.label}</p>
            <p className="text-xs text-gray-500">
              Voiding posts reversing entries and keeps the transaction in the audit trail — nothing is deleted.
              The row is removed from this worksheet and the totals recalculate.
            </p>
            <textarea value={voidReason} onChange={(e) => setVoidReason(e.target.value)}
              placeholder="Reason..." className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" rows={3} />
            <div className="flex justify-end gap-3">
              <Button variant="secondary" onClick={() => setVoidTarget(null)} disabled={voidTxn.isPending}>Cancel</Button>
              <Button variant="danger" onClick={handleVoidConfirm} disabled={!voidReason.trim()}
                loading={voidTxn.isPending || refreshRecon.isPending}>
                Void
              </Button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={showCancelConfirm}
        title="Cancel this reconciliation?"
        message="This discards the in-progress reconciliation and un-clears every line. Nothing is posted to the ledger, and you can start a new reconciliation afterward. This cannot be undone."
        confirmLabel="Cancel reconciliation"
        cancelLabel="Keep working"
        variant="danger"
        onConfirm={() => handleCancelRecon(reconId, { resetView: true })}
        onCancel={() => setShowCancelConfirm(false)}
      />
      {closedPeriod.dialog}
    </div>
  );
}
