// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Simple Mode, web side (features/simple-mode/MODULE.md, "Single source of
// truth"): the screens hidden from a restricted user (D7), the New menu (D13)
// and the reports kept (D10). The server refuses the same things on its own
// (engine U-344); these lists only decide what the web shows. Whether the
// caller is restricted comes from the API (company.simpleModeRestricted).

import { MYBOOKS_SIMPLE_MODE_POLICY } from '@kis-books/shared';

/**
 * Route patterns hidden from a restricted user (D7). A pattern matches its
 * path and everything under it; `*` matches one segment.
 */
export const SIMPLE_MODE_HIDDEN_ROUTES: readonly string[] = [
  '/invoices',
  '/receive-payment',
  '/banking/deposit',
  '/transactions/new/cash-sale',
  '/transactions/new/journal-entry',
  '/transactions/*/edit/cash-sale',
  '/transactions/*/edit/journal-entry',
  '/transactions/journal-templates',
  '/transactions/batch',
  '/daily-sales',
  '/items',
  '/bills',
  '/pay-bills',
  '/vendor-credits',
  '/recurring',
  '/duplicates',
  '/imports',
  '/payroll',
  '/settings/payroll-accounts',
  '/attachments',
  '/budgets',
];

/** The "+ New" menu for a restricted user (D13), in menu order. */
export const SIMPLE_MODE_NEW_MENU: readonly string[] = [
  '/transactions/new/expense',
  '/transactions/new/deposit',
  '/transactions/new/transfer',
  '/checks/write',
];

/** Transaction types a restricted user may enter (D6): money in, money out, transfers. */
export const SIMPLE_MODE_ENTRY_TYPES: readonly string[] = ['expense', 'check', 'deposit', 'transfer'];

/** The entry types a restricted user keeps, in the given order. */
export function simpleModeEntryTypes(types: readonly string[]): string[] {
  return types.filter((t) => SIMPLE_MODE_ENTRY_TYPES.includes(t));
}

/** Report pages a restricted user keeps (D10): the policy's report slugs plus Transaction Range. */
export const SIMPLE_MODE_REPORT_PATHS: readonly string[] = [
  ...(MYBOOKS_SIMPLE_MODE_POLICY.reports ?? []).map((slug) => `/reports/${slug}`),
  '/reports/transaction-report',
];

/** Paths under /reports that are not report runs (the index, packs, shared views). */
const REPORT_TOOLS = ['/reports', '/reports/packs', '/reports/view'];

function segments(path: string): string[] {
  return path.split(/[?#]/)[0]!.split('/').filter((s) => s.length > 0);
}

function matches(pattern: string, path: string): boolean {
  const p = segments(pattern);
  const xs = segments(path);
  if (xs.length < p.length) return false;
  return p.every((seg, i) => seg === '*' || seg === xs[i]!.toLowerCase());
}

/** Whether a restricted user may not open this path (D7, and reports outside D10). */
export function isSimpleModeHiddenPath(path: string): boolean {
  if (SIMPLE_MODE_HIDDEN_ROUTES.some((r) => matches(r, path))) return true;
  const xs = segments(path);
  if (xs[0] !== 'reports' || xs.length < 2) return false;
  if (REPORT_TOOLS.some((r) => r !== '/reports' && matches(r, path))) return false;
  return !SIMPLE_MODE_REPORT_PATHS.some((r) => matches(r, path));
}
