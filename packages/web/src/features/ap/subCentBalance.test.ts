// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { describe, expect, it } from 'vitest';
import { displayBalance, displayBalanceMoney, subCentPart, wholeCentsDown } from './subCentBalance';

describe('sub-cent bill balances', () => {
  it('cuts down to whole cents, never up', () => {
    expect(wholeCentsDown('100.0050')).toBe('100.00');
    expect(wholeCentsDown('10.0090')).toBe('10.00');
    expect(wholeCentsDown('100.0000')).toBe('100.00');
    expect(wholeCentsDown('42.5')).toBe('42.50');
    expect(wholeCentsDown('7')).toBe('7.00');
    expect(wholeCentsDown('')).toBe('0.00');
  });

  it('finds the fraction past whole cents', () => {
    expect(subCentPart('100.0050')).toBe('0.005');
    expect(subCentPart('0.0012')).toBe('0.0012');
    expect(subCentPart('100.0000')).toBeNull();
    expect(subCentPart('100.10')).toBeNull();
  });

  it('shows every place only when there is a fraction of a cent', () => {
    expect(displayBalance('100.0050')).toBe('100.005');
    expect(displayBalance('100.1000')).toBe('100.10');
    expect(displayBalance('0.0000')).toBe('0.00');
    expect(displayBalanceMoney('1450.0000')).toBe('$1,450.00');
    expect(displayBalanceMoney('1450.0050')).toBe('$1,450.005');
  });
});
