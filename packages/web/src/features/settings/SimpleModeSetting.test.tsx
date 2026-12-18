// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Simple Mode switch (D2–D4): turning it on asks first and shows what will
// be hidden (D3); turning it off saves straight away.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent } from '@testing-library/react';
import { renderRoute } from '../../test-utils';

const settings = { simpleMode: false };
const mutate = vi.fn();
const impact = { openInvoices: 3, unpaidBills: 2, activeItems: 14, inventoryItemsOnHand: 0 };
vi.mock('../../api/hooks/useCompany', () => ({
  useCompanySettings: () => ({ data: { settings } }),
  useUpdateCompanySettings: () => ({ mutate, isPending: false, isError: false, error: null }),
  useSimpleModeImpact: (enabled: boolean) => ({ data: enabled ? { impact } : undefined, isLoading: false }),
}));

const { SimpleModeSetting, simpleModeImpactMessage } = await import('./SimpleModeSetting');

beforeEach(() => { settings.simpleMode = false; mutate.mockReset(); });

describe('SimpleModeSetting', () => {
  it('turning it on shows the counts and saves only after confirming', () => {
    renderRoute(<SimpleModeSetting />);
    fireEvent.click(screen.getByRole('switch', { name: 'Simple Mode' }));
    expect(mutate).not.toHaveBeenCalled();
    expect(screen.getByText(/3 open invoices, 2 unpaid bills, 14 items will be hidden from business users/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Turn on' }));
    expect(mutate).toHaveBeenCalledWith({ simpleMode: true }, expect.anything());
  });

  it('cancel leaves it off', () => {
    renderRoute(<SimpleModeSetting />);
    fireEvent.click(screen.getByRole('switch', { name: 'Simple Mode' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(mutate).not.toHaveBeenCalled();
  });

  it('turning it off saves at once', () => {
    settings.simpleMode = true;
    renderRoute(<SimpleModeSetting />);
    fireEvent.click(screen.getByRole('switch', { name: 'Simple Mode' }));
    expect(mutate).toHaveBeenCalledWith({ simpleMode: false }, expect.anything());
  });

  it('the summary names only non-zero counts and says cash basis', () => {
    expect(simpleModeImpactMessage({ openInvoices: 1, unpaidBills: 0, activeItems: 0, inventoryItemsOnHand: 2 }))
      .toMatch(/^1 open invoice, 2 inventory items in stock will be hidden.*cash basis/);
    expect(simpleModeImpactMessage({ openInvoices: 0, unpaidBills: 0, activeItems: 0, inventoryItemsOnHand: 0 }))
      .toMatch(/^Invoices, bills, items and journal entries will be hidden/);
  });
});
