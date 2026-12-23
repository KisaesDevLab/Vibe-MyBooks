// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Exact-cent arithmetic for the Apply Credit window (no float math).

import { centsToString, toCents } from './paymentAmount';

export interface CreditTarget {
  id: string;
  balanceDue: string;
  balanceDueExact?: string;
}

/**
 * The amounts first offered: the credit fills the invoices in the order
 * listed (oldest first) until it runs out. `first`, when given, is filled
 * before the others (the invoice a credit memo was meant for).
 */
export function defaultCreditAmounts(remaining: string, invoices: CreditTarget[], first?: string): Record<string, string> {
  let left = toCents(remaining) ?? 0n;
  const out: Record<string, string> = {};
  const order = first ? [...invoices.filter((i) => i.id === first), ...invoices.filter((i) => i.id !== first)] : invoices;
  for (const inv of order) {
    const balance = toCents(inv.balanceDue) ?? 0n;
    const take = left < balance ? left : balance;
    out[inv.id] = take > 0n ? centsToString(take) : '';
    left -= take > 0n ? take : 0n;
  }
  return out;
}

export interface CreditPlan {
  applications: Array<{ invoiceId: string; amount: string; expectedBalanceDue?: string }>;
  /** Total applied, 2 places. */
  total: string;
  /** Why it cannot be applied as typed; null when it can. */
  problem: string | null;
}

/** What the typed amounts would apply, and the first problem with them. */
export function planCredit(remaining: string, invoices: CreditTarget[], amounts: Record<string, string>): CreditPlan {
  const available = toCents(remaining) ?? 0n;
  let total = 0n;
  let problem: string | null = null;
  const applications: CreditPlan['applications'] = [];
  for (const inv of invoices) {
    const typed = (amounts[inv.id] ?? '').trim();
    if (typed === '') continue;
    const cents = toCents(typed);
    if (cents == null || cents < 0n) { problem ??= 'Enter amounts as numbers, such as 25.00.'; continue; }
    if (cents === 0n) continue;
    const balance = toCents(inv.balanceDue) ?? 0n;
    if (cents > balance) problem ??= 'An amount is more than the invoice balance.';
    total += cents;
    applications.push({
      invoiceId: inv.id,
      amount: centsToString(cents),
      ...(inv.balanceDueExact ? { expectedBalanceDue: inv.balanceDueExact } : {}),
    });
  }
  if (!problem && total > available) problem = 'The amounts add up to more than the credit available.';
  if (!problem && applications.length === 0) problem = 'Enter an amount for at least one invoice.';
  return { applications, total: centsToString(total), problem };
}
