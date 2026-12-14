// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Trial Balance workpaper: the category column read "Ass", "Lia", "Equ",
// and a net loss showed in green.

import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { TbWorkpaperGrid, type TbGridPrefs } from './TbWorkpaperGrid';
import type { TbWorkpaper, TbWorkpaperRow } from './workpaperShared';

const prefs: TbGridPrefs = { drCrMode: true, showPy: false, showTax: false, nonZeroOnly: false, activityView: '' };

function row(id: string, name: string, accountType: string, adjusted: number): TbWorkpaperRow {
  return {
    accountId: id, accountNumber: id, name, accountType, detailType: null, isVirtualRe: false,
    unadjusted: adjusted, aje: 0, adjusted, taxRje: 0, tax: adjusted, units: [], byTag: [],
  };
}

function workpaper(rows: TbWorkpaperRow[]): TbWorkpaper {
  return { companyId: 'c1', periodEnd: '2026-12-31', fyStart: '2026-01-01', taxYear: 2026, basis: 'accrual', glVersionStamp: 1, rows, totals: {} };
}

describe('TbWorkpaperGrid labels', () => {
  it('spells the balance sheet categories out', () => {
    render(<TbWorkpaperGrid prefs={prefs} search="" typeFilter="" workpaper={workpaper([
      row('10100', 'Cash', 'asset', 100), row('20100', 'Accounts Payable', 'liability', -40), row('30110', "Owner's Capital", 'equity', -60),
    ])} />);
    expect(screen.getByText('Asset')).toBeTruthy();
    expect(screen.getByText('Liab')).toBeTruthy();
    expect(screen.getByText('Equity')).toBeTruthy();
    expect(screen.queryByText('Ass')).toBeNull();
  });

  it('shows a net loss in red and a net income in green', () => {
    const { unmount } = render(<TbWorkpaperGrid prefs={prefs} search="" typeFilter="" workpaper={workpaper([
      row('40100', 'Sales', 'revenue', -100), row('60100', 'Rent', 'expense', 250),
    ])} />);
    const loss = screen.getByText('(150.00)');
    expect(loss.className).toContain('text-red-600');
    unmount();
    render(<TbWorkpaperGrid prefs={prefs} search="" typeFilter="" workpaper={workpaper([
      row('40100', 'Sales', 'revenue', -300), row('60100', 'Rent', 'expense', 250),
    ])} />);
    expect(screen.getByText('50.00').className).toContain('text-green-700');
  });
});
