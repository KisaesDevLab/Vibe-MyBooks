// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { describe, it, expect } from 'vitest';
import {
  amountString, buildBatchPayload, dropSavedRows, partialSaveOf, rowErrorsOf, rowRanges,
  type GridRow, type GroupedBatchPayload, type SingleBatchPayload,
} from './batchPayload';

function row(n: number, over: Partial<GridRow> = {}): GridRow {
  return {
    rowNumber: n, date: '', refNo: '', contactName: '', contactId: '', accountName: '', accountId: '',
    memo: '', amount: '', debit: '', credit: '', description: '', dueDate: '', invoiceNo: '', tagId: '',
    ...over,
  };
}
const names = { contactNames: new Map([['c1', 'Acme']]), accountNames: new Map([['a1', 'Rent']]) };

describe('amountString', () => {
  it('keeps the typed digits exactly and drops separators', () => {
    expect(amountString('1,234.10')).toBe('1234.10');
    expect(amountString(' 0.1 ')).toBe('0.1');
    expect(amountString('')).toBeUndefined();
  });
});

describe('buildBatchPayload', () => {
  it('sends a deposit in the grouped shape with Ref No. and Received From, amount as a string', () => {
    const p = buildBatchPayload({
      txnType: 'deposit', contextAccountId: 'bank', names, autoCreateContacts: true,
      rows: [row(1, { date: '2026-05-01', refNo: ' D-7 ', contactId: 'c1', accountId: 'a1', amount: '1,050.10', dueDate: 'x', invoiceNo: 'y' }), row(2, { date: '2026-05-01' })],
    }) as GroupedBatchPayload;
    expect(p).toEqual({
      groups: [{
        txn_type: 'deposit', context_account_id: 'bank',
        rows: [{ rowNumber: 1, date: '2026-05-01', refNo: 'D-7', contactId: 'c1', accountId: 'a1', amount: '1050.10' }],
      }],
      auto_create_contacts: true,
    });
  });

  it('journal entry rows carry debit or credit and the Name, and no bank account', () => {
    const p = buildBatchPayload({
      txnType: 'journal_entry', contextAccountId: 'bank', names,
      rows: [
        row(1, { date: '2026-05-01', refNo: 'J1', accountId: 'a1', contactId: 'c1', debit: '10.00', amount: '99' }),
        row(2, { date: '2026-05-01', refNo: 'J1', accountName: 'Cash', contactName: ' Typed Name ', credit: '10.00' }),
      ],
    }) as GroupedBatchPayload;
    expect(p.groups[0]).toEqual({
      txn_type: 'journal_entry',
      rows: [
        { rowNumber: 1, date: '2026-05-01', refNo: 'J1', contactId: 'c1', accountId: 'a1', debit: '10.00' },
        { rowNumber: 2, date: '2026-05-01', refNo: 'J1', contactName: 'Typed Name', accountName: 'Cash', credit: '10.00' },
      ],
    });
    expect('auto_create_contacts' in p).toBe(false);
  });

  it('a customer payment keeps the single-type shape with Invoice No. and Ref No.', () => {
    const p = buildBatchPayload({
      txnType: 'customer_payment', contextAccountId: 'bank', names, autoCreateContacts: false,
      closedPeriod: { closingPassword: 'pw' },
      rows: [row(1, { date: '2026-05-01', refNo: 'CK 9', contactId: 'c1', invoiceNo: 'INV-5', amount: '20.30' })],
    }) as SingleBatchPayload;
    expect(p.txn_type).toBe('customer_payment');
    expect(p.context_account_id).toBe('bank');
    expect(p.auto_create_contacts).toBe(false);
    expect(p.closingPassword).toBe('pw');
    expect(p.rows[0]).toMatchObject({ rowNumber: 1, refNo: 'CK 9', contactId: 'c1', contactName: 'Acme', invoiceNo: 'INV-5', amount: '20.30', tagId: null });
  });
});

describe('a save that stopped part way', () => {
  it('reads the saved rows from the error details', () => {
    expect(partialSaveOf({ savedRowNumbers: [1, 2], failedRowNumber: 3 })).toEqual({ savedRowNumbers: [1, 2], failedRowNumber: 3 });
    expect(partialSaveOf({ savedRowNumbers: [], failedRowNumber: 1 })).toBeNull();
    expect(partialSaveOf({ rowNumbers: [1] })).toBeNull();
    expect(partialSaveOf(undefined)).toBeNull();
  });

  it('takes the saved rows out of the grid and renumbers the rest', () => {
    const grid = [row(1, { memo: 'a' }), row(2, { memo: 'b' }), row(3, { memo: 'c', status: 'invalid' }), row(4, { memo: 'd' })];
    const out = dropSavedRows(grid, { savedRowNumbers: [1, 2], failedRowNumber: 3 });
    expect(out.rows.map((r) => [r.rowNumber, r.memo])).toEqual([[1, 'c'], [2, 'd']]);
    expect(out.rows[0]!.status).toBeUndefined();
    expect(out.failedRowNow).toBe(1);
  });

  it('names rows as ranges', () => {
    expect(rowRanges([1, 2, 3, 5])).toBe('1-3, 5');
    expect(rowRanges([4])).toBe('4');
  });
});

describe('rowErrorsOf', () => {
  it('reads details.rows and ignores anything else', () => {
    expect(rowErrorsOf({ rows: [{ rowNumber: 2, errors: [{ field: 'amount', message: 'Amount is required' }, 'junk'] }, { nope: 1 }] }))
      .toEqual([{ rowNumber: 2, errors: [{ field: 'amount', message: 'Amount is required' }] }]);
    expect(rowErrorsOf(null)).toEqual([]);
  });
});
