// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Simple Mode (D7, D13): a restricted user's sidebar drops hidden screens
// and empty groups, and the New menu holds only the kept forms.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent } from '@testing-library/react';
import { renderRoute } from '../../test-utils';

const sm = { restricted: false, simpleMode: false, ready: true };
vi.mock('../../hooks/useSimpleMode', () => ({ useSimpleMode: () => sm }));
vi.mock('../../api/hooks/useAuth', () => ({
  useMe: () => ({ data: { user: { id: 'u1', email: 'o@example.com', isSuperAdmin: false, role: 'owner', userType: 'staff' }, branding: { appName: 'Vibe MyBooks', isCustomName: false } } }),
  useLogout: () => ({ mutate: vi.fn() }),
}));
vi.mock('../../api/hooks/usePermissions', () => ({ usePermissions: () => ({ can: () => true }) }));
vi.mock('../../api/hooks/useFirms', () => ({ useFirms: () => ({ data: { firms: [] } }) }));
vi.mock('./CompanySwitcher', () => ({ CompanySwitcher: () => null }));
vi.mock('./PracticeGroup', () => ({ PracticeGroup: () => null }));
vi.mock('./FirmGroup', () => ({ FirmGroup: () => null }));
vi.mock('./SidebarDisplayControls', () => ({ SidebarDisplayControls: () => null }));

const { Sidebar } = await import('./Sidebar');

beforeEach(() => { window.localStorage.clear(); sm.restricted = false; });

function expandAll() {
  for (const b of screen.queryAllByRole('button').filter((x) => x.getAttribute('aria-expanded') === 'false')) fireEvent.click(b);
}

function newMenuLabels(): string[] {
  fireEvent.click(screen.getByRole('button', { name: /New/ }));
  return ['Expense', 'Bill', 'Vendor Credit', 'Pay Bills', 'Deposit', 'Transfer', 'Cash Sale', 'Invoice', 'Write Check', 'Journal Entry']
    .filter((l) => screen.queryByRole('button', { name: l }) !== null);
}

describe('sidebar in Simple Mode', () => {
  it('a restricted user sees no hidden screens and no empty groups', () => {
    sm.restricted = true;
    renderRoute(<Sidebar />);
    expandAll();
    for (const name of ['Invoices', 'Bills', 'Items', 'Budgets', 'Recurring', 'Batch Entry', 'Import Payroll', 'Attachments']) {
      expect(screen.queryByRole('link', { name }), name).toBeNull();
    }
    for (const group of [/^Sales$/, /^Payables$/, /^Payroll$/]) expect(screen.queryByRole('button', { name: group })).toBeNull();
    for (const name of ['Registers', 'Transactions', 'Write Check', 'Bank Feed', 'Reports', 'Chart of Accounts']) {
      expect(screen.getByRole('link', { name }), name).toBeInTheDocument();
    }
    expect(newMenuLabels()).toEqual(['Expense', 'Deposit', 'Transfer', 'Write Check']);
  });

  it('anyone not restricted keeps the full sidebar and New menu', () => {
    renderRoute(<Sidebar />);
    expandAll();
    expect(screen.getByRole('link', { name: 'Invoices' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Recurring' })).toBeInTheDocument();
    expect(newMenuLabels()).toContain('Journal Entry');
  });
});
