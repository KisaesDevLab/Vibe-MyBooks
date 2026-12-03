// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Plain wording for engine refusals whose own message names an internal
// field path. Applied once, where the API client builds its error, so every
// screen that shows `error.message` gets it. Codes not listed keep the
// engine's message (IMPORT_RUNNING, RETRY and INVOICE_VOID already read
// plainly).

const WHOLE_CENTS = 'Amounts are in whole cents. Use at most 2 decimal places.';

/** "lines.2.debit" → "Line 3 debit"; "bills.0.amount" → "Bill 1 amount"; "total" → "Total". */
export function fieldLabel(path: string): string {
  const words = (s: string) => s.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
  const singular: Record<string, string> = { lines: 'Line', bills: 'Bill', credits: 'Credit', splits: 'Split', rows: 'Row', items: 'Item' };
  const parts = path.split('.').filter((p) => p !== '');
  const out: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i]!;
    const next = parts[i + 1];
    if (next !== undefined && /^\d+$/.test(next)) {
      out.push(`${singular[p] ?? words(p)} ${Number(next) + 1}`);
      i++;
    } else {
      out.push(words(p));
    }
  }
  const text = out.join(' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The message to show for an engine error; the engine's own unless a plainer one is known. */
export function friendlyApiMessage(code: string | undefined, details: unknown, message: string): string {
  if (code === 'AMOUNT_SUBCENT') {
    const field = details && typeof details === 'object' ? (details as { field?: unknown }).field : undefined;
    return typeof field === 'string' && field !== '' ? `${fieldLabel(field)}: ${WHOLE_CENTS}` : WHOLE_CENTS;
  }
  return message;
}
