// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { describe, it, expect } from 'vitest';
import { printedStatementAmount, printedStatementBalance } from './statementSign';

describe('printedStatementBalance', () => {
  it('leaves a bank account as stored', () => {
    expect(printedStatementBalance('1250.0000', 'asset')).toBe('1250.0000');
    expect(printedStatementBalance('-12.5000', 'asset')).toBe('-12.5000');
    expect(printedStatementBalance('1250.0000', undefined)).toBe('1250.0000');
  });

  it('shows a card balance as printed: owed is positive, a credit balance negative', () => {
    expect(printedStatementBalance('-842.1700', 'liability')).toBe('842.1700');
    expect(printedStatementBalance('15.0000', 'liability')).toBe('-15.0000');
  });

  it('keeps zero unsigned and never uses floats', () => {
    expect(printedStatementBalance('0.0000', 'liability')).toBe('0.0000');
    expect(printedStatementBalance('-0.0000', 'liability')).toBe('0.0000');
    expect(printedStatementBalance('-9007199254740993.0100', 'liability')).toBe('9007199254740993.0100');
  });

  it('round trip: the printed figure sent back is flipped by the engine to the stored one', () => {
    const stored = '-842.1700';
    const printed = printedStatementBalance(stored, 'liability');
    // What the engine does on PATCH for a liability: negate.
    expect(printedStatementBalance(printed, 'liability')).toBe(stored);
  });
});

describe('printedStatementAmount', () => {
  it('flips a liability figure and leaves others and zero alone', () => {
    expect(printedStatementAmount(-250, 'liability')).toBe(250);
    expect(printedStatementAmount(40, 'liability')).toBe(-40);
    expect(Object.is(printedStatementAmount(0, 'liability'), 0)).toBe(true);
    expect(printedStatementAmount(-250, 'asset')).toBe(-250);
    expect(printedStatementAmount(-250, undefined)).toBe(-250);
  });
});
