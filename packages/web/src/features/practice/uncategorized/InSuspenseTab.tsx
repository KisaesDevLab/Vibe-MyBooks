// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Tab 2 — amounts already on the ledger, sitting in the suspense account.
// Clearing one moves EVERY suspense line on that transaction to the account
// you pick. A transaction whose suspense amount needs splitting across
// several categories has to go through the transaction editor instead, which
// is what the split badge and the row link are for.

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BellRing, CircleDot, Loader2, MailQuestion, Paperclip, Scissors, UserPen } from 'lucide-react';
import { AttachFileButton } from '../../attachments/AttachFileButton';
import { RowAttachmentsModal } from './RowAttachmentsModal';
import { formatMoney } from '../../../utils/money';
import { TableScroll } from '../../../components/ui/TableScroll';
import { Pagination } from '../../../components/ui/Pagination';
import { Button } from '../../../components/ui/Button';
import { useToast } from '../../../components/ui/Toaster';
import { AccountSelector } from '../../../components/forms/AccountSelector';
import { ContactSelector } from '../../../components/forms/ContactSelector';
import { SortableTh } from '../../../components/ui/SortableTh';
import { SelectionActionBar } from './SelectionActionBar';
import { RowCategoryCell } from './RowCategoryCell';
import { RowPayeeCell } from './RowPayeeCell';
import { RequestClientHelpModal } from './RequestClientHelpModal';
import {
  useInSuspense, useClearSuspense, useSetSuspensePayee,
  type SuspenseRow as SuspenseRowView, type SuspenseSortKey, type SortDir,
} from '../../../api/hooks/useUncategorized';
import { CommitInput } from '../../../components/forms/CommitInput';
import { clearRefusedLines, closedPeriodLines } from '../../banking/feedActionError';
import { useClosedPeriodPrompt, type ClosedPeriodAnswer } from '../../../components/ui/ClosedPeriodDialog';

/** Shown when a line is in the closed period and nobody here can open it. */
const CLOSED_PERIOD_NOT_MOVED = 'This entry is dated in the closed period, so it was not moved. Move the closing date, or ask the owner to.';
const CLOSED_PERIOD_PAYEE_NOT_SAVED = 'This entry is dated in the closed period, so the payee was not saved. Move the closing date, or ask the owner to.';

const PAGE_SIZE = 50;

/**
 * One row's unsaved picks. `accountId` is set once a category is picked;
 * `contactId` is set once the payee picker has been touched ('' = cleared),
 * and counts as dirty only when it differs from what the row already has.
 */
interface RowDraft { accountId?: string; contactId?: string }

export function InSuspenseTab() {
  const [offset, setOffset] = useState(0);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [categoryId, setCategoryId] = useState('');
  const [payeeId, setPayeeId] = useState('');
  // Server-side sort: the list paginates, so ordering the visible page alone
  // would lie. '' = the endpoint's default (newest first).
  const [sortBy, setSortBy] = useState<'' | SuspenseSortKey>('');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [viewing, setViewing] = useState<SuspenseRowView | null>(null);
  // Per-row payee + category drafts, keyed by transaction id. Nothing in a
  // draft is written until that row's Save is pressed — see RowCategoryCell.
  const [drafts, setDrafts] = useState<Record<string, RowDraft>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  // One modal, two entry points: the first ask and the reminder that follows
  // it. null = closed.
  const [asking, setAsking] = useState<'ask' | 'reminder' | null>(null);

  const toast = useToast();
  const query = useInSuspense({
    limit: PAGE_SIZE, offset, search,
    sortBy: sortBy || undefined, sortDir: sortBy ? sortDir : undefined,
  });
  const clear = useClearSuspense();
  const closedPeriod = useClosedPeriodPrompt('Move');
  const setPayee = useSetSuspensePayee();
  // Its own prompt: the button says what the answer does.
  const payeePrompt = useClosedPeriodPrompt('Set payee');

  const rows = query.data?.rows ?? [];
  const total = query.data?.total ?? 0;
  const pageIds = rows.map((r) => r.transactionId);
  const allSelected = pageIds.length > 0 && pageIds.every((id) => selected.has(id));
  const busy = clear.isPending || setPayee.isPending;

  const payeeDirty = (r: SuspenseRowView) => {
    const d = drafts[r.transactionId]?.contactId;
    return d !== undefined && d !== (r.contactId ?? '');
  };
  const anyDirty = rows.some((r) => payeeDirty(r) || !!drafts[r.transactionId]?.accountId);

  const patchDraft = (id: string, patch: RowDraft) =>
    setDrafts((d) => ({ ...d, [id]: { ...d[id], ...patch } }));
  const dropDraft = (id: string) => setDrafts((d) => {
    const next = { ...d };
    delete next[id];
    return next;
  });

  const toggle = (id: string) => setSelected((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const changePage = (next: number) => { setOffset(next); setSelected(new Set()); };
  // First click sorts ascending; a second click on the same column flips it.
  const toggleSort = (key: SuspenseSortKey) => {
    setSortDir(sortBy === key && sortDir === 'asc' ? 'desc' : 'asc');
    setSortBy(key);
    setOffset(0);
    setSelected(new Set());
  };

  // Save ONE row: the payee first (header-level, the row stays), then the
  // category through the same endpoint as the bulk action with one id — so
  // lock dates, voids and adjusting entries are refused here exactly as they
  // are there. A category refusal after the payee saved keeps only the
  // category draft: the payee is already in the books.
  const saveRow = (r: SuspenseRowView) => {
    const transactionId = r.transactionId;
    const draft = drafts[transactionId] ?? {};
    const accountId = draft.accountId;
    const wantsPayee = payeeDirty(r);
    if (!accountId && !wantsPayee) return;
    setSavingId(transactionId);

    const finish = () => setSavingId(null);

    // `answer` is set only when the closed-period prompt sends the row again.
    const saveCategory = (answer: ClosedPeriodAnswer = {}) => {
      if (!accountId) {
        toast.success('Payee saved.');
        dropDraft(transactionId);
        finish();
        return;
      }
      setSavingId(transactionId);
      clear.mutate(
        { transactionIds: [transactionId], accountId, ...answer },
        {
          onSuccess: (res) => {
            if (res.updated === 0) {
              const reason = res.skipped[0]?.reason ?? 'it could not be moved';
              // The row stays put and keeps its category draft: nothing
              // moved, so clearing the picker would just hide the problem.
              toast.error(`Not moved — ${reason}.`);
              return;
            }
            toast.success('Category saved. The entry has left suspense.');
            dropDraft(transactionId);
            setSelected((prev) => {
              const next = new Set(prev);
              next.delete(transactionId);
              return next;
            });
          },
          onError: (e) => {
            // Closed period (nothing moved): ask for the closing date password
            // or the staff confirmation, then save this row again. A wrong
            // password asks again. The category draft is kept meanwhile.
            const locked = closedPeriodLines(clearRefusedLines(e));
            if (closedPeriod.handle(locked ? locked.error : e, (next) => saveCategory(next))) return;
            toast.error(locked ? CLOSED_PERIOD_NOT_MOVED : e instanceof Error ? e.message : 'Could not save the category.');
          },
          onSettled: finish,
        },
      );
    };

    if (!wantsPayee) { saveCategory(); return; }
    // An entry dated in the closed period is skipped by the server; the
    // prompt then asks for the closing date password (staff with no password
    // set are asked to confirm) and the payee is sent again with the answer.
    // The first request never carries one. The category that follows is the
    // same entry, so it goes with the same answer and the row asks once.
    const savePayee = (answer: ClosedPeriodAnswer = {}) => {
      setSavingId(transactionId);
      setPayee.mutate(
        { transactionIds: [transactionId], contactId: draft.contactId || null, ...answer },
        {
          onSuccess: (res) => {
            if (res.updated === 0) {
              finish();
              const locked = closedPeriodLines(res.skipped);
              if (locked && payeePrompt.handle(locked.error, (next) => savePayee(next))) return;
              toast.error(locked
                ? CLOSED_PERIOD_PAYEE_NOT_SAVED
                : `Payee not saved — ${res.skipped[0]?.reason ?? 'the entry could not be changed'}.`);
              return;
            }
            // The payee is in the books; only the category (if any) is still a draft.
            patchDraft(transactionId, { contactId: undefined });
            saveCategory(answer);
          },
          onError: (e) => {
            finish();
            // A wrong password asks again; both drafts are kept meanwhile.
            if (payeePrompt.handle(e, (next) => savePayee(next))) return;
            toast.error(e instanceof Error ? e.message : 'Could not save the payee.');
          },
        },
      );
    };
    savePayee();
  };

  const applyCategory = () => {
    if (!categoryId || selected.size === 0) return;
    clearLines([...selected], categoryId);
  };
  // Toolbar "Set category". A transaction dated in the closed period is
  // skipped by the server; the prompt then asks for the closing date password
  // (staff with no password set are asked to confirm) and only the skipped
  // ones are sent again with the answer. The first request never carries a
  // password or an override. `answer` is set only by the prompt.
  const clearLines = (sent: string[], accountId: string, answer: ClosedPeriodAnswer = {}) => {
    clear.mutate(
      { transactionIds: sent, accountId, ...answer },
      {
        onSuccess: (res) => {
          const parts = [`Moved ${res.updated} transaction(s) out of suspense.`];
          const locked = closedPeriodLines(res.skipped);
          const asked = !!locked && closedPeriod.handle(locked.error, (next) => clearLines(locked.ids, accountId, next));
          // Voids, adjusting entries and (when nobody here can open it) the
          // closed period are skipped by the ledger, never forced. Say which.
          const told = asked ? res.skipped.filter((s) => s.code !== 'TB_PERIOD_LOCKED') : res.skipped;
          if (told.length > 0) {
            const reasons = [...new Set(told.map((s) => s.reason))].join(', ');
            parts.push(`${told.length} skipped (${reasons}).`);
          }
          toast.success(parts.join(' '));
          if (asked && locked) {
            // The closed-period ones stay ticked while the prompt is open.
            setSelected(new Set(locked.ids));
            return;
          }
          setSelected(new Set());
          setCategoryId('');
        },
        onError: (e) => {
          // 422: nothing moved. The closed-period ones can be sent again with
          // the answer; a wrong password (403) asks again for the same lines.
          const refused = clearRefusedLines(e);
          const locked = closedPeriodLines(refused);
          if (closedPeriod.handle(locked ? locked.error : e, (next) => clearLines(locked ? locked.ids : sent, accountId, next))) {
            // The prompt speaks for the closed-period ones; say the rest here.
            const other = (refused ?? []).filter((s) => s.code !== 'TB_PERIOD_LOCKED');
            if (other.length > 0) {
              toast.error(`${other.length} skipped (${[...new Set(other.map((s) => s.reason ?? 'not moved'))].join(', ')}).`);
            }
            if (locked) setSelected(new Set(locked.ids));
            return;
          }
          toast.error(locked ? CLOSED_PERIOD_NOT_MOVED : e instanceof Error ? e.message : 'Could not clear suspense.');
        },
      },
    );
  };

  // Toolbar "Set payee": one contact onto every ticked row. Header-level,
  // so the rows stay on this list with the new name — unlike Set category.
  const applyPayee = () => {
    if (!payeeId || selected.size === 0) return;
    setPayeeLines([...selected], payeeId);
  };
  // As clearLines above: closed-period entries are skipped by the server,
  // the prompt asks, and only those are sent again with the answer. The
  // first request never carries a password or an override.
  const setPayeeLines = (sent: string[], contactId: string, answer: ClosedPeriodAnswer = {}) => {
    setPayee.mutate(
      { transactionIds: sent, contactId, ...answer },
      {
        onSuccess: (res) => {
          const locked = closedPeriodLines(res.skipped);
          const asked = !!locked && payeePrompt.handle(locked.error, (next) => setPayeeLines(locked.ids, contactId, next));
          const told = asked ? res.skipped.filter((s) => s.code !== 'TB_PERIOD_LOCKED') : res.skipped;
          const parts: string[] = [];
          if (res.updated > 0 || !asked) parts.push(`Payee set on ${res.updated} transaction(s).`);
          if (told.length > 0) {
            const reasons = [...new Set(told.map((s) => s.reason))].join(', ');
            parts.push(`${told.length} skipped (${reasons}).`);
          }
          if (parts.length > 0) toast.success(parts.join(' '));
          if (asked && locked) {
            // The closed-period ones stay ticked while the prompt is open.
            setSelected(new Set(locked.ids));
            return;
          }
          setSelected(new Set());
          setPayeeId('');
        },
        onError: (e) => {
          // A wrong password (403) asks again for the same entries.
          if (payeePrompt.handle(e, (next) => setPayeeLines(sent, contactId, next))) return;
          toast.error(e instanceof Error ? e.message : 'Could not set the payee.');
        },
      },
    );
  };

  return (
    <div className="space-y-3">
      {closedPeriod.dialog}
      {payeePrompt.dialog}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CommitInput
          type="search"
          value={search}
          onCommit={(v) => { setSearch(v); setOffset(0); setSelected(new Set()); }}
          placeholder="Search memo, payee, or check #"
          className="w-full sm:w-72 rounded-lg border border-gray-300 px-3 py-2 text-sm"
        />
        {/* The person who knows what these were is the client. These email or
            text the portal contacts who can answer "What was this?". Notices,
            not postings, so they are not part of the selection bar. The
            reminder is separate because its wording and its default audience
            (asked, no answer since) differ from the first ask. */}
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" onClick={() => setAsking('reminder')}>
            <BellRing className="h-4 w-4 mr-1" />
            Send reminder
          </Button>
          <Button variant="secondary" onClick={() => setAsking('ask')}>
            <MailQuestion className="h-4 w-4 mr-1" />
            Ask the client for help
          </Button>
        </div>
      </div>

      {anyDirty && (
        <p className="flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <CircleDot className="h-3.5 w-3.5 shrink-0 text-amber-500" />
          A payee or category you pick is not saved until you press <strong>Save</strong> on that row.
          Saving a category posts it and removes the row from this list; a payee on its own keeps the row here.
        </p>
      )}

      <SelectionActionBar
        selectedCount={selected.size}
        totalCount={rows.length}
        allSelected={allSelected}
        disabled={busy}
        onToggleAll={() => setSelected(allSelected ? new Set() : new Set(pageIds))}
        onClearSelection={() => setSelected(new Set())}
      >
        <div className="w-64">
          <ContactSelector value={payeeId} onChange={setPayeeId} compact />
        </div>
        <Button variant="secondary" onClick={applyPayee} disabled={busy || !payeeId || selected.size === 0}>
          {setPayee.isPending ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <UserPen className="h-4 w-4 mr-1" />}
          Set payee
        </Button>
        <div className="w-72">
          <AccountSelector value={categoryId} onChange={setCategoryId} compact />
        </div>
        <Button onClick={applyCategory} disabled={busy || !categoryId || selected.size === 0}>
          {clear.isPending && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}
          Set category
        </Button>
      </SelectionActionBar>

      <TableScroll>
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
            <tr>
              <th className="w-10 px-3 py-2" />
              <SortableTh sortKey="txnDate" label="Date" sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />
              <SortableTh sortKey="checkNumber" label="Ref" sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />
              {/* The two pickers take the width the fixed columns leave;
                  Memo wraps. Percentages are hints to the auto layout, the
                  min widths keep a picker usable on a narrow screen. */}
              <SortableTh sortKey="payee" label="Payee" sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} className="w-[22%] min-w-[12rem]" />
              <SortableTh sortKey="memo" label="Memo" sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />
              <SortableTh sortKey="amount" label="In suspense" align="right" sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />
              <th className="w-[28%] min-w-[14rem] px-3 py-2">Category</th>
              <th className="px-3 py-2 text-center">Docs</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {query.isLoading && (
              <tr><td colSpan={9} className="px-3 py-8 text-center text-gray-500">Loading…</td></tr>
            )}
            {query.isError && (
              <tr><td colSpan={9} className="px-3 py-8 text-center text-red-600">
                Could not load suspense. <button className="underline" onClick={() => query.refetch()}>Retry</button>
              </td></tr>
            )}
            {!query.isLoading && !query.isError && rows.length === 0 && (
              <tr><td colSpan={9} className="px-3 py-8 text-center text-gray-500">
                Suspense is empty. Nothing on the ledger is unclassified.
              </td></tr>
            )}
            {rows.map((r) => (
              <tr key={r.transactionId} className={selected.has(r.transactionId) ? 'bg-indigo-50' : undefined}>
                <td className="px-3 py-2">
                  <input
                    type="checkbox"
                    checked={selected.has(r.transactionId)}
                    onChange={() => toggle(r.transactionId)}
                    aria-label={`Select ${r.memo ?? 'transaction'}`}
                  />
                </td>
                <td className="px-3 py-2 whitespace-nowrap text-gray-600">{r.txnDate}</td>
                <td className="px-3 py-2 whitespace-nowrap tabular-nums text-gray-600">
                  {r.checkNumber ?? r.txnNumber ?? '—'}
                </td>
                {/* No linked contact is common on feed postings; the payee read
                    off the check image is shown under the picker as the
                    next-best name. Picking a contact with a default expense
                    account prefills an empty Category draft. */}
                <td className="px-3 py-2">
                  <RowPayeeCell
                    value={drafts[r.transactionId]?.contactId ?? r.contactId ?? ''}
                    onChange={(next) => patchDraft(r.transactionId, { contactId: next })}
                    onSelect={(c) => {
                      if (c?.defaultExpenseAccountId && !drafts[r.transactionId]?.accountId) {
                        patchDraft(r.transactionId, { accountId: c.defaultExpenseAccountId });
                      }
                    }}
                    checkPayee={r.payeeNameOnCheck}
                  />
                </td>
                <td className="px-3 py-2 text-gray-700">
                  {/* The memo reads cleanly; the bank's own wording is what
                      identifies a payment. Hover rather than a second line,
                      which would double the height of every row. */}
                  <span
                    title={r.bankDescription ? `On the statement: ${r.bankDescription}` : undefined}
                    className={r.bankDescription ? 'decoration-dotted underline-offset-4 hover:underline' : undefined}
                  >
                    {r.memo ?? '—'}
                  </span>
                  {r.isSplit && (
                    <span
                      className="ml-2 inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-800"
                      title="This entry is split. Setting a category here sends every suspense line on it to the same account."
                    >
                      <Scissors className="h-3 w-3" />
                      Split
                    </span>
                  )}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">{formatMoney(r.amount)}</td>
                <td className="px-3 py-2">
                  <RowCategoryCell
                    value={drafts[r.transactionId]?.accountId ?? ''}
                    onChange={(next) => patchDraft(r.transactionId, { accountId: next })}
                    onSave={() => saveRow(r)}
                    saving={savingId === r.transactionId}
                    disabled={busy && savingId !== r.transactionId}
                    payeeDirty={payeeDirty(r)}
                  />
                </td>
                <td className="px-3 py-2">
                  <div className="flex items-center justify-center gap-1">
                    {r.attachmentCount > 0 ? (
                      <button
                        type="button"
                        onClick={() => setViewing(r)}
                        title={`${r.attachmentCount} file(s) attached — click to view`}
                        className="inline-flex items-center gap-1 rounded border border-primary-200 bg-primary-50 px-1.5 py-1 text-xs font-medium text-primary-700 hover:bg-primary-100"
                      >
                        <Paperclip className="h-3.5 w-3.5" />
                        <span className="tabular-nums">{r.attachmentCount}</span>
                      </button>
                    ) : (
                      <AttachFileButton
                        attachableType={r.attachableType}
                        attachableId={r.transactionId}
                        invalidateKeys={[['uncategorized']]}
                        compact
                      />
                    )}
                  </div>
                </td>
                <td className="px-3 py-2 text-right">
                  <Link
                    to={`/transactions/${r.transactionId}`}
                    className="text-xs text-primary-700 underline"
                  >
                    Open
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableScroll>

      <Pagination total={total} limit={PAGE_SIZE} offset={offset} onChange={changePage} unit="transactions" />

      <RequestClientHelpModal
        open={asking !== null}
        mode={asking ?? 'ask'}
        onClose={() => setAsking(null)}
      />

      <RowAttachmentsModal
        open={viewing !== null}
        title={viewing?.memo || viewing?.contactName || 'Transaction'}
        subtitle={viewing ? `${viewing.txnDate} · ${formatMoney(viewing.amount)} in suspense` : undefined}
        attachableType={viewing?.attachableType ?? ''}
        attachableId={viewing?.transactionId ?? ''}
        secondary={viewing?.bankFeedItemId
          ? {
              label: 'Attached to the bank line before it posted',
              attachableType: 'bank_feed_items',
              attachableId: viewing.bankFeedItemId,
            }
          : null}
        onClose={() => setViewing(null)}
      />
    </div>
  );
}
