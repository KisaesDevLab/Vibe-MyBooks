// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type {
  BankConnection, BankFeedItem, BankFeedFilters, Reconciliation, ReconProof, ReconSignoffRole, ReconSignoffSummary, ReconSignoffView,
} from '@kis-books/shared';
import { apiClient, API_BASE } from '../client';
import { newIdempotencyKey } from '../../utils/idempotencyKey';

export function useBankConnections() {
  return useQuery({
    queryKey: ['bank-connections'],
    queryFn: () => apiClient<{ connections: BankConnection[] }>('/banking/connections'),
  });
}

export function useCreateBankConnection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { accountId: string; institutionName?: string }) =>
      apiClient('/banking/connections', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['bank-connections'] }),
  });
}

export function useDisconnectBank() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiClient(`/banking/connections/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['bank-connections'] }),
  });
}

export function useBankFeed(filters?: BankFeedFilters) {
  const params = new URLSearchParams();
  if (filters?.status) params.set('status', filters.status);
  if (filters?.bankConnectionId) params.set('bankConnectionId', filters.bankConnectionId);
  if (filters?.startDate) params.set('startDate', filters.startDate);
  if (filters?.endDate) params.set('endDate', filters.endDate);
  if (filters?.search) params.set('search', filters.search);
  if (filters?.actionableOnly) params.set('actionableOnly', 'true');
  if (filters?.ruleOnly) params.set('ruleOnly', 'true');
  if (filters?.entryVoided) params.set('entryVoided', 'true');
  if (filters?.entryChanged) params.set('entryChanged', 'true');
  if (filters?.sortBy) params.set('sortBy', filters.sortBy);
  if (filters?.sortDir) params.set('sortDir', filters.sortDir);
  if (filters?.limit) params.set('limit', String(filters.limit));
  if (filters?.offset) params.set('offset', String(filters.offset));
  const qs = params.toString();
  return useQuery({
    queryKey: ['bank-feed', filters],
    queryFn: () => apiClient<{ data: BankFeedItem[]; total: number }>(`/banking/feed${qs ? `?${qs}` : ''}`),
  });
}

export function useCategorizeFeedItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...input }: { id: string; accountId: string; contactId?: string; memo?: string; tagId?: string | null }) =>
      apiClient(`/banking/feed/${id}/categorize`, { method: 'PUT', body: JSON.stringify(input) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['bank-feed'] }); qc.invalidateQueries({ queryKey: ['accounts'] }); },
  });
}

// Two-phase workflow: ASSIGN stages a category (no ledger post) — only the
// bank feed changes, so account balances don't move (no accounts invalidate).
export function useAssignFeedItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...input }: { id: string; accountId: string; contactId?: string | null; tagId?: string | null; memo?: string | null }) =>
      apiClient(`/banking/feed/${id}/assign`, { method: 'PUT', body: JSON.stringify(input) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['bank-feed'] }); },
  });
}

// Suggest the category account to prefill when a name (contact) is picked in
// the feed's expanded editor: contact default → most-recently-used category.
// GET, but a mutation so it can be fired imperatively on selection.
export function useSuggestAccountForContact() {
  return useMutation({
    mutationFn: (contactId: string) =>
      apiClient<{ accountId: string | null; source: 'default' | 'recent' | null }>(
        `/banking/feed/suggest-account?contact_id=${encodeURIComponent(contactId)}`,
      ),
  });
}

// APPROVE posts the staged assignment — balances move, so invalidate accounts.
export function useApproveFeedItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiClient(`/banking/feed/${id}/approve`, { method: 'POST' }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['bank-feed'] }); qc.invalidateQueries({ queryKey: ['accounts'] }); },
  });
}

// Counts per review state. The Bank Feed reads entryVoided / entryChanged:
// posted bank lines whose entry was voided or edited afterwards.
export interface BankFeedCounts {
  waiting: number;
  accepted: number;
  entryVoided: number;
  entryChanged: number;
  excluded: number;
}
export function useBankFeedCounts() {
  return useQuery({
    queryKey: ['bank-feed', 'counts'],
    queryFn: () => apiClient<BankFeedCounts>('/banking/feed/counts'),
  });
}

/** A posted bank line was undone, or the reason it was not. */
export interface FeedUndoResult {
  undone: Array<{ id: string; kind: string; transactionId: string; entry: 'voided' | 'deleted' | 'kept'; undoGroupId: string }>;
  /** `details` comes with a closed period (TB_PERIOD_LOCKED). */
  failures: Array<{ id: string; code: string; error: string; details?: unknown }>;
}

// Bank feed Undo (owner decision 2026-12-22): the entry the line posted is
// VOIDED (a reversing entry; nothing is deleted) and the line goes back to
// review. A matched line is only unlinked; its entry is kept. One line per
// request, so one refusal never rolls back another line's undo.
export function useUndoFeedItem() {
  const qc = useQueryClient();
  return useMutation({
    // The object form carries the closed-period answer (ClosedPeriodDialog);
    // nothing is sent for it unless the user answered the prompt.
    mutationFn: (arg: string | { id: string; closingPassword?: string; overrideConfirmed?: true }) => {
      const { id, ...answer } = typeof arg === 'string' ? { id: arg } : arg;
      return apiClient<FeedUndoResult>('/banking/feed/undo', {
        method: 'POST',
        headers: { 'Idempotency-Key': newIdempotencyKey() },
        body: JSON.stringify({ feedItemIds: [id], mode: 'void', ...answer }),
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['bank-feed'] });
      qc.invalidateQueries({ queryKey: ['transactions'] });
      qc.invalidateQueries({ queryKey: ['accounts'] });
      qc.invalidateQueries({ queryKey: ['uncategorized'] });
    },
  });
}

// "Review again" on a posted line whose entry was voided or changed: the
// line is unlinked and goes back to pending. Nothing in the books changes.
export function useReviewFeedItemAgain() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (feedItemId: string) =>
      apiClient<{ item: BankFeedItem }>(`/banking/feed/${feedItemId}/review-again`, {
        method: 'POST',
        headers: { 'Idempotency-Key': newIdempotencyKey() },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['bank-feed'] });
      qc.invalidateQueries({ queryKey: ['uncategorized'] });
    },
  });
}

// Bulk ASSIGN — stage the same category across many items (no post).
export function useBulkAssign() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { feedItemIds: string[]; accountId: string; contactId?: string | null; tagId?: string | null; memo?: string | null }) =>
      apiClient('/banking/feed/bulk-assign', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['bank-feed'] }); },
  });
}

export function usePayrollOverlapCheck(feedItemId: string | null) {
  return useQuery({
    queryKey: ['bank-feed', 'payroll-overlap', feedItemId],
    queryFn: () => apiClient<{ overlaps: Array<{ txnId: string; memo: string; date: string; amount: string }> }>(
      `/banking/feed/${feedItemId}/payroll-overlap`,
    ),
    enabled: !!feedItemId,
  });
}

export function useMatchFeedItem() {
  const qc = useQueryClient();
  return useMutation({
    // journalLineId names the entry's line on the bank account. The engine
    // needs it when more than one line of the entry fits (400 LINE_REQUIRED).
    mutationFn: ({ id, transactionId, journalLineId }: { id: string; transactionId: string; journalLineId?: string }) =>
      apiClient(`/banking/feed/${id}/match`, {
        method: 'PUT',
        body: JSON.stringify(journalLineId ? { transactionId, journalLineId } : { transactionId }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['bank-feed'] }),
  });
}

// One row per journal line: a payroll entry with two bank lines is two rows
// with the same `id` (the entry) and different `journalLineId`s.
export interface MatchCandidate {
  id: string;
  journalLineId: string;
  /** The line's amount in the feed sign (equal to the feed item's amount). */
  amount?: string;
  lineDescription?: string | null;
  source?: string | null;
  txnType: string;
  txnNumber: string | null;
  txnDate: string;
  total: string;
  memo: string | null;
  checkNumber: number | null;
  printStatus: string | null;
  contactName: string | null;
}

export function useMatchCandidates(feedItemId: string | null) {
  return useQuery({
    queryKey: ['bank-feed', 'match-candidates', feedItemId],
    queryFn: () => apiClient<{ candidates: MatchCandidate[] }>(`/banking/feed/${feedItemId}/match-candidates`),
    enabled: !!feedItemId,
  });
}

export function useExcludeFeedItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiClient(`/banking/feed/${id}/exclude`, { method: 'PUT' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['bank-feed'] }),
  });
}

export function useBulkApprove() {
  const qc = useQueryClient();
  return useMutation({
    // The object form carries the closed-period answer (ClosedPeriodDialog),
    // sent only after the user answered the prompt. `details` comes with a
    // closed period (TB_PERIOD_LOCKED).
    mutationFn: (arg: string[] | { feedItemIds: string[]; closingPassword?: string; overrideConfirmed?: true }) =>
      apiClient<{ approved: number; skipped: number; failed: number; failures?: Array<{ id: string; error: string; code?: string; details?: unknown }> }>(
        '/banking/feed/bulk-approve',
        { method: 'POST', body: JSON.stringify(Array.isArray(arg) ? { feedItemIds: arg } : arg) },
      ),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['bank-feed'] }); qc.invalidateQueries({ queryKey: ['accounts'] }); },
  });
}

/** A 200 from bulk-categorize: rows the server refused are in `failures`
 *  (a closed period arrives there with code TB_PERIOD_LOCKED). */
export interface BulkCategorizeResult {
  categorized: number;
  /** `details` comes with a closed period (TB_PERIOD_LOCKED). */
  failures: Array<{ id: string; error: string; code?: string; details?: unknown }>;
}

export function useBulkCategorize() {
  const qc = useQueryClient();
  return useMutation({
    // closingPassword / overrideConfirmed: the closed-period answer
    // (ClosedPeriodDialog), sent only after the user answered the prompt.
    mutationFn: (input: {
      feedItemIds: string[]; accountId: string; contactId?: string; memo?: string; tagId?: string | null;
      closingPassword?: string; overrideConfirmed?: true;
    }) =>
      apiClient<BulkCategorizeResult>('/banking/feed/bulk-categorize', { method: 'POST', body: JSON.stringify(input) }),
    // Also refresh the Uncategorized page: it counts the same rows, so
    // categorizing from either screen has to move both.
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['bank-feed'] });
      qc.invalidateQueries({ queryKey: ['accounts'] });
      qc.invalidateQueries({ queryKey: ['uncategorized'] });
    },
  });
}

// ADR 0XX §7 — bulk set-tag. Posted items retag their journal lines; pending/
// assigned items stage the tag (applied when the item is approved/posted).
export interface BulkSetTagResult { updated: number; failures: Array<{ id: string; error: string }> }
export function useBulkSetTag() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { feedItemIds: string[]; tagId: string | null }) =>
      apiClient<BulkSetTagResult>('/banking/feed/bulk-set-tag', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['bank-feed'] }); qc.invalidateQueries({ queryKey: ['transactions'] }); },
  });
}

export function useBulkSetName() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { feedItemIds: string[]; name: string }) =>
      apiClient('/banking/feed/bulk-set-name', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['bank-feed'] }); },
  });
}

/** Additive cleansing-outcome payload returned by every import/re-cleanse
 *  endpoint. Mirrors CleansingAggregate in
 *  packages/api/src/services/bank-feed.service.ts. */
export interface CleansingAggregateDto {
  processed: number;
  aiCleansed: number;
  aiFailed: number;
  disabled: number;
  firstError?: string;
}

export function useBulkRecleanse() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (feedItemIds: string[]) =>
      apiClient<{ cleansed: number; cleansing?: CleansingAggregateDto }>(
        '/banking/feed/bulk-recleanse',
        { method: 'POST', body: JSON.stringify({ feedItemIds }) },
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['bank-feed'] }),
  });
}

/** Result of the "Reprocess Rules" bulk action. Mirrors
 *  ReprocessRulesResult in packages/api/src/services/bank-feed.service.ts. */
export interface ReprocessRulesResultDto {
  processed: number;
  matched: number;
  autoCategorized: number;
  suggestionsUpdated: number;
  untouched: number;
}

export function useBulkReprocessRules() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { feedItemIds?: string[]; allPending?: boolean; bankConnectionId?: string }) =>
      apiClient<ReprocessRulesResultDto>('/banking/feed/bulk-reprocess-rules', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    // autoConfirm rules post ledger transactions, so account balances can
    // move — invalidate accounts alongside the feed (mirrors bulk-categorize).
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['bank-feed'] }); qc.invalidateQueries({ queryKey: ['accounts'] }); },
  });
}

// STATEMENT_CHECK_PAYEE_FEED — fill payee + category on unposted check rows
// from statement data already on file. Defaults to a dry run server-side.
export interface FeedPayeeBackfillMatchDto {
  feedItemId: string;
  checkNumber: number;
  amount: string;
  payee: string;
  contactAction: 'linked' | 'created' | 'none';
  suggestedAccountId: string | null;
  suggestedAccountName: string | null;
}

export interface FeedPayeeBackfillReportDto {
  dryRun: boolean;
  scannedItems: number;
  matched: number;
  payeesApplied: number;
  contactsLinked: number;
  contactsCreated: number;
  categoriesSuggested: number;
  needsCategory: number;
  matches: FeedPayeeBackfillMatchDto[];
}

export function useBackfillFeedCheckPayees() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { dryRun?: boolean; createMissingContacts?: boolean }) =>
      apiClient<FeedPayeeBackfillReportDto>('/banking/feed/backfill-check-payees', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: (r) => {
      // A dry run writes nothing, so don't churn the caches on a preview.
      if (r.dryRun) return;
      qc.invalidateQueries({ queryKey: ['bank-feed'] });
      qc.invalidateQueries({ queryKey: ['contacts'] });
    },
  });
}

export function useBulkExclude() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (feedItemIds: string[]) =>
      apiClient('/banking/feed/bulk-exclude', { method: 'POST', body: JSON.stringify({ feedItemIds }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['bank-feed'] }),
  });
}

/** Undo an exclusion, which the exclude dialog has always said was possible. */
export function useBulkUnexclude() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (feedItemIds: string[]) =>
      apiClient<{ restored: number; failures: Array<{ id: string; error: string }> }>(
        '/banking/feed/bulk-unexclude', { method: 'POST', body: JSON.stringify({ feedItemIds }) },
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['bank-feed'] }),
  });
}

export interface BankFileImportResult {
  imported: number;
  items: BankFeedItem[];
  cleansing?: CleansingAggregateDto;
  /** OFX: bank ids more than one line in the file used (all lines imported). */
  repeatedFitids?: string[];
  /** A sentence to show when the engine imported something worth checking. */
  warning?: string;
  /** CSV: rows left out because the date or the amount could not be read. */
  skippedRows?: number;
}

export function useImportBankFile() {
  const qc = useQueryClient();
  return useMutation({
    // moneyOut: how a CSV's amount column writes money out (engine bank-csv-sign-v1).
    mutationFn: async (input: { file: File; accountId: string; mapping?: Record<string, number>; startDate?: string; endDate?: string; moneyOut?: 'negative' | 'positive' }) => {
      const formData = new FormData();
      formData.append('file', input.file);
      formData.append('accountId', input.accountId);
      if (input.mapping) formData.append('mapping', JSON.stringify(input.mapping));
      if (input.startDate) formData.append('startDate', input.startDate);
      if (input.endDate) formData.append('endDate', input.endDate);
      if (input.moneyOut) formData.append('moneyOut', input.moneyOut);
      const res = await fetch(`${API_BASE}/banking/feed/import`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${localStorage.getItem('accessToken')}` },
        body: formData,
      });
      if (!res.ok) { const err = await res.json().catch(() => ({})); throw new Error(err.error?.message || 'Import failed'); }
      return res.json() as Promise<BankFileImportResult>;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['bank-feed'] }); qc.invalidateQueries({ queryKey: ['bank-connections'] }); },
  });
}

// ─── Bank Statements (statement-driven reconciliation) ─────────────

export interface BankStatementRow {
  id: string;
  accountId: string;
  accountName: string;
  accountNumber: string | null;
  attachmentId: string | null;
  fileName: string | null;
  periodStart: string | null;
  periodEnd: string;
  openingBalance: string | null;
  closingBalance: string;
  maskedAccountNumber: string | null;
  institutionName: string | null;
  statementType: string | null;
  goldenRuleStatus: 'verified' | 'discrepancy' | 'unknown' | string;
  goldenRuleDelta: string | null;
  reconciliationId: string | null;
  status: 'reconciled' | 'in_progress' | 'not_reconciled';
  unpostedCount: number;
  accountHasInProgress: boolean;
  continuityWarning: { expected: number; actual: number; delta: number } | null;
  createdAt: string | null;
}

export interface StatementGapInfo {
  accountId: string;
  accountName: string;
  missingMonths: string[];
  /** Gap months a user dismissed (still uncovered; hidden from the warning). */
  dismissedMonths?: string[];
}

export interface BankStatementsResponse {
  statements: BankStatementRow[];
  total: number;
  gaps: StatementGapInfo[];
}

export function useBankStatements(accountId?: string, opts?: { limit?: number; offset?: number }) {
  const params = new URLSearchParams();
  if (accountId) params.set('account_id', accountId);
  if (opts?.limit) params.set('limit', String(opts.limit));
  if (opts?.offset) params.set('offset', String(opts.offset));
  const qs = params.toString();
  return useQuery({
    queryKey: ['bank-statements', accountId ?? '', opts?.limit ?? 50, opts?.offset ?? 0],
    queryFn: () => apiClient<BankStatementsResponse>(`/banking/statements${qs ? `?${qs}` : ''}`),
  });
}

// Dismiss / restore "no statement on file" gap months. Omitting `months` on
// restore brings back every dismissed month of the account.
export function useDismissStatementGaps() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { accountId: string; months: string[] }) =>
      apiClient<{ dismissed: number }>('/banking/statements/gaps/dismiss', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['bank-statements'] }),
  });
}

export function useRestoreStatementGaps() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { accountId: string; months?: string[] }) =>
      apiClient<{ restored: number }>('/banking/statements/gaps/restore', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['bank-statements'] }),
  });
}

export function useAutoClearStatement() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (reconciliationId: string) =>
      apiClient<{ cleared: number; alreadyCleared: number; unmatched: number }>(
        `/banking/reconciliations/${reconciliationId}/auto-clear-statement`, { method: 'POST' },
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['reconciliation'] }),
  });
}

export function useReconciliations(accountId?: string) {
  return useQuery({
    queryKey: ['reconciliations', accountId],
    queryFn: () => apiClient<{ reconciliations: Reconciliation[] }>(`/banking/reconciliations${accountId ? `?account_id=${accountId}` : ''}`),
    enabled: !!accountId,
  });
}

// Server returns the base Reconciliation plus the joined journal_line /
// transaction rows and the derived cleared-balance totals.
// Shape mirrors getReconciliation() in
// packages/api/src/services/reconciliation.service.ts.
export interface ReconciliationLineRow {
  id: string;
  journal_line_id: string;
  is_cleared: boolean;
  cleared_at: string | null;
  debit: string;
  credit: string;
  description: string | null;
  txn_date: string;
  txn_type: string;
  txn_number: string | null;
  memo: string | null;
  // Statement Match Engine wave 1 — additive fields for the suggestions UI.
  check_number: number | null;
  payee_name_on_check: string | null;
  contact_id: string | null;
  contact_name: string | null;
  // Void-duplicates-during-reconciliation: the parent transaction (void
  // target) and the server's likely-duplicate flag (uncleared row with a
  // cleared same-amount twin).
  transaction_id: string;
  likely_duplicate?: boolean;
  duplicate_of?: { txn_date: string; txn_type: string; check_number: number | null; description: string | null } | null;
}

// Override clearedBalance/difference — the shared `Reconciliation` type
// stores them as string|null (from the DB decimal column), but
// getReconciliation() parses them into numbers before returning. Using
// Omit+intersection avoids `string & number = never` intersection bugs.
export type ReconciliationWithLines = Omit<Reconciliation, 'clearedBalance' | 'difference'> & {
  lines: ReconciliationLineRow[];
  // Legacy JSON numbers, kept by the engine for older clients. Display and
  // the finish decision read the exact strings below instead (U-188).
  clearedBalance: number;
  difference: number;
  // Exact decimal strings (4 places) from kisaes-gl-engine
  // reconcile-exact-v1. Finish is allowed only when differenceExact is
  // exactly zero; "0.0040" is not zero.
  clearedBalanceExact: string;
  differenceExact: string;
  // Statement-driven reconciliation: the linked bank_statements row (null
  // for manual reconciliations) + the opening-balance continuity warning.
  statement?: {
    id: string;
    periodStart: string | null;
    periodEnd: string;
    openingBalance: string | null;
    closingBalance: string;
    attachmentId: string | null;
    // Statement Match Engine wave 1: stored bank_statement_lines count —
    // gates the "Match statement" button.
    lineCount?: number;
  } | null;
  continuityWarning?: { expected: number; actual: number; delta: number } | null;
};

export function useReconciliation(id: string) {
  return useQuery({
    queryKey: ['reconciliation', id],
    queryFn: () => apiClient<{ reconciliation: ReconciliationWithLines }>(`/banking/reconciliations/${id}`),
    enabled: !!id,
  });
}

// Professional bank-to-books reconciliation for the worksheet. Keyed under
// ['reconciliation', id] so every mutation that refreshes the worksheet
// (clear/un-clear, refresh, void, auto-clear, statement match, complete)
// refreshes the proof with it.
export function useReconciliationProof(id: string) {
  return useQuery({
    queryKey: ['reconciliation', id, 'proof'],
    queryFn: () => apiClient<{ proof: ReconProof }>(`/banking/reconciliations/${id}/proof`),
    enabled: !!id,
  });
}

// Electronic sign-off (Preparer → Reviewer) on a completed reconciliation.
// Keyed under ['reconciliation', id] so undo / complete refresh it too.
export function useReconciliationSignoffs(id: string) {
  return useQuery({
    queryKey: ['reconciliation', id, 'signoffs'],
    queryFn: () => apiClient<ReconSignoffView>(`/banking/reconciliations/${id}/signoffs`),
    enabled: !!id,
  });
}

function invalidateSignoffViews(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: ['reconciliation'] });
  qc.invalidateQueries({ queryKey: ['reconciliations'] });
  // Report pages embed the proof (Section E) — refetch them too.
  qc.invalidateQueries({ queryKey: ['reports', 'reconciliation-detail'] });
  qc.invalidateQueries({ queryKey: ['reports', 'bank-reconciliation-summary'] });
}

export function useSignReconciliation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, role }: { id: string; role: ReconSignoffRole }) =>
      apiClient<{ signoffs: ReconSignoffSummary }>(`/banking/reconciliations/${id}/signoffs`, {
        method: 'POST', body: JSON.stringify({ role }),
      }),
    onSuccess: () => invalidateSignoffViews(qc),
  });
}

export function useRemoveReconciliationSignoff() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, role }: { id: string; role: ReconSignoffRole }) =>
      apiClient<{ signoffs: ReconSignoffSummary }>(`/banking/reconciliations/${id}/signoffs/${role}`, { method: 'DELETE' }),
    onSuccess: () => invalidateSignoffViews(qc),
  });
}

export function useStartReconciliation() {
  const qc = useQueryClient();
  return useMutation({
    // Manual start (accountId + statementDate + statementEndingBalance) or
    // statement-driven start (statementId only — the server derives the rest).
    mutationFn: (input: { accountId?: string; statementDate?: string; statementEndingBalance?: string; statementId?: string }) =>
      apiClient<{ reconciliation: Reconciliation }>('/banking/reconciliations', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['reconciliations'] });
      qc.invalidateQueries({ queryKey: ['bank-statements'] });
    },
  });
}

export function useUpdateReconciliationLines() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, lines }: { id: string; lines: Array<{ journalLineId: string; isCleared: boolean }> }) =>
      apiClient(`/banking/reconciliations/${id}/lines`, { method: 'PUT', body: JSON.stringify({ lines }) }),
    // Un-clearing a worksheet line resets its auto/confirmed statement-line
    // match server-side — refresh the open match panel too.
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['reconciliation'] });
      qc.invalidateQueries({ queryKey: ['statement-matches'] });
    },
  });
}

export function useCompleteReconciliation() {
  const qc = useQueryClient();
  return useMutation({
    // The object form carries the closed-period answer (ClosedPeriodDialog).
    mutationFn: (arg: string | { id: string; closingPassword?: string; overrideConfirmed?: true }) => {
      const { id, ...answer } = typeof arg === 'string' ? { id: arg } : arg;
      return apiClient(`/banking/reconciliations/${id}/complete`, {
        method: 'POST',
        ...(Object.keys(answer).length > 0 ? { body: JSON.stringify(answer) } : {}),
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['reconciliation'] });
      qc.invalidateQueries({ queryKey: ['reconciliations'] });
      qc.invalidateQueries({ queryKey: ['bank-statements'] });
    },
  });
}

// Edit the statement ending balance on an in-progress reconciliation.
export function useUpdateReconciliation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, statementEndingBalance }: { id: string; statementEndingBalance: string }) =>
      apiClient<{ reconciliation: ReconciliationWithLines }>(`/banking/reconciliations/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ statementEndingBalance }),
      }),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ['reconciliation', vars.id] });
    },
  });
}

// Cancel (discard) an in-progress reconciliation, freeing the account to start
// a new one. Refreshes the history list + statements pool (the driving
// statement is unlinked server-side).
export function useCancelReconciliation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiClient(`/banking/reconciliations/${id}/cancel`, { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['reconciliation'] });
      qc.invalidateQueries({ queryKey: ['reconciliations'] });
      qc.invalidateQueries({ queryKey: ['bank-statements'] });
    },
  });
}

// Pull transactions posted after the reconciliation was started into the
// worksheet (start() snapshots the lines, so a just-added transaction is
// otherwise invisible). Returns how many rows were added.
export function useRefreshReconciliation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiClient<{ added: number; removed: number }>(`/banking/reconciliations/${id}/refresh`, { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['reconciliation'] });
      qc.invalidateQueries({ queryKey: ['statement-matches'] });
    },
  });
}

// ─── Statement Match Engine (wave 1) ───────────────────────────────

export interface StatementLineSummary {
  id: string;
  lineDate: string;
  description: string | null;
  amount: string;
  checkNumber: string | null;
  payee: string | null;
  matchStatus: string;
}

export interface StatementMatchCandidate {
  journalLineId: string;
  transactionId: string;
  txnDate: string;
  txnType: string;
  txnNumber: string | null;
  checkNumber: number | null;
  payee: string | null;
  amount: string;
  description: string | null;
  composite: number;
  amountScore: number;
  dateScore: number;
  nameScore: number;
  pool: 'A' | 'B';
  checkExact: boolean;
  amountDelta: number;
  dateDiffDays: number;
  idLinked?: boolean;
}

// Wave 2: grouped matches (suggest-only; a confirmed set sums exactly).
export interface StatementGroupLine {
  journalLineId: string;
  transactionId: string;
  txnDate: string;
  txnType: string;
  txnNumber: string | null;
  checkNumber: number | null;
  payee: string | null;
  amount: string;
  description: string | null;
  dateDiffDays: number;
}

export interface StatementGroupCandidate {
  kind: 'one_to_many' | 'many_to_one';
  /** one_to_many: the 2..5 worksheet members; many_to_one: exactly one. */
  journalLines: StatementGroupLine[];
  /** many_to_one: every member statement line, primary first. */
  memberStatementLines: StatementLineSummary[];
  sum: string;
  dateSpanDays: number;
}

export interface StatementMatchSuggestion {
  statementLine: StatementLineSummary;
  candidates: StatementMatchCandidate[];
  groupCandidates?: StatementGroupCandidate[];
}

export interface StatementMatchResult {
  autoCleared: number;
  suggestions: StatementMatchSuggestion[];
  unmatchedLines: StatementLineSummary[];
  outstandingCount: number;
  skippedLines: number;
  skippedAmbiguousGroups: number;
}

export interface StatementMatchesView {
  statementId: string;
  counts: { auto: number; confirmed: number; suggested: number; unmatched: number; rejected: number; excluded: number };
  suggestions: StatementMatchSuggestion[];
  unmatchedLines: StatementLineSummary[];
  // OCR-error / non-transaction lines the operator hid (restorable).
  excludedLines: StatementLineSummary[];
  outstandingCount: number;
}

export function useMatchStatement() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (reconciliationId: string) =>
      apiClient<StatementMatchResult>(
        `/banking/reconciliations/${reconciliationId}/match-statement`, { method: 'POST' },
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['reconciliation'] });
      qc.invalidateQueries({ queryKey: ['statement-matches'] });
    },
  });
}

export function useStatementMatches(reconciliationId: string, enabled: boolean) {
  return useQuery({
    queryKey: ['statement-matches', reconciliationId],
    queryFn: () => apiClient<StatementMatchesView>(`/banking/reconciliations/${reconciliationId}/statement-matches`),
    enabled: enabled && !!reconciliationId,
  });
}

// Wave 2: the same confirm route also accepts grouped forms —
// journalLineIds (one statement line ↔ many worksheet lines) or
// journalLineId + memberStatementLineIds (many statement lines ↔ one line).
export interface ConfirmStatementLinePayload {
  lineId: string;
  journalLineId?: string;
  journalLineIds?: string[];
  memberStatementLineIds?: string[];
}

export function useConfirmStatementLine() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ lineId, ...body }: ConfirmStatementLinePayload) =>
      apiClient<{ line: StatementLineSummary }>(
        `/banking/statement-lines/${lineId}/confirm`,
        { method: 'POST', body: JSON.stringify(body) },
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['reconciliation'] });
      qc.invalidateQueries({ queryKey: ['statement-matches'] });
    },
  });
}

// Wave 2 Feature B: "Add to books" — post a transaction from an unmatched
// statement line and clear it on the worksheet.
export interface CreateFromStatementLinePayload {
  lineId: string;
  accountId: string;
  contactId?: string;
  memo?: string;
}

export function useCreateFromStatementLine() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ lineId, ...body }: CreateFromStatementLinePayload) =>
      apiClient<{ line: StatementLineSummary; transactionId: string }>(
        `/banking/statement-lines/${lineId}/create-transaction`,
        { method: 'POST', body: JSON.stringify(body) },
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['reconciliation'] });
      qc.invalidateQueries({ queryKey: ['statement-matches'] });
      qc.invalidateQueries({ queryKey: ['transactions'] });
    },
  });
}

export function useRejectStatementLine() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (lineId: string) =>
      apiClient<{ line: StatementLineSummary }>(`/banking/statement-lines/${lineId}/reject`, { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['reconciliation'] });
      qc.invalidateQueries({ queryKey: ['statement-matches'] });
    },
  });
}

// Exclude / restore an OCR-error statement line. `exclude:false` restores it
// back to the unmatched list.
export function useExcludeStatementLine() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ lineId, exclude }: { lineId: string; exclude: boolean }) =>
      apiClient<{ line: StatementLineSummary }>(
        `/banking/statement-lines/${lineId}/${exclude ? 'exclude' : 'unexclude'}`,
        { method: 'POST' },
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['statement-matches'] });
    },
  });
}

// How an undo treats the cleared ticks (kisaes-gl-engine reconcile-undo-v2):
// clear_checks reopens with every line unticked (this screen's behaviour
// before modes existed), keep_checks keeps the ticks, discard also cancels
// the reopened worksheet. Undo is owner / super admin only (403
// RECONCILE_ADMIN_REQUIRED).
export type ReconciliationUndoMode = 'clear_checks' | 'keep_checks' | 'discard';

export function useUndoReconciliation() {
  const qc = useQueryClient();
  return useMutation({
    // closingPassword / overrideConfirmed: the closed-period answer (ClosedPeriodDialog).
    mutationFn: ({ id, mode = 'clear_checks', closingPassword, overrideConfirmed }: {
      id: string; mode?: ReconciliationUndoMode; closingPassword?: string; overrideConfirmed?: true;
    }) =>
      apiClient<{ message: string; mode: ReconciliationUndoMode }>(`/banking/reconciliations/${id}/undo`, {
        method: 'POST',
        body: JSON.stringify({ mode, closingPassword, overrideConfirmed }),
      }),
    // Undo resets every auto/confirmed statement-line match of the linked
    // statement — the match panel must not keep showing them.
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['reconciliation'] });
      qc.invalidateQueries({ queryKey: ['reconciliations'] });
      qc.invalidateQueries({ queryKey: ['statement-matches'] });
    },
  });
}
