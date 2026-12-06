// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { describe, it, expect } from 'vitest';
import { naturalBalance } from './naturalBalance';

describe('naturalBalance', () => {
  it('shows what a liability or equity account holds as positive', () => {
    expect(naturalBalance(-5540, 'liability')).toBe(5540);
    expect(naturalBalance(-120000, 'equity')).toBe(120000);
  });
  it('keeps an asset as stored, so an overdrawn bank stays negative', () => {
    expect(naturalBalance(38684.11, 'asset')).toBe(38684.11);
    expect(naturalBalance(-25, 'asset')).toBe(-25);
  });
  it('shows an overpaid card as negative and never -0', () => {
    expect(naturalBalance(40, 'liability')).toBe(-40);
    expect(Object.is(naturalBalance(0, 'liability'), 0)).toBe(true);
  });
});
