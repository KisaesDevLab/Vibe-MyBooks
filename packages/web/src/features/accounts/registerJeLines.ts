// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { isDebitNormal } from '@kis-books/shared';

export interface RegisterJeLine {
  accountId: string;
  debit: string;
  credit: string;
  tagId: string | null;
}

/**
 * The two lines of a journal entry typed into a register row.
 *
 * `payment` is the register's Payment / Decrease box and `deposit` its
 * Deposit / Increase box. Which side each one posts to depends on the
 * register account's normal balance, the same rule the server uses to fill
 * the register's two columns (register.service): on a debit-normal account
 * (asset, expense, cost of goods sold) a decrease is a credit and an
 * increase a debit; on a credit-normal account (liability, credit card,
 * equity, income) a decrease is a debit and an increase a credit. The other
 * account takes the opposite side.
 */
export function registerJeLines(
  accountType: string,
  accountId: string,
  otherAccountId: string,
  payment: string,
  deposit: string,
  tagId: string | null,
): [RegisterJeLine, RegisterJeLine] {
  const decrease = payment || '0';
  const increase = deposit || '0';
  const debit = isDebitNormal(accountType) ? increase : decrease;
  const credit = isDebitNormal(accountType) ? decrease : increase;
  return [
    { accountId, debit, credit, tagId },
    { accountId: otherAccountId, debit: credit, credit: debit, tagId },
  ];
}
