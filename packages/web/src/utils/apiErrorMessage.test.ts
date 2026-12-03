// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { describe, it, expect } from 'vitest';
import { fieldLabel, friendlyApiMessage } from './apiErrorMessage';

describe('friendlyApiMessage', () => {
  it('names the line of a sub-cent amount in plain words', () => {
    expect(friendlyApiMessage('AMOUNT_SUBCENT', { field: 'lines.2.debit' }, 'lines.2.debit: Amounts are in whole cents: use at most 2 decimal places.'))
      .toBe('Line 3 debit: Amounts are in whole cents. Use at most 2 decimal places.');
    expect(friendlyApiMessage('AMOUNT_SUBCENT', { field: '' }, 'x')).toBe('Amounts are in whole cents. Use at most 2 decimal places.');
    expect(friendlyApiMessage('AMOUNT_SUBCENT', undefined, 'x')).toBe('Amounts are in whole cents. Use at most 2 decimal places.');
  });

  it('keeps the engine message for every other code', () => {
    expect(friendlyApiMessage('IMPORT_RUNNING', { batchId: 'b' }, 'An import is running for this company. Try again when it has finished.'))
      .toBe('An import is running for this company. Try again when it has finished.');
    expect(friendlyApiMessage(undefined, undefined, 'Request failed')).toBe('Request failed');
  });
});

describe('fieldLabel', () => {
  it('turns a field path into words', () => {
    expect(fieldLabel('bills.0.amount')).toBe('Bill 1 amount');
    expect(fieldLabel('bills.1.discountAmount')).toBe('Bill 2 discount amount');
    expect(fieldLabel('total')).toBe('Total');
    expect(fieldLabel('cashBack.amount')).toBe('Cash back amount');
  });
});
