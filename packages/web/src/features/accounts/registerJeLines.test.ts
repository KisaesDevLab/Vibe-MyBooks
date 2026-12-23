// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { describe, it, expect } from 'vitest';
import { registerJeLines } from './registerJeLines';

const REG = 'register-account';
const OTHER = 'other-account';

// [register line, other line] as "debit/credit".
function sides(accountType: string, payment: string, deposit: string) {
  const [reg, other] = registerJeLines(accountType, REG, OTHER, payment, deposit, null);
  expect(reg.accountId).toBe(REG);
  expect(other.accountId).toBe(OTHER);
  return [`${reg.debit}/${reg.credit}`, `${other.debit}/${other.credit}`];
}

describe('registerJeLines', () => {
  it('asset (bank) register: a payment credits the account, a deposit debits it', () => {
    expect(sides('asset', '10.00', '')).toEqual(['0/10.00', '10.00/0']);
    expect(sides('asset', '', '25.50')).toEqual(['25.50/0', '0/25.50']);
  });

  it('liability (credit card, loan) register: a payment debits the account, an increase credits it', () => {
    expect(sides('liability', '10.00', '')).toEqual(['10.00/0', '0/10.00']);
    expect(sides('liability', '', '25.50')).toEqual(['0/25.50', '25.50/0']);
  });

  it('equity register: a decrease is a debit, an increase a credit', () => {
    expect(sides('equity', '10.00', '')).toEqual(['10.00/0', '0/10.00']);
    expect(sides('equity', '', '25.50')).toEqual(['0/25.50', '25.50/0']);
  });

  it('income registers: a decrease is a debit, an increase a credit', () => {
    for (const type of ['revenue', 'other_revenue']) {
      expect(sides(type, '10.00', '')).toEqual(['10.00/0', '0/10.00']);
      expect(sides(type, '', '25.50')).toEqual(['0/25.50', '25.50/0']);
    }
  });

  it('expense registers: a decrease is a credit, an increase a debit', () => {
    for (const type of ['expense', 'cogs', 'other_expense']) {
      expect(sides(type, '10.00', '')).toEqual(['0/10.00', '10.00/0']);
      expect(sides(type, '', '25.50')).toEqual(['25.50/0', '0/25.50']);
    }
  });

  it('every entry balances and carries the tag on both lines', () => {
    for (const type of ['asset', 'liability', 'equity', 'revenue', 'expense']) {
      const [reg, other] = registerJeLines(type, REG, OTHER, '7.25', '', 'tag-1');
      expect(Number(reg.debit) + Number(other.debit)).toBe(Number(reg.credit) + Number(other.credit));
      expect(reg.tagId).toBe('tag-1');
      expect(other.tagId).toBe('tag-1');
    }
  });
});
