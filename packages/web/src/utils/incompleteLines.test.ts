// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { describe, it, expect } from 'vitest';
import { findIncompleteLine, hasAmountText, incompleteLineMessage } from './incompleteLines';

interface Row { accountId: string; amount: string }
const reader = { amounts: (l: Row) => [l.amount], hasAccount: (l: Row) => !!l.accountId };

describe('findIncompleteLine', () => {
  it('names the first line with an amount and no account', () => {
    const hit = findIncompleteLine<Row>([
      { accountId: 'a', amount: '40.00' },
      { accountId: '', amount: '60.00' },
      { accountId: '', amount: '5' },
    ], reader);
    expect(hit).toEqual({ line: 2, problem: 'no_account', amount: '60.00' });
    expect(incompleteLineMessage(hit!)).toBe('Line 2 has an amount ($60.00) but no account. Choose an account or clear the amount.');
  });

  it('ignores blank rows, zero amounts and an account with no amount', () => {
    expect(findIncompleteLine<Row>([
      { accountId: 'a', amount: '40.00' },
      { accountId: '', amount: '' },
      { accountId: '', amount: '0.00' },
      { accountId: 'b', amount: '' },
    ], reader)).toBeNull();
  });

  it('reports an account with an amount the form would drop', () => {
    const hit = findIncompleteLine<Row>([
      { accountId: 'a', amount: '-5.00' },
    ], { ...reader, isValidAmount: (a) => parseFloat(a) > 0 });
    expect(hit).toEqual({ line: 1, problem: 'bad_amount', amount: '-5.00' });
    expect(incompleteLineMessage(hit!)).toContain('Line 1 has an amount');
  });

  it('reads debit and credit boxes and skips excluded rows', () => {
    interface Je { accountId: string; debit: string; credit: string; kind?: string }
    const je = { amounts: (l: Je) => [l.debit, l.credit], hasAccount: (l: Je) => !!l.accountId, skip: (l: Je) => l.kind === 'subtotal' };
    expect(findIncompleteLine<Je>([
      { accountId: '', debit: '10', credit: '', kind: 'subtotal' },
      { accountId: 'a', debit: '10', credit: '' },
      { accountId: '', debit: '', credit: '10' },
    ], je)).toEqual({ line: 3, problem: 'no_account', amount: '10' });
  });

  it('text that is not a number still counts as typed', () => {
    expect(hasAmountText('abc')).toBe(true);
    expect(hasAmountText(' ')).toBe(false);
    expect(hasAmountText('0')).toBe(false);
    expect(hasAmountText(null)).toBe(false);
  });
});
