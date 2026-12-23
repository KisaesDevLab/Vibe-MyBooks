// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useSimpleMode } from '../../hooks/useSimpleMode';
import { useState, useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { BankFeedStatus, BankFeedItem } from '@kis-books/shared';
import { STAGED_SPLIT_NOTICE, hasStagedSplit } from './stagedSplit';
import { useBankFeed, useBankConnections, useAssignFeedItem, useApproveFeedItem, useBulkAssign, useExcludeFeedItem, useBulkApprove, useBulkExclude, useBulkUnexclude, useBulkRecleanse, useBulkReprocessRules, useBulkSetTag, useBulkSetName, useMatchFeedItem, useMatchCandidates, usePayrollOverlapCheck, useSuggestAccountForContact, useBackfillFeedCheckPayees, useBankFeedCounts, useUndoFeedItem, useReviewFeedItemAgain } from '../../api/hooks/useBanking';
import type { ReprocessRulesResultDto, FeedPayeeBackfillReportDto } from '../../api/hooks/useBanking';
import { LineTagPicker } from '../../components/forms/SplitRowV2';
import { useSessionState } from '../../hooks/useSessionState';
import { useColumnView } from '../../hooks/useColumnView';
import { SortableTh } from '../../components/ui/SortableTh';
import { useAiStatus, useAiCategorize, useAiBatchCategorize } from '../../api/hooks/useAi';
import { AiBannerForTask } from '../../components/ui/AiBannerForTask';
import { AccountSelector } from '../../components/forms/AccountSelector';
import { ContactSelector, type ContactSelection } from '../../components/forms/ContactSelector';
import { BulkSetNameInput } from './BulkSetNameInput';
import { BankConnectionErrorBanner } from './BankConnectionErrorBanner';
import { Button } from '../../components/ui/Button';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { ErrorMessage } from '../../components/ui/ErrorMessage';
import { Pagination } from '../../components/ui/Pagination';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { useClosedPeriodPrompt, type ClosedPeriodAnswer } from '../../components/ui/ClosedPeriodDialog';
import { useToast } from '../../components/ui/Toaster';
import { Check, X, CheckCheck, Brain, Sparkles, ChevronDown, ChevronUp, Save, Trash2, FolderInput, Search, RefreshCw, Link2, Wand2, ScanLine, RotateCcw } from 'lucide-react';
import { apiClient } from '../../api/client';
import { formatMoney } from '../../utils/money';
import { bulkFailureError, closedPeriodFailures, describeFeedActionError, lineRequiredIds } from './feedActionError';
import { summarizeBulkApprove, bulkApproveMessage } from './bulkApproveSummary';
import { describeUndoFailure, undoConfirmText, undoHint, entryFlags } from './feedUndo';
import type { MatchCandidate } from '../../api/hooks/useBanking';
import { CommitInput } from '../../components/forms/CommitInput';
import { STICKY_TABLE_CARD, STICKY_THEAD } from '../../components/ui/stickyTable';

const statusColors: Record<string, string> = {
  pending: 'bg-yellow-100 text-yellow-700',
  // Staged but not yet posted — a distinct "ready to approve" treatment.
  assigned: 'bg-purple-100 text-purple-700',
  matched: 'bg-green-100 text-green-700',
  categorized: 'bg-blue-100 text-blue-700',
  excluded: 'bg-gray-100 text-gray-500',
};

// Human-facing pill labels (the raw status is a terse enum value).
const statusLabels: Record<string, string> = {
  assigned: 'Assigned',
};

// Default categorization confidence threshold (ai_config, FIX 5). Suggestions
// below this are surfaced for review rather than auto-post-eligible, so we
// flag them with an amber "Review" treatment instead of a neutral "Low".
const REVIEW_THRESHOLD = 0.5;

function ConfidenceBadge({ score }: { score: number }) {
  if (score >= 0.9) return <span className="text-xs px-1.5 py-0.5 rounded bg-green-100 text-green-700 font-medium">High</span>;
  if (score >= 0.7) return <span className="text-xs px-1.5 py-0.5 rounded bg-yellow-100 text-yellow-700 font-medium">Medium</span>;
  if (score >= REVIEW_THRESHOLD) return <span className="text-xs px-1.5 py-0.5 rounded bg-gray-100 text-gray-600 font-medium">Low</span>;
  // Below threshold — needs a human look before it's posted.
  return <span className="text-xs px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 font-medium" title="Low confidence — review before approving">Review</span>;
}

interface EditState {
  feedDate: string;
  description: string;
  memo: string;
  contactId: string;
}

type SortKey = 'feedDate' | 'name' | 'description' | 'originalDescription' | 'category' | 'status' | 'amount' | 'confidence';
type SortDir = 'asc' | 'desc';

// The "Sort by" dropdown: every server-side key the feed supports, in the
// order they read naturally. Column headers stay clickable for the ones that
// have a column; the dropdown is the only way to sort by bank description or
// confidence, which have no column of their own.
// The status values the pills above the table offer, reused by the Status
// column's filter popover so the two controls cannot drift apart.
const STATUS_FILTER_OPTIONS = [
  { value: 'pending', label: 'Pending' },
  { value: 'assigned', label: 'Assigned' },
  { value: 'categorized', label: 'Categorized' },
  { value: 'matched', label: 'Matched' },
  { value: 'excluded', label: 'Excluded' },
];

const SORT_OPTIONS: Array<{ value: SortKey; label: string }> = [
  { value: 'feedDate', label: 'Date' },
  { value: 'name', label: 'Name' },
  { value: 'originalDescription', label: 'Bank description' },
  { value: 'category', label: 'Category' },
  { value: 'amount', label: 'Amount' },
  { value: 'status', label: 'Status' },
  { value: 'confidence', label: 'Confidence' },
];
// Newest first and most confident first are what people expect; everything
// else reads A→Z / low→high.
const DESC_FIRST: ReadonlySet<SortKey> = new Set(['feedDate', 'confidence']);
const SORT_KEYS: readonly SortKey[] = ['feedDate', 'name', 'description', 'originalDescription', 'category', 'status', 'amount', 'confidence'];

// Default for the "Hide processed" toggle (see actionableOnly below).
const DEFAULT_ACTIONABLE_ONLY = true;

export function BankFeedPage() {
  const { restricted: simpleRestricted } = useSimpleMode();
  // Feed filters persist for the tab session (sessionStorage).
  const [statusFilter, setStatusFilter] = useSessionState<BankFeedStatus | ''>('vibe:bank-feed:status', '');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editState, setEditState] = useState<EditState>({ feedDate: '', description: '', memo: '', contactId: '' });
  const [catAccountId, setCatAccountId] = useState('');
  // True once the user picks the account by hand in the expanded editor. While
  // false, selecting a name is free to autofill (and re-fill on name change);
  // once the user overrides the account we never clobber their choice. A ref
  // (not state) so the async recent-account lookup reads the live value rather
  // than a stale render-time capture, and to avoid a re-render on each edit.
  const accountTouched = useRef(false);
  // Tag for the expanded single-item categorize row. Initialized from the
  // item's rule-staged suggested tag when the row is expanded, so a
  // rule-set tag is pre-selected and posts on categorize.
  const [catTagId, setCatTagId] = useState<string | null>(null);
  const [batchCatAccountId, setBatchCatAccountId] = useState('');
  const [showBatchCategorize, setShowBatchCategorize] = useState(false);
  const [search, setSearch] = useSessionState('vibe:bank-feed:search', '');
  const [startDate, setStartDate] = useSessionState('vibe:bank-feed:startDate', '');
  const [endDate, setEndDate] = useSessionState('vibe:bank-feed:endDate', '');
  const [connectionFilter, setConnectionFilter] = useSessionState('vibe:bank-feed:connection', '');
  // "Hide processed" defaults ON — the feed opens showing only the work
  // still to do (pending / assigned); un-tick to review matched,
  // categorized, or excluded rows. Session-persisted like the other filters.
  const [actionableOnly, setActionableOnly] = useSessionState('vibe:bank-feed:actionableOnly', DEFAULT_ACTIONABLE_ONLY);
  const [ruleOnly, setRuleOnly] = useSessionState('vibe:bank-feed:ruleOnly', false);
  // Deep link from Close Review ("Open in Banking"): ?from=YYYY-MM-DD&to=YYYY-MM-DD
  // opens the feed on that month's still-to-do items. Applied once, then
  // dropped from the URL so the filters stay the user's to change.
  const [searchParams, setSearchParams] = useSearchParams();
  useEffect(() => {
    const from = searchParams.get('from');
    const to = searchParams.get('to');
    const isDate = (v: string | null): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);
    if (!isDate(from) && !isDate(to)) return;
    if (isDate(from)) setStartDate(from);
    if (isDate(to)) setEndDate(to);
    setActionableOnly(true);
    const next = new URLSearchParams(searchParams);
    next.delete('from');
    next.delete('to');
    setSearchParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Sort persists for the tab session like the filters do — a chosen order
  // used to reset to newest-first on every visit. One view object feeds the
  // headers and the "Sort by" dropdown alike.
  const view = useColumnView<SortKey>('vibe:bank-feed:view', {
    sortKeys: SORT_KEYS,
    defaultSort: { col: 'feedDate', dir: 'desc' },
    defaultDir: (k) => (DESC_FIRST.has(k) ? 'desc' : 'asc'),
  });
  const sortKey: SortKey = view.sortCol || 'feedDate';
  const sortDir: SortDir = view.sortDir;
  // Row whose CATEGORY cell is showing the inline picker (click-to-edit on a
  // collapsed row). Picking stages the account at once — the same reversible
  // assign() that "Accept suggestion" uses, never a post — so there is no
  // extra Save; Approve stays the step that touches the ledger.
  const [inlineCatId, setInlineCatId] = useState<string | null>(null);
  const [matchModalFor, setMatchModalFor] = useState<string | null>(null);
  const [showExcludeConfirm, setShowExcludeConfirm] = useState(false);
  const [showApproveConfirm, setShowApproveConfirm] = useState(false);
  const [showReprocessConfirm, setShowReprocessConfirm] = useState(false);
  // Reprocess Rules on the ticked rows asks first too: an auto-confirm rule posts.
  const [showReprocessSelectedConfirm, setShowReprocessSelectedConfirm] = useState(false);
  // Reprocess Rules / Undo on rows; the voided-or-changed finder.
  const [undoTarget, setUndoTarget] = useState<BankFeedItem | null>(null);
  const [entryFilter, setEntryFilter] = useState<'' | 'voided' | 'changed'>('');
  // STATEMENT_CHECK_PAYEE_FEED — the dry-run preview awaiting confirmation.
  const [payeePreview, setPayeePreview] = useState<FeedPayeeBackfillReportDto | null>(null);

  const debouncedSearch = search;
  const debStartDate = startDate;
  const debEndDate = endDate;

  // Pagination: the page previously requested a fixed limit of 200 with
  // no next/prev, silently truncating imports larger than that.
  const PAGE_SIZE = 100;
  const [offset, setOffset] = useState(0);
  // Any filter or sort change invalidates the current offset — otherwise
  // the user sits on page 3 of a smaller/reordered set and sees nothing.
  useEffect(() => {
    setOffset(0);
  }, [statusFilter, connectionFilter, debouncedSearch, debStartDate, debEndDate, actionableOnly, ruleOnly, sortKey, sortDir, entryFilter]);

  const { data, isLoading, isError, isFetching, refetch } = useBankFeed(entryFilter ? {
    // Finder for posted lines whose entry was voided or changed: these are
    // processed rows, so the status and "Hide processed" filters stand aside.
    ...(entryFilter === 'voided' ? { entryVoided: true } : { entryChanged: true }),
    bankConnectionId: connectionFilter || undefined,
    sortBy: sortKey,
    sortDir,
    limit: PAGE_SIZE,
    offset,
  } : {
    status: statusFilter || undefined,
    bankConnectionId: connectionFilter || undefined,
    startDate: debStartDate || undefined,
    endDate: debEndDate || undefined,
    search: debouncedSearch || undefined,
    actionableOnly: actionableOnly || undefined,
    ruleOnly: ruleOnly || undefined,
    // Sort is server-side: with pagination, sorting the loaded page only
    // ordered 100 of N rows (the reported bug).
    sortBy: sortKey,
    sortDir,
    limit: PAGE_SIZE,
    offset,
  });
  const { data: connectionsData } = useBankConnections();
  // /ai/status, not /ai/admin/config: the admin config is super-admin-only,
  // so for everyone else it was refused (403) and the AI buttons never showed.
  const { data: aiStatus } = useAiStatus();
  const assign = useAssignFeedItem();
  const approve = useApproveFeedItem();
  const suggestAccount = useSuggestAccountForContact();
  const exclude = useExcludeFeedItem();
  const bulkApprove = useBulkApprove();
  const bulkAssign = useBulkAssign();
  const bulkExclude = useBulkExclude();
  const bulkUnexclude = useBulkUnexclude();
  const bulkRecleanse = useBulkRecleanse();
  const bulkReprocessRules = useBulkReprocessRules();
  const backfillPayees = useBackfillFeedCheckPayees();
  const { data: feedCounts } = useBankFeedCounts();
  const undoFeedItem = useUndoFeedItem();
  // Asks for the closing date password when Undo touches the closed period.
  const closedPeriod = useClosedPeriodPrompt('Undo');
  // Bulk Approve has its own prompt (its button reads "Approve").
  const approvePrompt = useClosedPeriodPrompt('Approve');
  const reviewAgain = useReviewFeedItemAgain();
  const toast = useToast();
  const bulkSetTag = useBulkSetTag();
  const [showBatchSetTag, setShowBatchSetTag] = useState(false);
  const [batchSetTagId, setBatchSetTagId] = useState<string | null>(null);
  const bulkSetName = useBulkSetName();
  const [showBatchSetName, setShowBatchSetName] = useState(false);
  const [batchSetName, setBatchSetName] = useState('');
  const [batchSetNameMsg, setBatchSetNameMsg] = useState('');
  // "Set Name" assigns an EXISTING contact by name (match-only). If nothing
  // matched, keep the input open and tell the user rather than silently
  // closing — otherwise it looks like the click did nothing.
  const applyBulkSetName = () => {
    const name = batchSetName.trim();
    if (!name) return;
    setBatchSetNameMsg('');
    bulkSetName.mutate(
      { feedItemIds: [...selected], name },
      {
        onSuccess: (data) => {
          const res = (data ?? {}) as { updated?: number; skipped?: number; noContactMatch?: boolean; matchedContactName?: string | null };
          if (res.noContactMatch || (res.updated ?? 0) === 0) {
            setBatchSetNameMsg(`No contact named “${name}” — create it in Contacts (or pick from the list) first.`);
            return;
          }
          setShowBatchSetName(false);
          setBatchSetName('');
          setBatchSetNameMsg('');
        },
        // The input stays open with the reason under it.
        onError: (e) => setBatchSetNameMsg(describeFeedActionError(e, 'Could not set the name.').message),
      },
    );
  };
  const aiCategorize = useAiCategorize();
  const aiBatch = useAiBatchCategorize();
  const matchFeedItem = useMatchFeedItem();
  // Match refusals the modal shows inline (it stays open so the user can
  // pick another row or line).
  const [matchError, setMatchError] = useState<{ message: string; journalLineIds: string[] | null } | null>(null);

  // Every feed action shows why the engine refused it. When the row's state
  // on the server moved on (already handled elsewhere), reload the feed.
  const onFeedError = (fallback: string) => (e: unknown) => {
    const r = describeFeedActionError(e, fallback);
    toast.error(r.message, r.detail && r.detail !== r.message ? { detail: r.detail } : undefined);
    if (r.refresh) refetch();
  };

  const aiEnabled = aiStatus?.hasCategorization === true;
  const firstLoad = isLoading && !data;

  const handleSort = (key: SortKey) => {
    view.toggleSort(key);
  };

  // Rows arrive server-sorted (sortBy/sortDir are query params) so the
  // order spans the whole dataset, not just this page.
  const items = useMemo(() => data?.data || [], [data]);

  // Selectable rows are the actionable ones: pending (assign/exclude) and
  // assigned (approve/re-assign/exclude). Posted rows aren't.
  //
  // Excluded rows ARE selectable, but only so they can be restored — the
  // exclude dialog promises that and nothing implemented it, so undoing a
  // mistaken bulk exclude used to mean direct SQL. Every other bulk action
  // ignores them, because they have no category and nothing to post.
  const isSelectable = (i: BankFeedItem) =>
    i.status === 'pending' || i.status === 'assigned' || i.status === 'excluded';

  const selectedExcluded = useMemo(
    () => items.filter((i) => selected.has(i.id) && i.status === 'excluded').map((i) => i.id),
    [items, selected],
  );

  // Selection survives bulk actions so a multi-step workflow (categorize →
  // set tag → approve) doesn't force re-checking the same rows. This prune
  // only removes ids whose row is on this page but no longer actionable
  // (posted/excluded by the last action); ids on other pages are left alone.
  // NOTE: must stay ABOVE the loading/error early returns — a hook after a
  // conditional return changes the hook order between renders (React #310).
  useEffect(() => {
    setSelected((prev) => {
      if (prev.size === 0) return prev;
      const gone = items.filter((i) => prev.has(i.id) && !isSelectable(i));
      if (gone.length === 0) return prev;
      const next = new Set(prev);
      for (const i of gone) next.delete(i.id);
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);

  // A filter change redefines what the user is looking at — rows selected
  // under the old filter may be invisible under the new one, and a bulk
  // action would silently hit them. Selection persists across ACTIONS and
  // pagination, not across a change of view.
  useEffect(() => {
    setSelected(new Set());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, search, startDate, endDate, connectionFilter, actionableOnly, ruleOnly, entryFilter]);

  if (firstLoad) return <LoadingSpinner className="py-12" />;
  if (isError) return <ErrorMessage message="Couldn't load the bank feed." onRetry={() => refetch()} />;

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  // Header checkbox works on THIS page's rows only, additively — it must
  // not silently discard ids selected on other pages (the previous
  // replace-the-set behavior did exactly that).
  const selectAllOnPage = () => {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const i of items) if (isSelectable(i)) next.add(i.id);
      return next;
    });
  };
  const deselectPage = () => {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const i of items) next.delete(i.id);
      return next;
    });
  };

  const expandItem = (item: BankFeedItem) => {
    if (expandedId === item.id) { setExpandedId(null); return; }
    setExpandedId(item.id);
    setEditState({
      feedDate: item.feedDate,
      description: item.description || '',
      // Prefill from the STAGED assignment when present (re-assigning an
      // 'assigned' row), else the feed item's memo (Plaid's raw payee text).
      memo: item.assignedMemo || item.memo || '',
      contactId: item.assignedContactId || item.suggestedContactId || '',
    });
    // Prefer the staged assignment over the AI suggestion so re-opening an
    // 'assigned' row shows what was staged.
    setCatAccountId(item.assignedAccountId || item.suggestedAccountId || '');
    setCatTagId(item.assignedTagId || item.suggestedTagId || null);
    // Fresh editor: a name selection may drive the account until the user
    // overrides it by hand.
    accountTouched.current = false;
  };

  // Selecting a name (contact) prefills the category account: the contact's
  // configured default expense account wins; otherwise fall back to the
  // most-recently-used category account for that contact (server lookup).
  // Skipped once the user has manually chosen an account for this row.
  const autofillAccountForContact = (c: ContactSelection | null) => {
    if (!c || accountTouched.current) return;
    if (c.defaultExpenseAccountId) { setCatAccountId(c.defaultExpenseAccountId); return; }
    suggestAccount.mutate(c.id, {
      onSuccess: (res) => { if (res.accountId && !accountTouched.current) setCatAccountId(res.accountId); },
    });
  };

  // Expanded-editor save action: persist the row edits, then STAGE the
  // category via assign() — no ledger post happens here (that's Approve).
  const handleAssign = async (itemId: string) => {
    try {
      await apiClient(`/banking/feed/${itemId}`, {
        method: 'PUT',
        body: JSON.stringify({
          feedDate: editState.feedDate, description: editState.description,
          memo: editState.memo, contactId: editState.contactId || undefined,
        }),
      });
    } catch (e) {
      onFeedError('Could not save the bank line.')(e);
      return;
    }
    if (catAccountId) {
      assign.mutate({
        id: itemId, accountId: catAccountId,
        contactId: editState.contactId || null, memo: editState.memo || null,
        // Explicit id or null (picker pre-seeded), never undefined.
        tagId: catTagId || null,
      }, { onSuccess: () => { setExpandedId(null); }, onError: onFeedError('Could not assign the category.') });
    } else {
      refetch();
      setExpandedId(null);
    }
  };

  // Inline category pick on a collapsed row: stage the account and carry
  // whatever contact / tag / memo the row already has (staged first, then
  // suggested) so a re-pick on an 'assigned' row never drops them.
  const stageInlineCategory = (item: BankFeedItem, accountId: string) => {
    if (!accountId) return;
    assign.mutate({
      id: item.id,
      accountId,
      contactId: item.assignedContactId || item.suggestedContactId || null,
      tagId: item.assignedTagId || item.suggestedTagId || null,
      memo: item.assignedMemo || null,
    }, { onSettled: () => setInlineCatId(null), onError: onFeedError('Could not assign the category.') });
  };

  // Per-row Approve — posts a staged ('assigned') item to the ledger.
  const handleApprove = (itemId: string) => {
    approve.mutate(itemId, { onError: onFeedError('Could not approve the bank line.') });
  };

  // Undo on a posted row: the entry is voided (or, for a match, only
  // unlinked) and the line goes back to review. The server refuses a
  // reconciled entry and a closed period; the reason is shown. For a closed
  // period with a closing date password the prompt asks for it (staff with
  // no password set are asked to confirm) and the Undo is sent again with
  // the answer. Nothing is sent for it before the user answers.
  const doUndo = () => {
    const item = undoTarget;
    setUndoTarget(null);
    if (item) undoLine(item.id);
  };
  const undoLine = (id: string, answer?: ClosedPeriodAnswer) => {
    const again = (next: ClosedPeriodAnswer) => undoLine(id, next);
    undoFeedItem.mutate(answer ? { id, ...answer } : id, {
      onSuccess: (r) => {
        const failure = r.failures?.[0];
        if (failure) {
          if (failure.code === 'TB_PERIOD_LOCKED' && closedPeriod.handle(bulkFailureError(failure), again)) return;
          toast.error(describeUndoFailure(failure));
          refetch();
          return;
        }
        const entry = r.undone?.find((u) => u.id === id)?.entry ?? r.undone?.[0]?.entry;
        toast.success(entry === 'kept'
          ? 'Unlinked. The entry was kept and the bank line is back in review.'
          : 'Undone. The entry was voided and the bank line is back in review.');
      },
      onError: (err) => {
        // A wrong closing date password: ask again. Nothing was undone.
        if (closedPeriod.handle(err, again)) return;
        onFeedError('Could not undo this bank line.')(err);
      },
    });
  };
  // Bulk Approve. A line dated in the closed period comes back refused; the
  // prompt then asks for the closing date password (staff with no password
  // set are asked to confirm) and only the refused lines are sent again with
  // the answer. The first request never carries a password or an override.
  // `keepTicked`: lines on this page the server skips (no category).
  const approveLines = (ids: string[], keepTicked: Set<string>, answer?: ClosedPeriodAnswer) => {
    bulkApprove.mutate(answer ? { feedItemIds: ids, ...answer } : ids, {
      onSuccess: (r) => {
        const failures = r.failures ?? [];
        const failedIds = new Set(failures.map((f) => f.id));
        // Posted lines leave the list, so untick them; skipped and refused
        // lines stay ticked for the next pass.
        setSelected((prev) => new Set([...prev].filter((id) => keepTicked.has(id) || failedIds.has(id))));
        const parts = [`${r.approved} approved`];
        if (r.skipped) parts.push(`${r.skipped} skipped (no category)`);
        const locked = closedPeriodFailures(failures);
        if (locked && approvePrompt.handle(bulkFailureError(locked.first), (next) => approveLines(locked.ids, keepTicked, next))) {
          // The prompt speaks for the closed-period lines; say the rest here.
          const other = failures.filter((f) => f.code !== 'TB_PERIOD_LOCKED');
          if (other.length > 0) {
            parts.push(`${other.length} failed`);
            toast.error(parts.join(' · '), { detail: describeFeedActionError(bulkFailureError(other[0]!), other[0]!.error).message });
          } else if (r.approved > 0 || r.skipped > 0) {
            toast.success(parts.join(' · '));
          }
          return;
        }
        if (r.failed) parts.push(`${r.failed} failed`);
        if (r.failed) {
          // Say why, from the first failure (e.g. a locked period or
          // a split that doesn't add up).
          const first = failures[0];
          const why = first
            ? describeFeedActionError(bulkFailureError(first), first.error).message
            : undefined;
          toast.error(parts.join(' · '), why ? { detail: why } : undefined);
        } else toast.success(parts.join(' · '));
      },
      onError: (err) => {
        // A wrong closing date password: ask again. Nothing was posted.
        if (approvePrompt.handle(err, (next) => approveLines(ids, keepTicked, next))) return;
        onFeedError('Bulk approve failed.')(err);
      },
    });
  };
  const undoingId = undoFeedItem.isPending
    ? (typeof undoFeedItem.variables === 'string' ? undoFeedItem.variables : undoFeedItem.variables?.id)
    : undefined;
  const handleReviewAgain = (itemId: string) => {
    reviewAgain.mutate(itemId, {
      onSuccess: () => toast.success('The bank line is back in review.'),
      onError: onFeedError('Could not return the bank line to review.'),
    });
  };

  // "Accept suggestion" now STAGES the AI guess as an assignment (no post),
  // consistent with the two-phase workflow. Approve is a separate step.
  const handleAcceptSuggestion = async (item: BankFeedItem) => {
    if (!item.suggestedAccountId) return;
    assign.mutate({ id: item.id, accountId: item.suggestedAccountId, contactId: item.suggestedContactId || null, tagId: item.suggestedTagId || null }, {
      onSuccess: () => {
        // Fire-and-forget AI-learning telemetry (the "accepted" signal).
        apiClient('/ai/categorize/accept', {
          method: 'POST',
          body: JSON.stringify({ feedItemId: item.id, accountId: item.suggestedAccountId, contactId: item.suggestedContactId, accepted: true, modified: false }),
        }).catch((err) => {
          // eslint-disable-next-line no-console
          console.warn('[BankFeedPage] AI-accept telemetry failed:', err);
        });
      },
      onError: onFeedError('Could not accept the suggestion.'),
    });
  };

  const handleAiBatchCategorize = () => {
    // FIX 4: categorize ALL pending-without-suggestion rows across the whole
    // dataset (server-side enumeration), not just the page currently loaded.
    // Respects the active connection filter so a scoped view scopes the run.
    aiBatch.mutate(
      { allPending: true, bankConnectionId: connectionFilter || undefined },
      { onSuccess: () => refetch() },
    );
  };

  const pendingWithoutSuggestion = items.filter((i) => i.status === 'pending' && !i.suggestedAccountId).length;
  const pendingCount = items.filter((i) => i.status === 'pending').length;
  // Rows eligible for selection/bulk actions: pending + assigned.
  const selectableCount = items.filter(isSelectable).length;
  const connections = connectionsData?.connections || [];
  // "Hide processed" only counts as an active filter when it deviates from
  // its default; Clear returns it to the default rather than switching it off.
  const hasFilters = search || startDate || endDate || connectionFilter || actionableOnly !== DEFAULT_ACTIONABLE_ONLY || ruleOnly;

  // Result toast for "Reprocess Rules" — built from the server counts so
  // the message reflects what actually happened, not what was requested.
  const showReprocessToast = (r: ReprocessRulesResultDto) => {
    if (r.matched === 0) {
      toast.info(`No rules matched — ${r.processed} pending item${r.processed === 1 ? '' : 's'} checked.`);
      return;
    }
    toast.success(
      `Rules matched ${r.matched} of ${r.processed} — ${r.autoCategorized} auto-categorized, ` +
      `${r.suggestionsUpdated} suggestion${r.suggestionsUpdated === 1 ? '' : 's'} updated.`,
    );
  };

  // STATEMENT_CHECK_PAYEE_FEED — preview first (writes nothing), then apply
  // on confirm. The apply step can create vendor contacts, which is why the
  // user sees the counts before it runs rather than after.
  const previewPayeeBackfill = () => {
    backfillPayees.mutate(
      { dryRun: true },
      {
        onSuccess: (r) => {
          if (r.matched === 0) {
            toast.info(
              r.scannedItems === 0
                ? 'No unposted check rows are missing a payee.'
                : `No statement payees matched the ${r.scannedItems} check row${r.scannedItems === 1 ? '' : 's'} missing one. Import the statement covering them first.`,
            );
            return;
          }
          setPayeePreview(r);
        },
        onError: (e) => toast.error(e instanceof Error ? e.message : 'Could not read statement payees.'),
      },
    );
  };

  const applyPayeeBackfill = () => {
    setPayeePreview(null);
    backfillPayees.mutate(
      { dryRun: false },
      {
        onSuccess: (r) => {
          const parts = [`${r.payeesApplied} payee${r.payeesApplied === 1 ? '' : 's'} filled`];
          if (r.categoriesSuggested > 0) parts.push(`${r.categoriesSuggested} categorized from history`);
          if (r.needsCategory > 0) parts.push(`${r.needsCategory} need a category`);
          if (r.contactsCreated > 0) parts.push(`${r.contactsCreated} vendor${r.contactsCreated === 1 ? '' : 's'} created`);
          toast.success(parts.join(' · '));
        },
        onError: (e) => toast.error(e instanceof Error ? e.message : 'Filling payees failed.'),
      },
    );
  };

  // Honest N for the "reprocess all pending" confirm: the server-side
  // total is only the count of what will be reprocessed when the pending
  // filter is active with no search/date narrowing (the connection filter
  // is fine — it's passed to the mutation). Otherwise skip the number.
  const allPendingCount =
    statusFilter === 'pending' && !debouncedSearch && !debStartDate && !debEndDate
      ? data?.total ?? null
      : null;

  return (
    <div>
      <ConfirmDialog
        open={showExcludeConfirm}
        title={`Exclude ${selected.size} item${selected.size > 1 ? 's' : ''}?`}
        message="Excluded items are hidden from the ledger. You can restore them later from the Excluded filter."
        confirmLabel="Exclude"
        variant="danger"
        onCancel={() => setShowExcludeConfirm(false)}
        onConfirm={() => {
          // Excluded rows leave the feed — drop exactly the acted ids so a
          // selection built on another page (if any) survives.
          const ids = [...selected];
          bulkExclude.mutate(ids, {
            onSuccess: () => setSelected((prev) => {
              const next = new Set(prev);
              for (const id of ids) next.delete(id);
              return next;
            }),
            onError: onFeedError('Could not exclude the selected lines.'),
          });
          setShowExcludeConfirm(false);
        }}
      />
      <ConfirmDialog
        open={showApproveConfirm}
        title={`Approve ${selected.size} item${selected.size > 1 ? 's' : ''}?`}
        message={bulkApproveMessage(summarizeBulkApprove(items, selected))}
        confirmLabel="Approve"
        onCancel={() => setShowApproveConfirm(false)}
        onConfirm={() => {
          setShowApproveConfirm(false);
          // Ids that will post (mirror of the server's bulk-approve
          // rule): staged assignments and pending rows with a
          // suggestion. These leave the actionable list, so uncheck
          // them; skipped/failed rows stay checked for the next pass.
          // Off-page ids are unchecked too — the server posts or skips
          // them and we can't see their status from here.
          const skippedOnPage = new Set(
            items.filter((i) => selected.has(i.id) && i.status === 'pending' && !i.suggestedAccountId).map((i) => i.id),
          );
          approveLines([...selected], skippedOnPage);
        }}
      />
      <ConfirmDialog
        open={showReprocessConfirm}
        title={allPendingCount !== null
          ? `Reprocess rules for all ${allPendingCount} pending item${allPendingCount === 1 ? '' : 's'}?`
          : 'Reprocess rules for all pending items?'}
        message="Re-runs your bank rules over the pending backlog. Matching rules refresh the suggested category; auto-confirm rules post transactions. Items no rule matches are left unchanged."
        confirmLabel="Reprocess"
        onCancel={() => setShowReprocessConfirm(false)}
        onConfirm={() => {
          setShowReprocessConfirm(false);
          bulkReprocessRules.mutate(
            { allPending: true, bankConnectionId: connectionFilter || undefined },
            { onSuccess: showReprocessToast, onError: onFeedError('Could not reprocess rules.') },
          );
        }}
      />
      <ConfirmDialog
        open={!!payeePreview}
        title={payeePreview ? `Fill ${payeePreview.matched} payee${payeePreview.matched === 1 ? '' : 's'} from statements?` : ''}
        message={payeePreview ? [
          `Matched by check number and amount against statements already on file.`,
          payeePreview.categoriesSuggested > 0
            ? `${payeePreview.categoriesSuggested} will also get a suggested category from how you coded that payee before.`
            : null,
          payeePreview.needsCategory > 0
            ? `${payeePreview.needsCategory} will get a payee but still need a category from you.`
            : null,
          payeePreview.contactsCreated > 0
            ? `${payeePreview.contactsCreated} new vendor contact${payeePreview.contactsCreated === 1 ? '' : 's'} will be created.`
            : null,
          `Nothing is posted — every row stays pending for your review.`,
        ].filter(Boolean).join(' ') : ''}
        confirmLabel="Fill payees"
        onCancel={() => setPayeePreview(null)}
        onConfirm={applyPayeeBackfill}
      />
      <ConfirmDialog
        open={undoTarget !== null}
        title={undoTarget ? undoConfirmText(undoTarget.acceptKind).title : ''}
        message={undoTarget ? undoConfirmText(undoTarget.acceptKind).message : ''}
        confirmLabel={undoTarget ? undoConfirmText(undoTarget.acceptKind).confirmLabel : 'Undo'}
        variant="danger"
        onCancel={() => setUndoTarget(null)}
        onConfirm={doUndo}
      />
      {closedPeriod.dialog}
      {approvePrompt.dialog}
      <ConfirmDialog
        open={showReprocessSelectedConfirm}
        title={`Reprocess rules for ${selected.size} selected item${selected.size === 1 ? '' : 's'}?`}
        message="Re-runs your bank rules over the selected lines. Matching rules refresh the suggested category; auto-confirm rules post transactions. Lines no rule matches are left unchanged."
        confirmLabel="Reprocess"
        onCancel={() => setShowReprocessSelectedConfirm(false)}
        onConfirm={() => {
          setShowReprocessSelectedConfirm(false);
          if (selected.size === 0) return;
          bulkReprocessRules.mutate(
            { feedItemIds: [...selected] },
            { onSuccess: showReprocessToast, onError: onFeedError('Could not reprocess rules.') },
          );
        }}
      />
      <BankConnectionErrorBanner />
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold text-gray-900">Bank Feed</h1>
          <AiBannerForTask task="categorization" />
        </div>
        <div className="flex gap-2">
          {aiEnabled && pendingWithoutSuggestion > 0 && selected.size === 0 && (
            <Button size="sm" variant="secondary" onClick={handleAiBatchCategorize} loading={aiBatch.isPending}>
              {/* The action covers every pending-without-suggestion row across
                  the dataset (not just this page), so label it "all pending"
                  rather than the page-local count. */}
              <Brain className="h-4 w-4 mr-1" /> AI Categorize (all pending)
            </Button>
          )}
          {pendingCount > 0 && selected.size === 0 && (
            <Button size="sm" variant="secondary" onClick={previewPayeeBackfill} loading={backfillPayees.isPending}>
              <ScanLine className="h-4 w-4 mr-1" /> Fill Payees from Statements
            </Button>
          )}
          {pendingCount > 0 && selected.size === 0 && (
            <Button size="sm" variant="secondary" onClick={() => setShowReprocessConfirm(true)} loading={bulkReprocessRules.isPending}>
              <Wand2 className="h-4 w-4 mr-1" /> Reprocess Rules
            </Button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-3 mb-4">
        <div className="flex gap-3 items-end flex-wrap">
          {connections.length > 0 && (
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Account</label>
              <select value={connectionFilter} onChange={(e) => setConnectionFilter(e.target.value)}
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm">
                <option value="">All Accounts</option>
                {connections.map((c) => (
                  <option key={c.id} value={c.id}>{c.accountName || c.institutionName || 'Bank Account'}{c.mask ? ` (****${c.mask})` : ''}</option>
                ))}
              </select>
            </div>
          )}
          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <label htmlFor="bank-feed-search" className="block text-xs font-medium text-gray-500 mb-1">Search</label>
            <Search aria-hidden="true" className="absolute left-3 bottom-2.5 h-4 w-4 text-gray-400" />
            <CommitInput
              id="bank-feed-search"
              placeholder="Search name, amount, memo..."
              value={search}
              onCommit={setSearch}
              className="block w-full rounded-lg border border-gray-300 pl-9 pr-3 py-2 text-sm"
            />
          </div>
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
          <div>
            <label htmlFor="bank-feed-sort" className="block text-xs font-medium text-gray-500 mb-1">Sort by</label>
            <div className="flex items-center gap-1">
              <select
                id="bank-feed-sort"
                value={sortKey}
                onChange={(e) => {
                  const key = e.target.value as SortKey;
                  view.setSort(key, DESC_FIRST.has(key) ? 'desc' : 'asc');
                }}
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
              >
                {SORT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
              <button
                type="button"
                onClick={() => view.setSort(sortKey, sortDir === 'asc' ? 'desc' : 'asc')}
                title={sortDir === 'asc' ? 'Ascending — click for descending' : 'Descending — click for ascending'}
                aria-label={sortDir === 'asc' ? 'Sort ascending; switch to descending' : 'Sort descending; switch to ascending'}
                className="rounded-lg border border-gray-300 px-2 py-2 text-sm text-gray-600 hover:bg-gray-50"
              >
                {sortDir === 'asc' ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {(['', 'pending', 'assigned', 'categorized', 'matched', 'excluded'] as const).map((s) => (
              <button key={s} onClick={() => setStatusFilter(s)}
                className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors ${statusFilter === s ? 'bg-primary-50 border-primary-300 text-primary-700' : 'border-gray-300 text-gray-600 hover:bg-gray-50'}`}>
                {s || 'All'}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-1.5 text-xs font-medium text-gray-600 cursor-pointer select-none pb-2">
            <input type="checkbox" checked={actionableOnly}
              onChange={(e) => setActionableOnly(e.target.checked)}
              className="rounded border-gray-300 text-primary-600 h-[15px] w-[15px]" />
            Hide processed
          </label>
          <label className="flex items-center gap-1.5 text-xs font-medium text-gray-600 cursor-pointer select-none pb-2">
            <input type="checkbox" checked={ruleOnly}
              onChange={(e) => setRuleOnly(e.target.checked)}
              className="rounded border-gray-300 text-primary-600 h-[15px] w-[15px]" />
            Rules
          </label>
          {hasFilters && (
            <button onClick={() => { setSearch(''); setStartDate(''); setEndDate(''); setConnectionFilter(''); setActionableOnly(DEFAULT_ACTIONABLE_ONLY); setRuleOnly(false); }}
              className="text-xs text-gray-500 hover:text-gray-700 pb-2">Clear</button>
          )}
          {isFetching && <span className="text-xs text-gray-400 pb-2.5">Loading...</span>}
        </div>
      </div>

      {/* Posted lines whose entry was voided or changed are processed rows,
          so "Hide processed" hides them. Say they exist and show them. */}
      {(entryFilter || (feedCounts?.entryVoided ?? 0) > 0 || (feedCounts?.entryChanged ?? 0) > 0) && (
        <div role="status" className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {entryFilter ? (
            <>
              <span>
                Showing bank lines whose entry was {entryFilter === 'voided' ? 'voided' : 'changed after posting'}.
                Use Review again to put a line back in review.
              </span>
              <Button size="sm" variant="secondary" onClick={() => setEntryFilter('')}>Back to the feed</Button>
            </>
          ) : (
            <>
              <span>Some posted bank lines point at an entry that was voided or changed. They need a second look.</span>
              {(feedCounts?.entryVoided ?? 0) > 0 && (
                <Button size="sm" variant="secondary" onClick={() => setEntryFilter('voided')}>
                  Show entry voided ({feedCounts!.entryVoided})
                </Button>
              )}
              {(feedCounts?.entryChanged ?? 0) > 0 && (
                <Button size="sm" variant="secondary" onClick={() => setEntryFilter('changed')}>
                  Show entry changed ({feedCounts!.entryChanged})
                </Button>
              )}
            </>
          )}
        </div>
      )}

      {/* Batch action bar */}
      {selected.size > 0 && (
        <div className="bg-primary-50 border border-primary-200 rounded-lg p-3 mb-4 flex items-center gap-3 flex-wrap">
          <span className="text-sm font-medium text-primary-800">{selected.size} selected</span>
          <div className="h-4 w-px bg-primary-200" />
          {showBatchCategorize ? (
            <div className="flex items-center gap-2">
              <div className="w-64">
                <AccountSelector value={batchCatAccountId} onChange={setBatchCatAccountId} />
              </div>
              <Button size="sm" disabled={!batchCatAccountId} loading={bulkAssign.isPending}
                onClick={() => bulkAssign.mutate(
                  { feedItemIds: [...selected], accountId: batchCatAccountId },
                  { onSuccess: () => { setShowBatchCategorize(false); setBatchCatAccountId(''); }, onError: onFeedError('Could not categorize the selected lines.') },
                )}>Apply</Button>
              <Button size="sm" variant="ghost" onClick={() => { setShowBatchCategorize(false); setBatchCatAccountId(''); }}>Cancel</Button>
            </div>
          ) : showBatchSetTag ? (
            <div className="flex items-center gap-2">
              <div className="w-56">
                <LineTagPicker value={batchSetTagId} onChange={(t) => setBatchSetTagId(t)} />
              </div>
              <Button size="sm" loading={bulkSetTag.isPending}
                onClick={() => bulkSetTag.mutate(
                  { feedItemIds: [...selected], tagId: batchSetTagId },
                  { onSuccess: (r) => {
                    setShowBatchSetTag(false); setBatchSetTagId(null);
                    const failed = r.failures?.length ?? 0;
                    if (r.updated > 0) toast.success(`Tagged ${r.updated} item${r.updated === 1 ? '' : 's'}${failed ? ` · ${failed} skipped` : ''}.`);
                    else toast.error(failed ? `Couldn’t tag ${failed} item${failed === 1 ? '' : 's'} — they may already be posted or excluded.` : 'No items tagged.');
                  }, onError: onFeedError('Could not set the tag.') },
                )}>Apply</Button>
              <Button size="sm" variant="ghost" onClick={() => { setShowBatchSetTag(false); setBatchSetTagId(null); }}>Cancel</Button>
            </div>
          ) : showBatchSetName ? (
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <BulkSetNameInput
                  value={batchSetName}
                  onChange={(v) => { setBatchSetName(v); setBatchSetNameMsg(''); }}
                  onEnter={() => applyBulkSetName()}
                />
                <Button size="sm" loading={bulkSetName.isPending} disabled={!batchSetName.trim()}
                  onClick={() => applyBulkSetName()}>Apply</Button>
                <Button size="sm" variant="ghost" onClick={() => { setShowBatchSetName(false); setBatchSetName(''); setBatchSetNameMsg(''); }}>Cancel</Button>
              </div>
              {batchSetNameMsg && (
                <span className="text-xs text-amber-700">{batchSetNameMsg}</span>
              )}
            </div>
          ) : (
            <>
              <Button size="sm" variant="secondary" onClick={() => setShowBatchCategorize(true)}>
                <FolderInput className="h-4 w-4 mr-1" /> Categorize
              </Button>
              {aiEnabled && (
                <Button size="sm" variant="secondary" onClick={() => aiBatch.mutate([...selected], { onSuccess: () => { refetch(); } })} loading={aiBatch.isPending}>
                  <Brain className="h-4 w-4 mr-1" /> AI Categorize
                </Button>
              )}
              <Button size="sm" onClick={() => setShowApproveConfirm(true)} loading={bulkApprove.isPending}>
                <CheckCheck className="h-4 w-4 mr-1" /> Approve
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => bulkRecleanse.mutate([...selected], {
                  onSuccess: (data) => {
                    // Subtle degradation warning — the re-cleanse ran, but the
                    // AI step failed and regex-only cleaning was used.
                    if ((data.cleansing?.aiFailed ?? 0) > 0) {
                      const n = data.cleansing!.aiFailed;
                      toast.info(
                        `AI cleanup unavailable — ${n} description${n === 1 ? '' : 's'} kept regex-only cleaning.`,
                        { detail: data.cleansing!.firstError },
                      );
                    }
                  },
                  onError: onFeedError('Could not re-cleanse the selected lines.'),
                })}
                loading={bulkRecleanse.isPending}
              >
                <RefreshCw className="h-4 w-4 mr-1" /> Re-cleanse
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setShowReprocessSelectedConfirm(true)}
                loading={bulkReprocessRules.isPending}
              >
                <Wand2 className="h-4 w-4 mr-1" /> Reprocess Rules
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setShowBatchSetTag(true)}>
                Set Tag…
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setShowBatchSetName(true)}>
                Set Name…
              </Button>
              <Button size="sm" variant="danger"
                onClick={() => setShowExcludeConfirm(true)}
                loading={bulkExclude.isPending}>
                <Trash2 className="h-4 w-4 mr-1" /> Exclude
              </Button>
            </>
          )}
          {/* Only appears when the selection actually contains excluded rows,
              so it never competes with the normal actions. */}
          {selectedExcluded.length > 0 && (
            <Button size="sm" variant="secondary"
              onClick={() => {
                const ids = selectedExcluded;
                bulkUnexclude.mutate(ids, {
                  onSuccess: (r) => {
                    toast.success(`Restored ${r.restored} line${r.restored === 1 ? '' : 's'} to the feed.`);
                    setSelected((prev) => {
                      const next = new Set(prev);
                      for (const id of ids) next.delete(id);
                      return next;
                    });
                  },
                  onError: onFeedError('Could not restore.'),
                });
              }}
              loading={bulkUnexclude.isPending}>
              <RotateCcw className="h-4 w-4 mr-1" /> Restore {selectedExcluded.length}
            </Button>
          )}
          <button onClick={() => setSelected(new Set())} className="text-xs text-gray-500 hover:text-gray-700 ml-auto">Clear selection</button>
        </div>
      )}

      {items.length === 0 ? (
        <div className="bg-white rounded-lg border p-12 text-center text-gray-500">
          {actionableOnly && !hasFilters && !statusFilter
            ? 'All caught up — no unprocessed bank feed items. Un-tick "Hide processed" to see everything.'
            : <>No bank feed items.{hasFilters ? ' Try adjusting your filters.' : ' Import a bank statement or connect a bank to get started.'}</>}
        </div>
      ) : (
        <div className={`bg-white rounded-lg border border-gray-200 shadow-sm ${STICKY_TABLE_CARD}`}>
          {/* TODO(mobile): Bank Feed is intentionally left as a horizontal-scroll
              table on phones for now; a md:hidden card-list fallback (like the
              Transactions list) is a future enhancement given this table's width.
              From xl up the card stops scrolling horizontally (the table fits
              with the sidebar open) so the column header can stick to the
              window just under the AppShell top bar. A sticky thead inside an
              overflow-x-auto card never sticks: the card becomes its scroll
              container and the card itself never scrolls vertically. */}
          <table className="min-w-full divide-y divide-gray-200">
            <thead className={`bg-gray-50 text-xs font-medium uppercase text-gray-500 ${STICKY_THEAD}`}>
              <tr>
                <th className="w-10 px-3 py-3">
                  {selectableCount > 0 && (() => {
                    const pageSelected = items.filter((i) => isSelectable(i) && selected.has(i.id)).length;
                    const allPage = pageSelected === selectableCount;
                    return (
                      <input type="checkbox"
                        checked={pageSelected > 0 && allPage}
                        ref={(el) => { if (el) el.indeterminate = pageSelected > 0 && !allPage; }}
                        onChange={() => (allPage ? deselectPage() : selectAllOnPage())}
                        className="rounded border-gray-300 text-primary-600 h-[15px] w-[15px]" />
                    );
                  })()}
                </th>
                <SortableTh padding="px-3 py-3" label="Date" sortKey="feedDate" sortBy={sortKey} sortDir={sortDir} onSort={handleSort} onSortDir={view.setSort} />
                <SortableTh padding="px-3 py-3" label="Name" sortKey="name" sortBy={sortKey} sortDir={sortDir} onSort={handleSort} onSortDir={view.setSort} />
                <SortableTh padding="px-3 py-3" label="Category" sortKey="category" sortBy={sortKey} sortDir={sortDir} onSort={handleSort} onSortDir={view.setSort} />
                <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase">Tag</th>
                <SortableTh padding="px-3 py-3" label="Amount" sortKey="amount" align="right" sortBy={sortKey} sortDir={sortDir} onSort={handleSort} onSortDir={view.setSort} />
                <SortableTh
                  padding="px-3 py-3" label="Status" sortKey="status"
                  sortBy={sortKey} sortDir={sortDir} onSort={handleSort} onSortDir={view.setSort}
                  filter={{
                    options: STATUS_FILTER_OPTIONS,
                    // One filter, two controls: the pills above and this
                    // popover read and write the same status.
                    selected: statusFilter ? new Set([statusFilter]) : new Set<string>(),
                    onApply: (sel) => setStatusFilter(sel.size === 1 ? ([...sel][0] as BankFeedStatus) : ''),
                    ariaLabel: 'Filter Status',
                  }}
                />
                <th className="px-3 py-3 text-center text-xs font-medium text-gray-500 uppercase">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {items.map((item) => {
                const isExpanded = expandedId === item.id;
                const amt = parseFloat(item.amount);
                return (
                  <tr key={item.id} className={isExpanded ? 'bg-primary-50/30' : 'hover:bg-gray-50'}
                    onDoubleClick={() => { if (isSelectable(item) && !isExpanded) expandItem(item); }}>
                    <td className="px-3 py-3">
                      {isSelectable(item) && (
                        <input type="checkbox" checked={selected.has(item.id)} onChange={() => toggleSelect(item.id)}
                          className="rounded border-gray-300 text-primary-600 h-[15px] w-[15px]" />
                      )}
                    </td>
                    <td className="px-3 py-3 text-sm">
                      {isExpanded ? (
                        <input type="date" value={editState.feedDate}
                          onChange={(e) => setEditState((s) => ({ ...s, feedDate: e.target.value }))}
                          className="rounded border border-gray-300 px-2 py-1 text-sm w-36" />
                      ) : (
                        <div>
                          <p className="text-gray-900 whitespace-nowrap">{item.feedDate}</p>
                          <p className="text-xs text-gray-400">{item.bankAccountName || item.institutionName || ''}</p>
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 text-sm">
                      {isExpanded ? (
                        <div className="space-y-1">
                          <input value={editState.description}
                            onChange={(e) => setEditState((s) => ({ ...s, description: e.target.value }))}
                            className="block w-full rounded border border-gray-300 px-2 py-1 text-sm" placeholder="Name" />
                          {/* What the bank actually sent, read-only, so the
                              cleaned name above can be checked against it
                              without collapsing the row. */}
                          {item.originalDescription && item.originalDescription !== editState.description && (
                            <p className="text-xs text-gray-500 break-words" title={item.originalDescription}>
                              <span className="text-gray-400">Bank description:</span> {item.originalDescription}
                            </p>
                          )}
                          <ContactSelector value={editState.contactId}
                            onChange={(v) => setEditState((s) => ({ ...s, contactId: v }))}
                            onSelect={autofillAccountForContact} />
                          {item.payeeNameOnCheck ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
                              Payee from check{item.checkNumber ? ` #${item.checkNumber}` : ''}: {item.payeeNameOnCheck}
                            </span>
                          ) : item.checkNumber ? (
                            // Check number without a check-image payee — the
                            // Plaid / OFX import case.
                            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
                              Check #{item.checkNumber}
                            </span>
                          ) : null}
                        </div>
                      ) : (
                        <div>
                          {/* NAME shows the resolved payee/vendor when one
                              exists — human-assigned first, then a rule/AI
                              suggested contact — falling back to the cleaned
                              bank descriptor. The raw memo stays on the muted
                              line below. */}
                          {(() => {
                            // A real contact match is one where the name came
                            // from a resolved contacts row (assigned = human
                            // confirmed, or a rule/AI suggested contactId) —
                            // NOT the free-text bank descriptor fallback.
                            const isContactMatch = Boolean(item.assignedContactName || item.suggestedContactName);
                            const displayName = item.assignedContactName || item.suggestedContactName || item.description;
                            return (
                              <p className="text-gray-900 font-medium flex items-center gap-1">
                                <span className="truncate">{displayName || '—'}</span>
                                {isContactMatch && (
                                  <span title="Matched contact" aria-label="Matched contact" className="inline-flex shrink-0">
                                    <Check className="h-3.5 w-3.5 text-green-600" />
                                  </span>
                                )}
                              </p>
                            );
                          })()}
                          {item.originalDescription && item.originalDescription !== (item.assignedContactName || item.suggestedContactName || item.description) && (
                            <p className="text-xs text-gray-400 truncate max-w-[300px]" title={item.originalDescription}>{item.originalDescription}</p>
                          )}
                          {item.payeeNameOnCheck ? (
                            <span className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
                              Payee from check{item.checkNumber ? ` #${item.checkNumber}` : ''}: {item.payeeNameOnCheck}
                            </span>
                          ) : item.checkNumber ? (
                            <span className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
                              Check #{item.checkNumber}
                            </span>
                          ) : null}
                          {item.suggestedAccountId && item.status === 'pending' && (
                            <p className="text-xs text-primary-600 flex items-center gap-0.5 mt-0.5">
                              <Sparkles className="h-3 w-3" />
                              {item.suggestedAccountName || 'Suggested'}
                              {item.matchType === 'rule' ? (
                                // A rule mapped this row — keep the green of a
                                // high-confidence match but label it "Rule" so
                                // the user knows a rule (not AI) set it.
                                <span className="text-xs px-1.5 py-0.5 rounded bg-green-100 text-green-700 font-medium" title="Mapped by a rule">Rule</span>
                              ) : (
                                item.confidenceScore && <ConfidenceBadge score={parseFloat(item.confidenceScore)} />
                              )}
                              {item.matchType === 'ai' && (
                                <span className="ml-1 text-[10px] px-1.5 py-0.5 rounded-full bg-primary-100 text-primary-700 font-medium" title="Categorized by AI">AI</span>
                              )}
                            </p>
                          )}
                          {hasStagedSplit(item) && (item.status === 'pending' || item.status === 'assigned') && (
                            <p role="note" className="text-xs text-amber-700 mt-0.5">
                              {STAGED_SPLIT_NOTICE}
                            </p>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 text-sm">
                      {isExpanded ? (
                        <div className="space-y-1">
                          <AccountSelector value={catAccountId}
                            onChange={(v) => { setCatAccountId(v); accountTouched.current = true; }} />
                          <LineTagPicker value={catTagId} onChange={(t) => setCatTagId(t)} className="w-full" />
                          <input value={editState.memo}
                            onChange={(e) => setEditState((s) => ({ ...s, memo: e.target.value }))}
                            className="block w-full rounded border border-gray-300 px-2 py-1 text-sm" placeholder="Memo" />
                          {item.category && (
                            <p className="text-[11px] text-gray-400">Bank category hint: {item.category}</p>
                          )}
                          <PayrollOverlapBanner feedItemId={item.id} />
                        </div>
                      ) : inlineCatId === item.id ? (
                        // Click-to-edit picker. Picking stages immediately
                        // (see stageInlineCategory); ✕ or Escape backs out.
                        <div
                          className="flex items-center gap-1"
                          onKeyDown={(e) => { if (e.key === 'Escape') setInlineCatId(null); }}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="min-w-[12rem] flex-1">
                            <AccountSelector
                              value={item.assignedAccountId || item.suggestedAccountId || ''}
                              onChange={(v) => stageInlineCategory(item, v)}
                              compact
                              autoFocus
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => setInlineCatId(null)}
                            aria-label="Cancel category edit"
                            className="p-1 rounded text-gray-400 hover:text-gray-600 hover:bg-gray-100"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : item.status === 'assigned' ? (
                        // Staged category — visually distinct from a posted
                        // ('categorized') row: a purple pill = "ready to approve".
                        // Clicking it re-opens the picker to stage a different account.
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); setInlineCatId(item.id); }}
                          title="Staged — approve to post. Click to change the category."
                          className="inline-flex items-center gap-1 rounded-full bg-purple-50 text-purple-700 px-2 py-0.5 text-xs font-medium hover:bg-purple-100"
                        >
                          <Check className="h-3 w-3" />
                          {item.assignedAccountName || 'Assigned'}
                        </button>
                      ) : item.status === 'pending' ? (
                        // Pending row: the suggestion (or a dash) is a click
                        // target that opens the picker in place.
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); setInlineCatId(item.id); }}
                          title="Click to set the category"
                          className="text-left text-gray-900 rounded px-1 -mx-1 hover:bg-gray-100 hover:text-primary-700"
                        >
                          {item.suggestedAccountName || <span className="text-gray-400">Set category…</span>}
                        </button>
                      ) : (
                        <span className="text-gray-900">{item.suggestedAccountName || '—'}</span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-sm">
                      {(() => {
                        // CATEGORIZED / MATCHED: the tag(s) actually applied on the
                        // posted transaction's journal lines. One pill when uniform,
                        // "Multiple" when the lines differ.
                        const applied = item.lineTags ?? null;
                        if (applied && applied.length > 0) {
                          if (applied.length === 1) {
                            return (
                              <span className="inline-flex items-center rounded-full bg-primary-50 text-primary-700 px-2 py-0.5 text-xs font-medium">
                                {applied[0]}
                              </span>
                            );
                          }
                          return (
                            <span title={applied.join(', ')}
                              className="inline-flex items-center rounded-full bg-primary-50 text-primary-700 px-2 py-0.5 text-xs font-medium cursor-help">
                              Multiple ({applied.length})
                            </span>
                          );
                        }
                        // ASSIGNED: the human-staged tag, awaiting approval.
                        if (item.status === 'assigned' && item.assignedTagName) {
                          return (
                            <span title="Staged tag — approve to apply"
                              className="inline-flex items-center rounded-full bg-purple-50 text-purple-700 px-2 py-0.5 text-xs font-medium">
                              {item.assignedTagName}
                            </span>
                          );
                        }
                        // PENDING: the rule-staged suggested tag, shown as a subtle
                        // outlined "suggested" pill so a rule-set tag is visible
                        // before the user categorizes.
                        if (item.status === 'pending' && item.suggestedTagName) {
                          return (
                            <span title="Suggested by a rule"
                              className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 text-amber-700 px-2 py-0.5 text-xs font-medium">
                              <Sparkles className="h-3 w-3" />
                              {item.suggestedTagName}
                            </span>
                          );
                        }
                        return <span className="text-gray-300">—</span>;
                      })()}
                    </td>
                    <td className={`px-3 py-3 text-sm text-right font-mono font-medium whitespace-nowrap ${amt > 0 ? 'text-red-600' : 'text-green-600'}`}>
                      {amt > 0 ? '-' : '+'}{formatMoney(Math.abs(amt))}
                    </td>
                    <td className="px-3 py-3 text-sm">
                      <span className={`text-xs px-2 py-0.5 rounded-full ${statusColors[item.status] || ''}`}
                        title={item.status === 'assigned' ? 'Assigned — ready to approve' : undefined}>
                        {statusLabels[item.status] || item.status}
                      </span>
                      {entryFlags(item).voided && (
                        <span className="ml-1 text-xs px-2 py-0.5 rounded-full bg-red-100 text-red-700 whitespace-nowrap"
                          title="The entry this bank line posted or matched was voided. Use Review again to categorize or match the line again.">
                          Entry voided
                        </span>
                      )}
                      {entryFlags(item).changed && !entryFlags(item).voided && (
                        <span className="ml-1 text-xs px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 whitespace-nowrap"
                          title="The entry was edited after this bank line was posted (amount or account). Use Review again if the line no longer fits it.">
                          Entry changed
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-center">
                      <div className="flex items-center justify-center gap-1">
                        {isExpanded ? (
                          <>
                            {/* Save + STAGE the category (no ledger post). */}
                            <Button size="sm" onClick={() => handleAssign(item.id)} loading={assign.isPending}>
                              <Save className="h-3.5 w-3.5 mr-1" /> {catAccountId ? 'Assign' : 'Save'}
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => setExpandedId(null)}>
                              <X className="h-3.5 w-3.5" />
                            </Button>
                          </>
                        ) : item.status === 'pending' ? (
                          <>
                            {item.suggestedAccountId && (
                              <Button size="sm" variant="secondary" onClick={() => handleAcceptSuggestion(item)} loading={assign.isPending}
                                title={hasStagedSplit(item) ? `Accept suggestion (stages it). ${STAGED_SPLIT_NOTICE}` : 'Accept suggestion (stages it)'}>
                                <Check className="h-3.5 w-3.5" />
                              </Button>
                            )}
                            <button onClick={() => expandItem(item)}
                              className="p-1.5 rounded hover:bg-gray-100 text-gray-500 hover:text-primary-600">
                              <ChevronDown className="h-4 w-4" />
                            </button>
                            {aiEnabled && !item.suggestedAccountId && (
                              <button onClick={() => aiCategorize.mutate(item.id, { onSuccess: () => refetch() })}
                                className="p-1.5 rounded hover:bg-gray-100 text-purple-500 hover:text-purple-700" title="AI Suggest">
                                <Brain className="h-4 w-4" />
                              </button>
                            )}
                            {simpleRestricted ? null : (item.matchCandidateCount ?? 0) > 0 ? (
                              // Simple Mode (D12): a restricted user categorizes only, no matching.
                              // A posted ledger transaction already matches this
                              // feed item (e.g. a check written in-system) —
                              // surface it so it's linked, not duplicated.
                              <button onClick={() => setMatchModalFor(item.id)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 whitespace-nowrap"
                                title={`${item.matchCandidateCount} existing ledger transaction${item.matchCandidateCount! > 1 ? 's' : ''} already match this amount — link instead of creating a duplicate`}>
                                <Link2 className="h-3.5 w-3.5" /> Match{item.matchCandidateCount! > 1 ? ` (${item.matchCandidateCount})` : ''}
                              </button>
                            ) : (
                              <button onClick={() => setMatchModalFor(item.id)}
                                className="p-1.5 rounded hover:bg-gray-100 text-blue-500 hover:text-blue-700" title="Find existing transaction to match">
                                <Link2 className="h-4 w-4" />
                              </button>
                            )}
                            <button onClick={() => exclude.mutate(item.id, { onError: onFeedError('Could not exclude the bank line.') })}
                              className="p-1.5 rounded hover:bg-gray-100 text-gray-400 hover:text-red-500" title="Exclude">
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        ) : item.status === 'assigned' ? (
                          <>
                            {/* Staged → post it to the ledger. */}
                            <Button size="sm" onClick={() => handleApprove(item.id)} loading={approve.isPending}>
                              <CheckCheck className="h-3.5 w-3.5 mr-1" /> Approve
                            </Button>
                            <button onClick={() => expandItem(item)}
                              className="p-1.5 rounded hover:bg-gray-100 text-gray-500 hover:text-primary-600" title="Re-assign">
                              <ChevronDown className="h-4 w-4" />
                            </button>
                            <button onClick={() => exclude.mutate(item.id, { onError: onFeedError('Could not exclude the bank line.') })}
                              className="p-1.5 rounded hover:bg-gray-100 text-gray-400 hover:text-red-500" title="Exclude">
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        ) : (item.status === 'categorized' || item.status === 'matched') && (entryFlags(item).voided || entryFlags(item).changed) ? (
                          // The entry was voided or edited after this line
                          // was posted: the line can go back to review.
                          <Button size="sm" variant="secondary" onClick={() => handleReviewAgain(item.id)}
                            loading={reviewAgain.isPending && reviewAgain.variables === item.id}
                            title="Unlink this bank line from its entry and put it back in review. The entry is not changed.">
                            <RotateCcw className="h-3.5 w-3.5 mr-1" /> Review again
                          </Button>
                        ) : (item.status === 'categorized' || item.status === 'matched') && item.acceptKind && !simpleRestricted ? (
                          // Lines posted before undo records existed have no
                          // acceptKind: void the entry, then Review again.
                          <Button size="sm" variant="ghost" onClick={() => setUndoTarget(item)}
                            loading={undoingId === item.id}
                            title={undoHint(item.acceptKind)}>
                            <RotateCcw className="h-3.5 w-3.5 mr-1" /> Undo
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <Pagination total={data?.total ?? 0} limit={PAGE_SIZE} offset={offset} onChange={setOffset} unit="items" />

      {matchModalFor && !simpleRestricted && (
        <MatchCandidatesModal
          feedItemId={matchModalFor}
          onClose={() => { setMatchModalFor(null); setMatchError(null); }}
          onMatch={(c) => {
            setMatchError(null);
            matchFeedItem.mutate(
              { id: matchModalFor, transactionId: c.id, journalLineId: c.journalLineId || undefined },
              {
                onSuccess: () => { setMatchModalFor(null); refetch(); },
                onError: (e) => {
                  const r = describeFeedActionError(e, 'Could not match the bank line.');
                  if (r.refresh) {
                    // The row or the line moved on: close and reload.
                    toast.error(r.message, r.detail && r.detail !== r.message ? { detail: r.detail } : undefined);
                    setMatchModalFor(null);
                    refetch();
                    return;
                  }
                  // Keep the modal open so another row or line can be picked.
                  setMatchError({ message: r.message, journalLineIds: lineRequiredIds(e) });
                },
              },
            );
          }}
          isPending={matchFeedItem.isPending}
          error={matchError}
        />
      )}
    </div>
  );
}

function MatchCandidatesModal({ feedItemId, onClose, onMatch, isPending, error }: {
  feedItemId: string;
  onClose: () => void;
  onMatch: (candidate: MatchCandidate) => void;
  isPending: boolean;
  /** A refusal of the last Match click, shown above the list. */
  error?: { message: string; journalLineIds: string[] | null } | null;
}) {
  const { data, isLoading, isError, refetch } = useMatchCandidates(feedItemId);
  const candidates = data?.candidates || [];
  // Candidates are one row per journal line, so one entry can appear more
  // than once (e.g. a payroll entry with net pay and taxes on the bank).
  const entryRows = new Map<string, number>();
  for (const c of candidates) entryRows.set(c.id, (entryRows.get(c.id) ?? 0) + 1);
  // After a 400 LINE_REQUIRED, the lines the engine offered.
  const offered = error?.journalLineIds && error.journalLineIds.length > 0 ? new Set(error.journalLineIds) : null;

  const typeLabel = (type: string) => {
    if (type === 'bill_payment') return 'Bill Payment';
    if (type === 'expense') return 'Check / Expense';
    if (type === 'deposit') return 'Deposit';
    if (type === 'transfer') return 'Transfer';
    // Any other type in words: journal_entry -> Journal Entry.
    return type.split('_').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg p-6 max-w-2xl w-full max-h-[80vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold">Match to Existing Transaction</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <p className="text-sm text-gray-600 mb-4">
          Same-amount transactions within ±15 days. Bill payments are listed first — match them
          to avoid creating a duplicate expense. An entry with more than one bank line is listed once per line.
        </p>
        {error && (
          <div role="alert" className="mb-4 p-2 rounded border border-red-200 bg-red-50 text-sm text-red-700">
            {error.message}
          </div>
        )}
        {isLoading ? (
          <LoadingSpinner className="py-8" />
        ) : isError ? (
          <ErrorMessage message="Couldn't load matching transactions." onRetry={() => refetch()} />
        ) : candidates.length === 0 ? (
          <p className="text-sm text-gray-500 text-center py-8">No matching transactions found.</p>
        ) : (
          <table className="min-w-full">
            <thead className="border-b">
              <tr>
                <th className="text-left text-xs font-medium text-gray-500 uppercase py-2">Type</th>
                <th className="text-left text-xs font-medium text-gray-500 uppercase py-2">Number</th>
                <th className="text-left text-xs font-medium text-gray-500 uppercase py-2">Date</th>
                <th className="text-left text-xs font-medium text-gray-500 uppercase py-2">Vendor</th>
                <th className="text-right text-xs font-medium text-gray-500 uppercase py-2">Amount</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {candidates.map((c, i) => {
                const multiLine = (entryRows.get(c.id) ?? 0) > 1;
                const dimmed = offered !== null && !offered.has(c.journalLineId);
                return (
                  <tr key={c.journalLineId || `${c.id}:${i}`} className={`border-b last:border-0 ${dimmed ? 'opacity-50' : ''}`}>
                    <td className="py-2 text-sm">
                      {typeLabel(c.txnType)}
                      {(multiLine || c.lineDescription) && (
                        <div className="text-xs text-gray-500">{c.lineDescription || 'Bank line'}</div>
                      )}
                    </td>
                    <td className="py-2 text-sm font-mono">
                      {c.checkNumber ? `#${c.checkNumber}` : c.txnNumber}
                    </td>
                    <td className="py-2 text-sm">{c.txnDate}</td>
                    <td className="py-2 text-sm">{c.contactName || '—'}</td>
                    <td className="py-2 text-sm text-right font-mono">
                      {formatMoney(c.total)}
                      {multiLine && c.amount && (
                        <div className="text-xs text-gray-500">line {formatMoney(c.amount.replace(/^-/, ''))}</div>
                      )}
                    </td>
                    <td className="py-2 text-right">
                      <Button size="sm" onClick={() => onMatch(c)} disabled={isPending || dimmed}>
                        Match
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function PayrollOverlapBanner({ feedItemId }: { feedItemId: string }) {
  const { data } = usePayrollOverlapCheck(feedItemId);
  const overlaps = data?.overlaps || [];
  if (overlaps.length === 0) return null;

  return (
    <div className="mt-1 p-2 bg-yellow-50 border border-yellow-200 rounded text-xs text-yellow-800">
      <p className="font-medium">Possible payroll overlap</p>
      {overlaps.map(o => (
        <p key={o.txnId} className="mt-0.5">
          {o.memo} on {o.date} (${o.amount})
        </p>
      ))}
      <p className="mt-1 text-yellow-600">This amount may already be covered by a payroll journal entry. Categorizing it could double-count the transaction.</p>
    </div>
  );
}
