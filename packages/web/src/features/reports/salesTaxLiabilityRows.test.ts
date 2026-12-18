// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { describe, it, expect } from 'vitest';
import { salesTaxLiabilityRows } from './salesTaxLiabilityRows';

describe('salesTaxLiabilityRows', () => {
  it('lists each tax item under its agency, then a total row', () => {
    const rows = salesTaxLiabilityRows({
      agencies: [
        { agencyId: 'a1', name: 'State Revenue', items: [
          { name: 'State 6.25%', rate: '0.062500', taxableSales: '1000.00', collected: '62.50', adjustments: '0.00', paid: '50.00', owedAtEnd: '12.50' },
          { name: 'City 2%', rate: '0.020000', taxableSales: '1000.00', collected: '20.00', adjustments: '0.00', paid: '0.00', owedAtEnd: '20.00' },
        ] },
        { agencyId: null, name: null, items: [{ name: 'Old tax', rate: null, taxableSales: '10.00', collected: '1.00', paid: '0', owedAtEnd: '1.00' }] },
      ],
      totals: { taxableSales: '2010.00', collected: '83.50', adjustments: '0.00', paid: '50.00', owedAtEnd: '33.50' },
    });
    expect(rows.map((r) => [r.agency, r.item, r.rate, r.owedAtEnd])).toEqual([
      ['State Revenue', 'State 6.25%', '6.25%', '12.50'],
      ['State Revenue', 'City 2%', '2%', '20.00'],
      ['No agency', 'Old tax', '', '1.00'],
      ['Total', '', '', '33.50'],
    ]);
  });

  it('is empty when there is nothing to show', () => {
    expect(salesTaxLiabilityRows({ agencies: [], totals: {} })).toEqual([]);
    expect(salesTaxLiabilityRows({ agencies: [{ name: 'A', items: [] }] })).toEqual([]);
    expect(salesTaxLiabilityRows(undefined)).toEqual([]);
  });
});
