// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type ClipboardEvent, type KeyboardEvent } from 'react';
import { useValidateBatch, useSaveBatch, useParseCsv, useSuggestAccountForContact } from '../../api/hooks/useBatch';
import { AccountSelector } from '../../components/forms/AccountSelector';
import { NumericInput } from '../../components/forms/NumericInput';
import { ContactSelector, type ContactSelection } from '../../components/forms/ContactSelector';
import { LineTagPicker } from '../../components/forms/SplitRowV2/LineTagPicker';
import { Button } from '../../components/ui/Button';
import { useAccounts } from '../../api/hooks/useAccounts';
import { useContacts } from '../../api/hooks/useContacts';
import { Check, X as XIcon, AlertTriangle, Upload, Trash2, CheckCircle, Columns } from 'lucide-react';
import { dateShortcut } from '../../utils/date';

import { formatMoney } from '../../utils/money';
import { isApiError } from '../../api/client';
import { useClosedPeriodPrompt, type ClosedPeriodAnswer } from '../../components/ui/ClosedPeriodDialog';
import { newIdempotencyKey } from '../../utils/idempotencyKey';
import {
  buildBatchPayload, dropSavedRows, hasContent, isGroupedBatchType, partialSaveOf, rowErrorsOf, rowRanges,
  type GridRow, type GridStringField,
} from './batchPayload';
// The string-valued fields are the ones the grid cells edit directly via
// CSV paste / keyed updates. `status` / `errors` hold the server-supplied
// validation result and are never written by a cell callback. The row types
// and the request builders live in batchPayload.ts.
const txnTypes = [
  { value: 'expense', label: 'Expenses / Checks', needsAccount: true },
  { value: 'deposit', label: 'Deposits', needsAccount: true },
  { value: 'credit_card_charge', label: 'Credit Card Charges', needsAccount: true },
  { value: 'credit_card_credit', label: 'Credit Card Credits', needsAccount: true },
  { value: 'invoice', label: 'Invoices', needsAccount: false },
  { value: 'bill', label: 'Bills', needsAccount: false },
  { value: 'credit_memo', label: 'Credit Memos', needsAccount: false },
  { value: 'journal_entry', label: 'Journal Entries', needsAccount: false },
  { value: 'customer_payment', label: 'Customer Payments', needsAccount: true },
];

const columnsByType: Record<string, Array<{ key: GridStringField; label: string; required?: boolean; width: string }>> = {
  expense: [
    { key: 'date', label: 'Date', required: true, width: 'w-40' },
    { key: 'refNo', label: 'Ref No.', width: 'w-28' },
    { key: 'contactName', label: 'Payee', width: 'w-56' },
    { key: 'accountName', label: 'Account', required: true, width: 'w-56' },
    { key: 'memo', label: 'Memo', width: 'w-56' },
    { key: 'amount', label: 'Amount', required: true, width: 'w-32' },
  ],
  deposit: [
    { key: 'date', label: 'Date', required: true, width: 'w-40' },
    { key: 'refNo', label: 'Ref No.', width: 'w-28' },
    { key: 'contactName', label: 'Received From', width: 'w-56' },
    { key: 'accountName', label: 'Account', required: true, width: 'w-56' },
    { key: 'memo', label: 'Memo', width: 'w-56' },
    { key: 'amount', label: 'Amount', required: true, width: 'w-32' },
  ],
  credit_card_charge: [
    { key: 'date', label: 'Date', required: true, width: 'w-40' },
    { key: 'contactName', label: 'Payee', width: 'w-56' },
    { key: 'accountName', label: 'Account', required: true, width: 'w-56' },
    { key: 'memo', label: 'Memo', width: 'w-56' },
    { key: 'amount', label: 'Amount', required: true, width: 'w-32' },
  ],
  credit_card_credit: [
    { key: 'date', label: 'Date', required: true, width: 'w-40' },
    { key: 'contactName', label: 'Payee', width: 'w-56' },
    { key: 'accountName', label: 'Account', required: true, width: 'w-56' },
    { key: 'memo', label: 'Memo', width: 'w-56' },
    { key: 'amount', label: 'Amount', required: true, width: 'w-32' },
  ],
  invoice: [
    { key: 'date', label: 'Date', required: true, width: 'w-40' },
    { key: 'invoiceNo', label: 'Invoice No.', width: 'w-28' },
    { key: 'contactName', label: 'Customer', required: true, width: 'w-56' },
    { key: 'dueDate', label: 'Due Date', width: 'w-40' },
    { key: 'accountName', label: 'Account', required: true, width: 'w-56' },
    { key: 'description', label: 'Description', width: 'w-56' },
    { key: 'amount', label: 'Amount', required: true, width: 'w-32' },
  ],
  bill: [
    { key: 'date', label: 'Bill Date', required: true, width: 'w-40' },
    { key: 'invoiceNo', label: 'Vendor Inv #', width: 'w-28' },
    { key: 'contactName', label: 'Vendor', required: true, width: 'w-56' },
    { key: 'dueDate', label: 'Due Date', width: 'w-40' },
    { key: 'accountName', label: 'Expense Account', required: true, width: 'w-56' },
    { key: 'description', label: 'Description', width: 'w-56' },
    { key: 'amount', label: 'Amount', required: true, width: 'w-32' },
  ],
  credit_memo: [
    { key: 'date', label: 'Date', required: true, width: 'w-40' },
    { key: 'contactName', label: 'Customer', required: true, width: 'w-56' },
    { key: 'accountName', label: 'Account', required: true, width: 'w-56' },
    { key: 'description', label: 'Description', width: 'w-56' },
    { key: 'amount', label: 'Amount', required: true, width: 'w-32' },
  ],
  journal_entry: [
    { key: 'date', label: 'Date', required: true, width: 'w-40' },
    { key: 'refNo', label: 'Ref No.', width: 'w-28' },
    { key: 'accountName', label: 'Account', required: true, width: 'w-56' },
    { key: 'contactName', label: 'Name', width: 'w-56' },
    { key: 'memo', label: 'Memo', width: 'w-56' },
    { key: 'debit', label: 'Debit', width: 'w-32' },
    { key: 'credit', label: 'Credit', width: 'w-32' },
  ],
  customer_payment: [
    { key: 'date', label: 'Date', required: true, width: 'w-40' },
    { key: 'contactName', label: 'Customer', required: true, width: 'w-56' },
    { key: 'invoiceNo', label: 'Invoice No.', width: 'w-28' },
    { key: 'amount', label: 'Amount', required: true, width: 'w-32' },
    { key: 'refNo', label: 'Ref No.', width: 'w-28' },
    { key: 'memo', label: 'Memo', width: 'w-56' },
  ],
};

// One control size for every grid cell — the same 38px (text-sm / py-2 /
// rounded-lg / gray-300) the shared account, contact and tag pickers use,
// so typed cells and dropdowns line up across the row.
const GRID_INPUT = 'block w-full h-[38px] px-2 py-2 text-sm rounded-lg border focus:outline-none focus:ring-1 focus:ring-primary-500 focus:border-primary-500';
// Error styling for cells whose control is a shared picker (they don't take
// a border class), applied to the control from the wrapping cell.
const PICKER_ERROR = '[&_input]:border-red-400 [&_input]:bg-red-50 [&_button]:border-red-400 [&_button]:bg-red-50';

// The date on the nearest row above that has one ('' when none).
function previousDate(rows: GridRow[], rowIdx: number): string {
  for (let i = rowIdx - 1; i >= 0; i--) if (rows[i]?.date) return rows[i]!.date;
  return '';
}

function emptyRow(n: number): GridRow {
  return { rowNumber: n, date: '', refNo: '', contactName: '', contactId: '', accountName: '', accountId: '', memo: '', amount: '', debit: '', credit: '', description: '', dueDate: '', invoiceNo: '', tagId: '' };
}

// Build-plan Phase 8 — per-user column-visibility prefs. Persisted to
// localStorage so every subsequent session honors the same choice.
// Two independent toggles: Memo (which is in the base column layout
// for most txn types) and Tag (appended as an extra column regardless
// of txn type).
interface BatchColumnPrefs {
  showMemo: boolean;
  showTag: boolean;
}

const BATCH_COLUMN_PREFS_KEY = 'vb_batchEntryColumns_v1';

function loadBatchColumnPrefs(): BatchColumnPrefs {
  const defaults: BatchColumnPrefs = { showMemo: true, showTag: false };
  try {
    const raw = window.localStorage.getItem(BATCH_COLUMN_PREFS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<BatchColumnPrefs>;
    return { ...defaults, ...parsed };
  } catch {
    return defaults;
  }
}

function saveBatchColumnPrefs(prefs: BatchColumnPrefs) {
  try { window.localStorage.setItem(BATCH_COLUMN_PREFS_KEY, JSON.stringify(prefs)); } catch { /* quota / privacy mode */ }
}

export function BatchEntryPage() {
  const [txnType, setTxnType] = useState('expense');
  const [contextAccountId, setContextAccountId] = useState('');
  const [autoCreateContacts, setAutoCreateContacts] = useState(true);
  const [rows, setRows] = useState<GridRow[]>(() => Array.from({ length: 10 }, (_, i) => emptyRow(i + 1)));
  const [showResult, setShowResult] = useState<{ savedCount: number; createdContacts: Array<{ displayName: string }> } | null>(null);
  // What a save that stopped part way left behind (single-type shape only).
  const [partialNotice, setPartialNotice] = useState<string | null>(null);
  const closedPeriod = useClosedPeriodPrompt('Save All');
  // One Idempotency-Key per grouped request: kept only while a request with
  // the same body got no answer (a dropped connection), so the retry cannot
  // post the batch twice.
  const idemRef = useRef<{ body: string; key: string } | null>(null);

  const validateBatch = useValidateBatch();
  const saveBatch = useSaveBatch();
  const parseCsv = useParseCsv();
  const suggestAccount = useSuggestAccountForContact();

  // Lookup maps for resolving IDs to names
  const { data: accountsData } = useAccounts({ isActive: true, limit: 500, offset: 0 });
  const { data: contactsData } = useContacts({ isActive: true, limit: 500, offset: 0 });
  const accountNameMap = new Map((accountsData?.data || []).map((a) => [a.id, a.name]));
  const contactNameMap = new Map((contactsData?.data || []).map((c) => [c.id, c.displayName]));

  // Per-user column-visibility state — loaded once from localStorage
  // and flushed on every change. The derived `columns` list filters
  // the base layout by `showMemo` and appends a Tag column when
  // `showTag` is on.
  const [columnPrefs, setColumnPrefs] = useState<BatchColumnPrefs>(() => loadBatchColumnPrefs());
  const [columnMenuOpen, setColumnMenuOpen] = useState(false);
  const columnMenuRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => { saveBatchColumnPrefs(columnPrefs); }, [columnPrefs]);
  useEffect(() => {
    if (!columnMenuOpen) return;
    const onClick = (e: MouseEvent) => {
      if (columnMenuRef.current && !columnMenuRef.current.contains(e.target as Node)) setColumnMenuOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [columnMenuOpen]);

  const baseColumns = columnsByType[txnType] || columnsByType['expense']!;
  const columns = useMemo(() => {
    let cols = baseColumns;
    if (!columnPrefs.showMemo) cols = cols.filter((c) => c.key !== 'memo');
    if (columnPrefs.showTag)   cols = [...cols, { key: 'tagId' as GridStringField, label: 'Tag', width: 'w-44' }];
    return cols;
  }, [baseColumns, columnPrefs]);
  const needsAccount = txnTypes.find((t) => t.value === txnType)?.needsAccount || false;
  const missingContextAccount = needsAccount && !contextAccountId;
  const contextAccountLabel =
    txnType === 'credit_card_charge' || txnType === 'credit_card_credit' ? 'Credit card account'
    : txnType === 'deposit' || txnType === 'customer_payment' ? 'Deposit to account'
    : 'Bank account (paid from)';

  // ─── Spreadsheet-style keyboard navigation ───
  // Every editable cell is stamped with a `data-cell="{row}-{col}"`
  // coordinate; navigation focuses cells by querying the grid for that
  // coordinate. This works uniformly across plain inputs and the
  // portal-rendered account/contact dropdowns.
  const gridRef = useRef<HTMLDivElement>(null);

  const focusCell = useCallback((r: number, c: number): boolean => {
    const el = gridRef.current?.querySelector<HTMLElement>(`[data-cell="${r}-${c}"]`);
    if (!el) return false;
    el.focus();
    // Select existing text so the next keystroke overwrites, Excel-style.
    if (el instanceof HTMLInputElement && el.type === 'text') { try { el.select(); } catch { /* noop */ } }
    return true;
  }, []);

  // `next`/`prev` walk cell-to-cell wrapping across rows and skipping any
  // column with no focusable element (e.g. the Tag picker); `up`/`down`
  // move within the same column. Focus is deferred a frame so it lands
  // after any selection re-render / row auto-extend has committed.
  const moveFocus = useCallback((r: number, c: number, dir: 'next' | 'prev' | 'up' | 'down') => {
    const colCount = columns.length;
    const candidates: Array<[number, number]> = [];
    if (dir === 'next' || dir === 'prev') {
      const step = dir === 'next' ? 1 : -1;
      let nr = r, nc = c;
      for (let i = 0; i < colCount * 2 + 2; i++) {
        nc += step;
        if (nc >= colCount) { nc = 0; nr += 1; }
        else if (nc < 0) { nc = colCount - 1; nr -= 1; }
        if (nr < 0) break;
        candidates.push([nr, nc]);
      }
    } else {
      const nr = dir === 'down' ? r + 1 : r - 1;
      if (nr >= 0) candidates.push([nr, c]);
    }
    requestAnimationFrame(() => {
      for (const [tr, tc] of candidates) if (focusCell(tr, tc)) return;
    });
  }, [columns.length, focusCell]);

  // Key handler for plain <input> cells. Enter and Tab advance across
  // the row (wrapping to the next row); Arrow up/down move by column.
  // Arrow keys are left to the native control on date cells so their
  // segment steppers still work.
  const handleCellKey = (e: KeyboardEvent<HTMLInputElement>, r: number, c: number, isDate: boolean) => {
    if (e.key === 'Enter') { e.preventDefault(); moveFocus(r, c, 'next'); }
    else if (e.key === 'Tab') { e.preventDefault(); moveFocus(r, c, e.shiftKey ? 'prev' : 'next'); }
    else if (!isDate && e.key === 'ArrowDown') { e.preventDefault(); moveFocus(r, c, 'down'); }
    else if (!isDate && e.key === 'ArrowUp') { e.preventDefault(); moveFocus(r, c, 'up'); }
  };

  const updateCell = (rowIdx: number, key: keyof GridRow, value: string) => {
    setRows((prev) => {
      const next = [...prev];
      next[rowIdx] = { ...next[rowIdx]!, [key]: value };
      // Starting a row without a date: take the previous row's date.
      if (key !== 'date' && value && !next[rowIdx]!.date) {
        const inherited = previousDate(next, rowIdx);
        if (inherited) next[rowIdx] = { ...next[rowIdx]!, date: inherited };
      }
      // Auto-extend when any field on the last row gets a value
      if (rowIdx >= next.length - 1 && value) {
        next.push(emptyRow(next.length + 1));
      }
      return next;
    });
  };

  // Entering an empty Date cell defaults it to the previous row's date
  // (typed-over like any cell). No auto-extend: tabbing through blank rows
  // must not grow the grid, and a date-only row counts as empty anyway.
  const defaultDateFromPrevious = (rowIdx: number) => {
    setRows((prev) => {
      const r = prev[rowIdx];
      if (!r || r.date) return prev;
      const inherited = previousDate(prev, rowIdx);
      if (!inherited) return prev;
      const next = [...prev];
      next[rowIdx] = { ...r, date: inherited };
      return next;
    });
  };

  // Prefill the Account cell when a contact is picked, without ever
  // clobbering an account the user already chose. The contact's
  // configured default expense account fills instantly; otherwise we
  // ask the server for the most-recently-used category account for that
  // contact and fill it if the cell is still empty when it returns.
  const fillAccountIfEmpty = (rowIdx: number, accountId: string) => {
    setRows((prev) => {
      const r = prev[rowIdx];
      if (!r || r.accountId) return prev;
      const next = [...prev];
      next[rowIdx] = { ...r, accountId };
      return next;
    });
  };

  const autofillAccountForContact = (rowIdx: number, c: ContactSelection | null) => {
    if (!c) return;
    if (rows[rowIdx]?.accountId) return; // never override a user's choice
    if (c.defaultExpenseAccountId) {
      fillAccountIfEmpty(rowIdx, c.defaultExpenseAccountId);
      return;
    }
    suggestAccount.mutate(c.id, {
      onSuccess: (res) => { if (res.accountId) fillAccountIfEmpty(rowIdx, res.accountId); },
    });
  };

  const addRows = (count: number) => {
    setRows((prev) => {
      const start = prev.length + 1;
      const newRows = Array.from({ length: count }, (_, i) => emptyRow(start + i));
      return [...prev, ...newRows];
    });
  };

  const deleteRow = (idx: number) => {
    setRows((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      return next.length === 0 ? [emptyRow(1)] : next.map((r, i) => ({ ...r, rowNumber: i + 1 }));
    });
  };

  const handlePaste = useCallback((e: ClipboardEvent) => {
    const text = e.clipboardData.getData('text/plain');
    if (!text.includes('\t') && !text.includes('\n')) return; // Single cell paste, let default handle it

    e.preventDefault();
    const pastedRows = text.split('\n').filter((l) => l.trim()).map((line) => line.split('\t'));

    setRows((prev) => {
      const next = [...prev];
      for (let i = 0; i < pastedRows.length; i++) {
        const cols = pastedRows[i]!;
        const rowIdx = i;
        if (rowIdx >= next.length) next.push(emptyRow(next.length + 1));
        const row = next[rowIdx]!;

        columns.forEach((col, ci) => {
          if (cols[ci] !== undefined) {
            row[col.key] = cols[ci]!.trim();
          }
        });
      }
      next.push(emptyRow(next.length + 1)); // ensure blank at end
      return next;
    });
  }, [columns]);

  // Expenses, deposits, card rows and journal entries are saved all or
  // nothing (the server's grouped shape); invoices, bills, credit memos and
  // customer payments are saved row by row.
  const grouped = isGroupedBatchType(txnType);
  const names = { contactNames: contactNameMap, accountNames: accountNameMap };

  const markRows = (results: Array<{ rowNumber: number; status?: 'valid' | 'invalid' | 'warning'; errors: Array<{ field: string; message: string }> }>) => {
    setRows((prev) => prev.map((row) => {
      const vr = results.find((r) => r.rowNumber === row.rowNumber);
      if (!vr) return row;
      return { ...row, status: vr.status ?? (vr.errors.length > 0 ? 'invalid' : row.status), errors: vr.errors };
    }));
  };

  const runValidate = (sourceRows: GridRow[]) => {
    if (sourceRows.filter(hasContent).length === 0) return;
    validateBatch.mutate(buildBatchPayload({ txnType, contextAccountId, rows: sourceRows, names }), {
      onSuccess: (result) => markRows(result.rows),
    });
  };
  const handleValidate = () => runValidate(rows);

  const runSave = (sourceRows: GridRow[], answer?: ClosedPeriodAnswer) => {
    const payload = buildBatchPayload({
      txnType, contextAccountId, rows: sourceRows, names, autoCreateContacts, closedPeriod: answer,
    });
    let idempotencyKey: string | undefined;
    if (grouped) {
      const body = JSON.stringify(payload);
      if (idemRef.current?.body !== body) idemRef.current = { body, key: newIdempotencyKey() };
      idempotencyKey = idemRef.current.key;
    }
    saveBatch.mutate({ payload, idempotencyKey }, {
      onSuccess: (result) => { idemRef.current = null; setPartialNotice(null); setShowResult(result); },
      onError: (err) => {
        // The server answered: the next attempt is a new request.
        if (isApiError(err)) idemRef.current = null;
        let current = sourceRows;
        // Row-by-row types: rows before the refused one are already in the
        // books. Take them out of the grid so Save All cannot post them twice.
        const partial = isApiError(err) ? partialSaveOf(err.details) : null;
        if (partial) {
          const kept = dropSavedRows(sourceRows, partial);
          current = kept.rows.length > 0 ? kept.rows : [emptyRow(1)];
          setRows(current);
          const n = partial.savedRowNumbers.length;
          setPartialNotice(
            `${n === 1 ? 'Row' : 'Rows'} ${rowRanges(partial.savedRowNumbers)} ${n === 1 ? 'was' : 'were'} saved and removed from the grid. `
            + (kept.failedRowNow ? `The row that was refused is now row ${kept.failedRowNow}. ` : '')
            + 'The rows still in the grid are not saved. Fix the problem below, then choose Save All again.',
          );
        }
        // A closed-period question: ask, then save what is left with the answer.
        if (closedPeriod.handle(err, (a) => runSave(current, a))) return;
        // Row errors the refusal carries are marked at once; otherwise
        // re-run validation so the offending rows / cells are marked.
        const rowErrors = isApiError(err) ? rowErrorsOf(err.details) : [];
        if (rowErrors.length > 0 && !partial) markRows(rowErrors);
        else runValidate(current);
      },
    });
  };
  const handleSave = () => { setPartialNotice(null); runSave(rows); };

  const handleCsvImport = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    parseCsv.mutate({ file, txnType }, {
      onSuccess: (result) => {
        const imported = result.rows.map((r, i) => ({
          ...emptyRow(i + 1),
          date: r.date || '',
          refNo: r.refNo || '',
          contactName: r.contactName || '',
          accountName: r.accountName || '',
          memo: r.memo || '',
          amount: String(r.amount || ''),
          debit: String(r.debit || ''),
          credit: String(r.credit || ''),
          description: r.description || '',
          // Due Date and Invoice No. columns of the file were dropped here.
          dueDate: r.dueDate || '',
          invoiceNo: r.invoiceNo || '',
        }));
        imported.push(emptyRow(imported.length + 1));
        setRows(imported);
      },
    });
  };

  const filledRows = rows.filter(hasContent);
  const validCount = filledRows.filter((r) => r.status === 'valid' || r.status === 'warning').length;
  const invalidRows = filledRows.filter((r) => r.status === 'invalid' && (r.errors || []).length > 0);
  const invalidCount = filledRows.filter((r) => r.status === 'invalid').length;
  const batchTotal = filledRows.reduce((s, r) => s + (parseFloat(r.amount) || 0), 0);
  const isJE = txnType === 'journal_entry';
  const totalDebits = isJE ? filledRows.reduce((s, r) => s + (parseFloat(r.debit) || 0), 0) : 0;
  const totalCredits = isJE ? filledRows.reduce((s, r) => s + (parseFloat(r.credit) || 0), 0) : 0;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-gray-900">Batch Entry</h1>

      {/* Toolbar */}
      <div className="bg-white rounded-lg border border-gray-200 p-4 flex items-end gap-4 flex-wrap">
        <div>
          <label htmlFor="batch-txn-type" className="block text-xs font-medium text-gray-600 mb-1">Transaction type</label>
          <select id="batch-txn-type" value={txnType} onChange={(e) => { setTxnType(e.target.value); setPartialNotice(null); setRows(Array.from({ length: 10 }, (_, i) => emptyRow(i + 1))); }}
            className="block h-[38px] w-56 rounded-lg border border-gray-300 px-3 py-2 text-sm">
            {txnTypes.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </div>

        {needsAccount && (
          <div className="w-72">
            <span className="block text-xs font-medium text-gray-600 mb-1">
              {contextAccountLabel}<span className="text-red-400 ml-0.5">*</span>
            </span>
            <AccountSelector value={contextAccountId} onChange={setContextAccountId}
              label="" accountTypeFilter={['asset', 'liability']} required />
          </div>
        )}

        <span className="text-xs text-gray-500 pb-2.5">
          {filledRows.length} rows
          {validCount > 0 && <span className="text-green-600 ml-1">— {validCount} valid</span>}
          {invalidCount > 0 && <span className="text-red-600 ml-1">, {invalidCount} errors</span>}
        </span>

        <div className="ml-auto flex items-center gap-2">
          <label className="flex items-center gap-1.5 text-sm text-gray-600 mr-1">
            <input type="checkbox" checked={autoCreateContacts} onChange={(e) => setAutoCreateContacts(e.target.checked)} className="rounded" />
            Auto-add contacts
          </label>

          <label className="cursor-pointer">
            <input type="file" accept=".csv,.tsv,.txt" onChange={handleCsvImport} className="hidden" />
            <span className="inline-flex items-center gap-1.5 h-[38px] px-4 text-sm font-medium rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-50">
              <Upload className="h-4 w-4" /> CSV
            </span>
          </label>

          <div className="relative" ref={columnMenuRef}>
            <Button variant="secondary" onClick={() => setColumnMenuOpen((v) => !v)}>
              <Columns className="h-4 w-4 mr-1.5" /> Columns
            </Button>
            {columnMenuOpen && (
              <div className="absolute right-0 mt-2 z-20 w-48 bg-white border border-gray-200 rounded-lg shadow-lg py-2 text-sm">
                <div className="px-3 pb-1 text-xs uppercase text-gray-500 font-medium">Show columns</div>
                <label className="flex items-center gap-2 px-3 py-1.5 hover:bg-gray-50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={columnPrefs.showMemo}
                    onChange={(e) => setColumnPrefs((p) => ({ ...p, showMemo: e.target.checked }))}
                  />
                  <span>Memo</span>
                </label>
                <label className="flex items-center gap-2 px-3 py-1.5 hover:bg-gray-50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={columnPrefs.showTag}
                    onChange={(e) => setColumnPrefs((p) => ({ ...p, showTag: e.target.checked }))}
                  />
                  <span>Tag</span>
                </label>
              </div>
            )}
          </div>

          <Button variant="secondary" onClick={handleValidate} loading={validateBatch.isPending}
            disabled={missingContextAccount}>
            Validate
          </Button>
          <Button onClick={handleSave} loading={saveBatch.isPending}
            disabled={missingContextAccount || filledRows.length === 0}
            title={missingContextAccount ? `Choose the ${contextAccountLabel.toLowerCase()} first` : undefined}>
            Save All
          </Button>
        </div>
        {/* Say WHY Save is disabled — an unexplained grey button read as
            "saving doesn't work". */}
        {missingContextAccount && filledRows.length > 0 && (
          <p className="basis-full text-sm text-amber-700">
            Choose the {contextAccountLabel.toLowerCase()} above before saving — every row posts against it.
          </p>
        )}
      </div>

      {isJE && (
        <p className="text-sm text-gray-600">
          Lines with the same <span className="font-medium">Date</span> and <span className="font-medium">Ref No.</span> post
          as one journal entry, and each entry's debits must equal its credits. A line with no Ref No. is its own entry.
        </p>
      )}

      {/* Validation errors */}
      {txnType === 'customer_payment' && (
        <p className="text-sm text-gray-600">
          A payment is applied to the invoice typed in <span className="font-medium">Invoice No.</span> If the payment is more than
          the invoice balance, the rest stays a credit for the customer. Leave Invoice No. empty to keep the whole payment as a
          customer credit; you can apply it later on Receive Payment.
        </p>
      )}
      {txnType === 'invoice' && (
        <p className="text-sm text-gray-600">
          Leave <span className="font-medium">Invoice No.</span> empty to use the next automatic number.
        </p>
      )}
      <p className="text-xs text-gray-500">
        {grouped
          ? 'Save All saves every row or none: if one row is refused, nothing is saved.'
          : 'These rows are saved one at a time. If a row is refused, the rows above it stay saved and are removed from the grid.'}
      </p>

      {partialNotice && (
        <div role="alert" className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 text-sm text-amber-800">
          {partialNotice}
        </div>
      )}

      {validateBatch.error && (
        <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700">
          {validateBatch.error.message}
        </div>
      )}
      {saveBatch.error && (
        <div role="alert" className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700">
          {saveBatch.error.message}
        </div>
      )}
      {/* The row problems in words: a cell only turns red, and a problem in
          a hidden column would otherwise not show at all. */}
      {invalidRows.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700">
          <ul className="space-y-0.5">
            {invalidRows.slice(0, 10).map((r) => (
              <li key={r.rowNumber}>Row {r.rowNumber}: {(r.errors || []).map((e) => e.message).join(' ')}</li>
            ))}
          </ul>
          {invalidRows.length > 10 && <p className="mt-1">and {invalidRows.length - 10} more rows with problems.</p>}
        </div>
      )}

      {/* Grid */}
      {/* The grid is wider than the card on most laptops, so it keeps its
          own horizontal scroll and is height-bounded instead: it scrolls
          vertically inside the card and the sticky thead and totals row stay
          put. scroll-pt/pb keep a keyboard-focused cell clear of both. */}
      <div ref={gridRef} className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-auto min-h-64 max-h-[calc(100vh-theme(spacing.app-header)-10rem)] scroll-pt-10 scroll-pb-10" onPaste={handlePaste}>
        <table className="min-w-full text-sm" style={{ borderCollapse: 'collapse' }}>
          <thead className="bg-gray-100 sticky top-0 z-10 border-b border-gray-300">
            <tr>
              <th className="w-8 px-1 py-2.5 text-center text-gray-400 border-r border-gray-200">#</th>
              <th className="w-6 px-1 py-2.5 border-r border-gray-200" />
              {columns.map((col) => (
                <th key={col.key} className={`${col.width} px-2 py-2.5 ${['amount', 'debit', 'credit'].includes(col.key) ? 'text-right' : 'text-left'} text-gray-600 font-semibold text-[11px] uppercase tracking-wide border-r border-gray-200`}>
                  {col.label}{col.required && <span className="text-red-400 ml-0.5">*</span>}
                </th>
              ))}
              <th className="w-8 px-1 py-2.5" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIdx) => {
              const rowErrors = row.errors || [];
              const errorFields = new Set(rowErrors.map((e) => e.field));

              return (
                <tr key={rowIdx} className={`${rowIdx % 2 === 0 ? 'bg-white' : 'bg-gray-50/40'} hover:bg-blue-50/30`}>
                  <td className="px-1 text-center text-gray-300 font-mono">{row.rowNumber}</td>
                  <td className="px-1 text-center">
                    {row.status === 'valid' && <Check className="h-3 w-3 text-green-500 inline" />}
                    {row.status === 'invalid' && <XIcon className="h-3 w-3 text-red-500 inline" />}
                    {row.status === 'warning' && <AlertTriangle className="h-3 w-3 text-amber-500 inline" />}
                  </td>
                  {columns.map((col, colIdx) => {
                    // The server names fields in snake_case (account_name, ref_no, invoice_no); the tag is 'tag'.
                    const fieldNames = [col.key, col.key.replace(/([A-Z])/g, '_$1').toLowerCase(), ...(col.key === 'tagId' ? ['tag'] : [])];
                    const hasError = fieldNames.some((f) => errorFields.has(f));
                    const cellError = rowErrors.find((e) => fieldNames.includes(e.field));
                    const cellBorder = hasError ? 'border-red-400 bg-red-50' : 'border-gray-300';

                    // Tag picker cell — single-select, empty string
                    // in row state means "no tag".
                    if (col.key === 'tagId') {
                      return (
                        <td key={col.key} className={`px-0.5 py-0.5 ${hasError ? PICKER_ERROR : ''}`} title={cellError?.message}>
                          <LineTagPicker
                            value={row.tagId || null}
                            onChange={(id) => updateCell(rowIdx, 'tagId', id ?? '')}
                            compact
                            dataCell={`${rowIdx}-${colIdx}`}
                            onNavigate={(dir) => moveFocus(rowIdx, colIdx, dir)}
                          />
                        </td>
                      );
                    }

                    // Contact dropdown cell
                    if (col.key === 'contactName') {
                      const isCustomer = ['invoice', 'credit_memo', 'customer_payment'].includes(txnType);
                      return (
                        <td key={col.key} className={`px-0.5 py-0.5 ${hasError ? PICKER_ERROR : ''}`} title={cellError?.message}>
                          <ContactSelector
                            value={row.contactId}
                            onChange={(id) => { updateCell(rowIdx, 'contactId', id); }}
                            onSelect={(c) => autofillAccountForContact(rowIdx, c)}
                            // A journal entry Name can be a customer (A/R) or a vendor (A/P).
                            contactTypeFilter={txnType === 'journal_entry' ? undefined : isCustomer ? 'customer' : 'vendor'}
                            compact
                            dataCell={`${rowIdx}-${colIdx}`}
                            onNavigate={(dir) => moveFocus(rowIdx, colIdx, dir)}
                          />
                        </td>
                      );
                    }

                    // Account dropdown cell
                    if (col.key === 'accountName') {
                      // Category column is unrestricted — a batch line may post
                      // to any account type.
                      return (
                        <td key={col.key} className={`px-0.5 py-0.5 ${hasError ? PICKER_ERROR : ''}`} title={cellError?.message}>
                          <AccountSelector
                            value={row.accountId}
                            onChange={(id) => { updateCell(rowIdx, 'accountId', id); }}
                            compact
                            dataCell={`${rowIdx}-${colIdx}`}
                            onNavigate={(dir) => moveFocus(rowIdx, colIdx, dir)}
                          />
                        </td>
                      );
                    }

                    const isDateCell = col.key === 'date' || col.key === 'dueDate';
                    // Amount cells take calculator math ("145.15-50"); Enter
                    // on an expression evaluates in place, otherwise the grid
                    // keys (Enter / Tab / arrows) navigate exactly as before.
                    if (col.key === 'amount' || col.key === 'debit' || col.key === 'credit') {
                      return (
                        <td key={col.key} className="px-0.5 py-0.5" title={cellError?.message}>
                          <NumericInput
                            data-cell={`${rowIdx}-${colIdx}`}
                            aria-label={`Row ${rowIdx + 1} ${col.label}`}
                            decimals={2}
                            padDecimals
                            roundPlain
                            allowNegative
                            inputMode="decimal"
                            value={row[col.key] || ''}
                            onChange={(v) => updateCell(rowIdx, col.key, v)}
                            onKeyDown={(e) => handleCellKey(e, rowIdx, colIdx, false)}
                            className={`${GRID_INPUT} ${cellBorder} text-right font-mono`}
                          />
                        </td>
                      );
                    }
                    return (
                      <td key={col.key} className="px-0.5 py-0.5" title={cellError?.message}>
                        <input
                          data-cell={`${rowIdx}-${colIdx}`}
                          value={row[col.key] || ''}
                          onChange={(e) => updateCell(rowIdx, col.key, e.target.value)}
                          onKeyDown={(e) => {
                            // QBO-style date shortcuts (t / +/- / w k / m h / y r)
                            // before grid navigation so they aren't swallowed.
                            if (isDateCell) {
                              const shortcut = dateShortcut(e.key, row[col.key] || '');
                              if (shortcut) { e.preventDefault(); updateCell(rowIdx, col.key, shortcut); return; }
                            }
                            handleCellKey(e, rowIdx, colIdx, isDateCell);
                          }}
                          onFocus={col.key === 'date' ? () => defaultDateFromPrevious(rowIdx) : undefined}
                          type={isDateCell ? 'date' : 'text'}
                          title={isDateCell ? 'Shortcuts: t=today, +/− day, m/h month start/end, y/r year start/end, w/k week start/end' : undefined}
                          aria-label={`Row ${rowIdx + 1} ${col.label}`}
                          className={`${GRID_INPUT} ${cellBorder}`}
                        />
                      </td>
                    );
                  })}
                  <td className="px-1">
                    <button type="button" tabIndex={-1} onClick={() => deleteRow(rowIdx)} aria-label={`Delete row ${rowIdx + 1}`} className="text-gray-300 hover:text-red-500">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot className="bg-gray-50 border-t-2 font-medium sticky bottom-0 z-10">
            {/* One footer cell per column so each total sits under its own
                column (Amount isn't always last: Customer Payments, Tag). */}
            <tr>
              <td colSpan={2} className="px-2 py-2 text-sm text-gray-600">Total</td>
              {columns.map((col) => (
                <td key={col.key} className="px-2 py-2 text-right text-sm font-mono">
                  {col.key === 'amount' ? formatMoney(batchTotal)
                    : col.key === 'debit' ? formatMoney(totalDebits)
                    : col.key === 'credit' ? formatMoney(totalCredits)
                    : ''}
                </td>
              ))}
              <td />
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Add Rows */}
      <div className="flex items-center gap-3">
        <button
          onClick={() => addRows(10)}
          className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-primary-600 border border-primary-200 rounded-lg hover:bg-primary-50 transition-colors"
        >
          + Add 10 rows
        </button>
        <button
          onClick={() => addRows(25)}
          className="px-3 py-1.5 text-xs text-gray-500 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
        >
          +25
        </button>
        <button
          onClick={() => addRows(50)}
          className="px-3 py-1.5 text-xs text-gray-500 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
        >
          +50
        </button>
        <button
          onClick={() => addRows(100)}
          className="px-3 py-1.5 text-xs text-gray-500 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
        >
          +100
        </button>
        <span className="text-xs text-gray-400">{rows.length} rows</span>
      </div>

      {closedPeriod.dialog}

      {/* Save Result Modal */}
      {showResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md mx-4 p-6 text-center space-y-4">
            <CheckCircle className="h-16 w-16 text-green-500 mx-auto" />
            <h2 className="text-lg font-semibold">{showResult.savedCount} Transactions Saved</h2>
            {showResult.createdContacts.length > 0 && (
              <p className="text-sm text-gray-600">
                Created {showResult.createdContacts.length} new contacts: {showResult.createdContacts.map((c) => c.displayName).join(', ')}
              </p>
            )}
            <div className="flex justify-center gap-3 pt-2">
              <Button variant="secondary" onClick={() => { setShowResult(null); setRows(Array.from({ length: 10 }, (_, i) => emptyRow(i + 1))); }}>
                Enter Another Batch
              </Button>
              <Button onClick={() => { setShowResult(null); window.location.href = `${import.meta.env.BASE_URL}transactions`; }}>
                View Transactions
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
