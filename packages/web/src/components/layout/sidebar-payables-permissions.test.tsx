// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Payables, payroll and check links follow the member's permissions: a
// view-only member keeps the lists but is not offered the pages whose route
// asks for create or update (Pay Bills, Write Check, Print Checks, ...),
// neither in the menu nor under "+ New".

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent } from '@testing-library/react';
import { renderRoute } from '../../test-utils';

const perms = { viewOnly: false };
vi.mock('../../hooks/useSimpleMode', () => ({ useSimpleMode: () => ({ restricted: false, simpleMode: false, ready: true }) }));
vi.mock('../../api/hooks/useAuth', () => ({
  useMe: () => ({ data: { user: { id: 'u1', email: 'b@example.com', isSuperAdmin: false, role: 'bookkeeper', userType: 'staff' }, branding: { appName: 'Vibe MyBooks', isCustomName: false } } }),
  useLogout: () => ({ mutate: vi.fn() }),
}));
vi.mock('../../api/hooks/usePermissions', () => ({
  usePermissions: () => ({ can: (_resource: string, action: string = 'read') => !perms.viewOnly || action === 'read', ready: true }),
}));
vi.mock('../../api/hooks/useFirms', () => ({ useFirms: () => ({ data: { firms: [] } }) }));
vi.mock('./CompanySwitcher', () => ({ CompanySwitcher: () => null }));
vi.mock('./PracticeGroup', () => ({ PracticeGroup: () => null }));
vi.mock('./FirmGroup', () => ({ FirmGroup: () => null }));
vi.mock('./SidebarDisplayControls', () => ({ SidebarDisplayControls: () => null }));

const { Sidebar } = await import('./Sidebar');

beforeEach(() => { window.localStorage.clear(); perms.viewOnly = false; });

function expandAll() {
  for (const b of screen.queryAllByRole('button').filter((x) => x.getAttribute('aria-expanded') === 'false')) fireEvent.click(b);
}
function newMenuLabels(): string[] {
  fireEvent.click(screen.getByRole('button', { name: /New/ }));
  return ['Expense', 'Bill', 'Vendor Credit', 'Pay Bills', 'Deposit', 'Transfer', 'Cash Sale', 'Invoice', 'Write Check', 'Journal Entry']
    .filter((l) => screen.queryByRole('button', { name: l }) !== null);
}

const WRITE_LINKS = ['Pay Bills', 'Import Payroll', 'Account Mapping', 'Write Check', 'Print Checks', 'Printed Checks'];

describe('sidebar: payables, payroll and checks by permission', () => {
  it('a member with full access sees every link, with the mapping and printed-check pages in the menu', () => {
    renderRoute(<Sidebar />);
    expandAll();
    for (const name of [...WRITE_LINKS, 'Bills', 'Vendor Credits', 'Import History']) {
      expect(screen.getByRole('link', { name }), name).toBeInTheDocument();
    }
    expect(screen.getByRole('link', { name: 'Account Mapping' })).toHaveAttribute('href', '/settings/payroll-accounts');
    expect(screen.getByRole('link', { name: 'Printed Checks' })).toHaveAttribute('href', '/checks/printed');
    expect(newMenuLabels()).toEqual(expect.arrayContaining(['Bill', 'Vendor Credit', 'Pay Bills', 'Write Check']));
  });

  it('a view-only member keeps the lists and loses the write pages', () => {
    perms.viewOnly = true;
    renderRoute(<Sidebar />);
    expandAll();
    for (const name of ['Bills', 'Vendor Credits', 'Import History']) {
      expect(screen.getByRole('link', { name }), name).toBeInTheDocument();
    }
    for (const name of WRITE_LINKS) expect(screen.queryByRole('link', { name }), name).toBeNull();
    const menu = newMenuLabels();
    for (const label of ['Bill', 'Vendor Credit', 'Pay Bills', 'Write Check']) expect(menu, label).not.toContain(label);
    expect(menu).toContain('Expense');
  });
});
