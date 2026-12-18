// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Import File (bank CSV): the column pickers name each column by its header,
// and the date, description and amount columns are picked by header name.

import { describe, it, expect } from 'vitest';
import { columnLabel, guessCsvMapping } from './BankImportModal';

describe('bank CSV columns', () => {
  it('labels a column by its header', () => {
    expect(columnLabel('Description', 1)).toBe('Column 2 — Description');
    expect(columnLabel('', 0)).toBe('Column 1');
  });

  it('picks the columns by header name', () => {
    expect(guessCsvMapping(['Date', 'Description', 'Amount'])).toEqual({ date: 0, description: 1, amount: 2 });
    expect(guessCsvMapping(['Account', 'Posting Date', 'Amount', 'Memo', 'Balance'])).toEqual({ date: 1, description: 3, amount: 2 });
    expect(guessCsvMapping(['Trans. Date', 'Payee', 'Check', 'Amount'])).toEqual({ date: 0, description: 1, amount: 3 });
  });

  it('keeps the first three columns when the headers are not recognised', () => {
    expect(guessCsvMapping(['a', 'b', 'c'])).toEqual({ date: 0, description: 1, amount: 2 });
  });
});
