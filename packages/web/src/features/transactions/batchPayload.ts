// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// What Batch Entry sends to /batch/validate and /batch/save.
//
// Expenses / checks, deposits, card charges, card credits and journal
// entries go in the server's GROUPED shape: one database transaction (every
// row is saved or none), the permission of each row type, Ref No. stored on
// deposits, and a Name on journal entry rows. Invoices, bills, credit memos
// and customer payments have no grouped form on the server and keep the
// single-type shape, which posts row by row.
//
// Amounts are sent as the decimal strings the user typed, never as floats.

export type GridStringField =
  | 'date'
  | 'refNo'
  | 'contactName'
  | 'contactId'
  | 'accountName'
  | 'accountId'
  | 'memo'
  | 'amount'
  | 'debit'
  | 'credit'
  | 'description'
  | 'dueDate'
  | 'invoiceNo'
  // Build-plan Phase 8 — per-user-toggleable tag column. Stored as a
  // string so the grid keeps its uniform string-cell contract; an
  // empty string means "no tag", a UUID means "tag selected".
  | 'tagId';

export type GridRow = {
  rowNumber: number;
  status?: 'valid' | 'invalid' | 'warning';
  errors?: Array<{ field: string; message: string }>;
} & Record<GridStringField, string>;

export const GROUPED_BATCH_TYPES: ReadonlySet<string> = new Set([
  'expense', 'deposit', 'credit_card_charge', 'credit_card_credit', 'journal_entry',
]);

export function isGroupedBatchType(txnType: string): boolean {
  return GROUPED_BATCH_TYPES.has(txnType);
}

// A row is real entry data when anything besides its date is filled — a
// date alone is just the inherited default and must not be validated or
// saved (it would fail "Amount is required").
export function hasContent(r: GridRow): boolean {
  return !!(r.refNo || r.contactId || r.contactName || r.accountId || r.accountName || r.memo
    || r.amount || r.debit || r.credit || r.description || r.dueDate || r.invoiceNo || r.tagId);
}

/** A typed amount as the server reads it: trimmed, no thousands separators; undefined when empty. */
export function amountString(typed: string): string | undefined {
  const text = typed.replace(/[,\s]/g, '');
  return text === '' ? undefined : text;
}

export interface SingleBatchRow {
  rowNumber: number;
  date?: string;
  refNo?: string;
  contactName?: string;
  accountName?: string;
  contactId?: string | null;
  accountId?: string | null;
  memo?: string;
  amount?: string;
  debit?: string;
  credit?: string;
  description?: string;
  dueDate?: string;
  invoiceNo?: string;
  tagId?: string | null;
}

export interface GroupedBatchRow {
  rowNumber: number;
  date?: string;
  refNo?: string;
  contactName?: string;
  contactId?: string;
  accountName?: string;
  accountId?: string;
  memo?: string;
  amount?: string;
  debit?: string;
  credit?: string;
  tagId?: string;
}

export interface SingleBatchPayload {
  txn_type: string;
  context_account_id: string | null;
  rows: SingleBatchRow[];
  auto_create_contacts?: boolean;
  closingPassword?: string;
  overrideConfirmed?: true;
}

export interface GroupedBatchPayload {
  groups: Array<{ txn_type: string; context_account_id?: string; rows: GroupedBatchRow[] }>;
  auto_create_contacts?: boolean;
  closingPassword?: string;
  overrideConfirmed?: true;
}

export type BatchPayload = SingleBatchPayload | GroupedBatchPayload;

interface NameMaps {
  contactNames: ReadonlyMap<string, string>;
  accountNames: ReadonlyMap<string, string>;
}

/** Rows in the single-type shape; picked ids win server-side, names are the CSV / paste fallback. */
export function singleRows(rows: GridRow[], names: NameMaps): SingleBatchRow[] {
  return rows.filter(hasContent).map((r) => ({
    rowNumber: r.rowNumber,
    date: r.date,
    refNo: r.refNo,
    contactName: r.contactId ? (names.contactNames.get(r.contactId) || r.contactName) : r.contactName,
    accountName: r.accountId ? (names.accountNames.get(r.accountId) || r.accountName) : r.accountName,
    contactId: r.contactId || null,
    accountId: r.accountId || null,
    memo: r.memo,
    amount: amountString(r.amount),
    debit: amountString(r.debit),
    credit: amountString(r.credit),
    description: r.description,
    dueDate: r.dueDate,
    invoiceNo: r.invoiceNo,
    // Empty string means "no tag" — don't shadow the service-layer
    // default resolver; only forward a real UUID.
    tagId: r.tagId || null,
  }));
}

/**
 * Rows in the grouped shape. Its schema is strict: only the fields below,
 * amounts as strings, empty values left out. Journal entry rows carry debit
 * or credit; every other row carries amount.
 */
export function groupedRows(rows: GridRow[], txnType: string): GroupedBatchRow[] {
  const isJe = txnType === 'journal_entry';
  return rows.filter(hasContent).map((r) => {
    const out: GroupedBatchRow = { rowNumber: r.rowNumber };
    if (r.date) out.date = r.date;
    if (r.refNo.trim()) out.refNo = r.refNo.trim();
    if (r.contactId) out.contactId = r.contactId;
    else if (r.contactName.trim()) out.contactName = r.contactName.trim();
    if (r.accountId) out.accountId = r.accountId;
    else if (r.accountName.trim()) out.accountName = r.accountName.trim();
    if (r.memo) out.memo = r.memo;
    if (isJe) {
      const debit = amountString(r.debit);
      const credit = amountString(r.credit);
      if (debit !== undefined) out.debit = debit;
      if (credit !== undefined) out.credit = credit;
    } else {
      const amount = amountString(r.amount);
      if (amount !== undefined) out.amount = amount;
    }
    if (r.tagId) out.tagId = r.tagId;
    return out;
  });
}

export function buildBatchPayload(o: {
  txnType: string;
  contextAccountId: string;
  rows: GridRow[];
  names: NameMaps;
  /** Save only: create a contact for a name that matches none. */
  autoCreateContacts?: boolean;
  /** The answer to a closed-period question, sent again with the save. */
  closedPeriod?: { closingPassword?: string; overrideConfirmed?: true };
}): BatchPayload {
  const extra = {
    ...(o.autoCreateContacts !== undefined ? { auto_create_contacts: o.autoCreateContacts } : {}),
    ...(o.closedPeriod ?? {}),
  };
  if (isGroupedBatchType(o.txnType)) {
    return {
      groups: [{
        txn_type: o.txnType,
        // A journal entry group has no bank or card account.
        ...(o.txnType !== 'journal_entry' && o.contextAccountId ? { context_account_id: o.contextAccountId } : {}),
        rows: groupedRows(o.rows, o.txnType),
      }],
      ...extra,
    };
  }
  return {
    txn_type: o.txnType,
    context_account_id: o.contextAccountId || null,
    rows: singleRows(o.rows, o.names),
    ...extra,
  };
}

/** The refusal of a single-type save that had already saved some rows. */
export interface PartialSave {
  savedRowNumbers: number[];
  failedRowNumber: number | null;
}

/** Reads `details.savedRowNumbers` / `details.failedRowNumber` of a save error; null when none were saved. */
export function partialSaveOf(details: unknown): PartialSave | null {
  if (!details || typeof details !== 'object') return null;
  const d = details as { savedRowNumbers?: unknown; failedRowNumber?: unknown };
  if (!Array.isArray(d.savedRowNumbers)) return null;
  const saved = d.savedRowNumbers.filter((n): n is number => typeof n === 'number');
  if (saved.length === 0) return null;
  return { savedRowNumbers: saved, failedRowNumber: typeof d.failedRowNumber === 'number' ? d.failedRowNumber : null };
}

/**
 * The grid without the rows that were saved, renumbered from 1, so a second
 * Save All cannot post them again. Also says where the refused row is now.
 */
export function dropSavedRows(rows: GridRow[], partial: PartialSave): { rows: GridRow[]; failedRowNow: number | null } {
  const saved = new Set(partial.savedRowNumbers);
  let failedRowNow: number | null = null;
  const kept = rows.filter((r) => !saved.has(r.rowNumber)).map((r, i) => {
    if (r.rowNumber === partial.failedRowNumber) failedRowNow = i + 1;
    return { ...r, rowNumber: i + 1, status: undefined, errors: undefined };
  });
  return { rows: kept, failedRowNow };
}

/** "1-3, 5" for [1, 2, 3, 5]. */
export function rowRanges(numbers: number[]): string {
  const sorted = [...new Set(numbers)].sort((a, b) => a - b);
  const parts: string[] = [];
  for (let i = 0; i < sorted.length; i++) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j]! + 1) j++;
    parts.push(j > i ? `${sorted[i]}-${sorted[j]}` : String(sorted[i]));
    i = j;
  }
  return parts.join(', ');
}

/** Per-row errors carried by a grouped save refusal (`details.rows`). */
export function rowErrorsOf(details: unknown): Array<{ rowNumber: number; errors: Array<{ field: string; message: string }> }> {
  if (!details || typeof details !== 'object') return [];
  const rows = (details as { rows?: unknown }).rows;
  if (!Array.isArray(rows)) return [];
  const out: Array<{ rowNumber: number; errors: Array<{ field: string; message: string }> }> = [];
  for (const r of rows) {
    if (!r || typeof r !== 'object') continue;
    const { rowNumber, errors } = r as { rowNumber?: unknown; errors?: unknown };
    if (typeof rowNumber !== 'number' || !Array.isArray(errors)) continue;
    out.push({
      rowNumber,
      errors: errors.flatMap((e) => (e && typeof e === 'object' && typeof (e as { message?: unknown }).message === 'string'
        ? [{ field: String((e as { field?: unknown }).field ?? ''), message: (e as { message: string }).message }]
        : [])),
    });
  }
  return out;
}
