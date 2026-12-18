// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { isDebitNormal } from '@kis-books/shared';

/**
 * A stored account balance (debits less credits) in the account's natural
 * sign, as the register lines and the Balance Sheet show it: a liability,
 * equity, credit card or income account that is owed / earned reads as a
 * positive number, and only an unusual balance (an overdrawn bank, an
 * overpaid card) reads as negative.
 */
export function naturalBalance(stored: number, accountType: string): number {
  const n = isDebitNormal(accountType) ? stored : -stored;
  return n === 0 ? 0 : n; // no "-0"
}
