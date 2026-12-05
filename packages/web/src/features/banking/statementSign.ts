// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// The engine keeps a reconciliation's statement balance in the account's
// books sign: a credit card or other liability is negative when money is
// owed. It takes the figure AS PRINTED on the statement (owed = positive) on
// start and on every edit, and flips it itself. So the worksheet must show
// and pre-fill the printed figure: sending the stored one back would flip
// the sign on each save.

/** The stored statement balance as the statement prints it (exact string, no floats). */
export function printedStatementBalance(stored: string, accountType: string | null | undefined): string {
  if (accountType !== 'liability') return stored;
  const s = stored.trim();
  if (/^[-+]?0*(\.0*)?$/.test(s)) return s.replace(/^[-+]/, '');
  if (s.startsWith('-')) return s.slice(1);
  return `-${s.replace(/^\+/, '')}`;
}

/** A numeric statement figure (beginning or ending balance) as the statement prints it. */
export function printedStatementAmount(stored: number, accountType: string | null | undefined): number {
  if (accountType !== 'liability' || stored === 0) return stored;
  return -stored;
}
