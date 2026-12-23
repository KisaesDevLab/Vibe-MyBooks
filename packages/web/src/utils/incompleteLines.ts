// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Entry forms leave wholly blank rows out of what they save. A row that has
// an amount but no account must not go the same way: the total on screen
// counts it, so dropping it saves the entry for less than the user saw.
// Each form asks findIncompleteLine before it builds its payload and refuses
// the save with a message that names the line.

import { formatMoney } from './money';

export type LineProblem = 'no_account' | 'bad_amount';

export interface IncompleteLine {
  /** 1-based, as the rows are numbered on screen. */
  line: number;
  problem: LineProblem;
  /** The amount as typed. */
  amount: string;
}

export interface LineReader<T> {
  /** The amount boxes of a row (one, or debit and credit). */
  amounts: (line: T) => ReadonlyArray<string | null | undefined>;
  hasAccount: (line: T) => boolean;
  /**
   * When given, a row with an account whose typed amount fails this test is
   * reported too (the form would otherwise drop it as "no amount").
   */
  isValidAmount?: (amount: string) => boolean;
  /** Rows the rule does not apply to (subtotal rows and the like). */
  skip?: (line: T) => boolean;
}

/** Typed text that is an amount other than zero (or is not a number at all). */
export function hasAmountText(value: string | null | undefined): boolean {
  const t = (value ?? '').trim();
  if (t === '') return false;
  return Number(t) !== 0; // NaN !== 0: unreadable text still counts as "something typed"
}

/**
 * The first row that has an amount and no account, or (with isValidAmount)
 * an account and an amount the form cannot save. Blank rows are ignored.
 */
export function findIncompleteLine<T>(lines: readonly T[], reader: LineReader<T>): IncompleteLine | null {
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]!;
    if (reader.skip?.(l)) continue;
    const typed = reader.amounts(l).map((a) => (a ?? '').trim()).filter(hasAmountText);
    if (typed.length === 0) continue;
    if (!reader.hasAccount(l)) return { line: i + 1, problem: 'no_account', amount: typed[0]! };
    if (reader.isValidAmount) {
      const bad = typed.find((a) => !reader.isValidAmount!(a));
      if (bad !== undefined) return { line: i + 1, problem: 'bad_amount', amount: bad };
    }
  }
  return null;
}

/** The message shown for a row findIncompleteLine reported. */
export function incompleteLineMessage(hit: IncompleteLine): string {
  const n = Number(hit.amount);
  const shown = Number.isFinite(n) ? formatMoney(n) : `"${hit.amount}"`;
  if (hit.problem === 'no_account') {
    return `Line ${hit.line} has an amount (${shown}) but no account. Choose an account or clear the amount.`;
  }
  return `Line ${hit.line} has an amount (${shown}) that cannot be saved. Enter an amount above zero or clear the line.`;
}
