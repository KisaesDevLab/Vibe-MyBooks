// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// One menu entry is highlighted per page. A path nested under another
// menu path (Batch Entry under Transactions, Bank Deposit under Banking)
// takes the highlight; the parent keeps it for its own pages.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';
import { renderRoute } from '../../test-utils';

const meState: { data: unknown } = {
  data: { user: { id: 'u1', email: 't@example.com', isSuperAdmin: false, role: 'owner', userType: 'staff' }, branding: { appName: 'Vibe MyBooks', isCustomName: false } },
};
vi.mock('../../api/hooks/useAuth', () => ({ useMe: () => meState, useLogout: () => ({ mutate: vi.fn() }) }));
vi.mock('../../api/hooks/usePermissions', () => ({ usePermissions: () => ({ can: () => true }) }));
vi.mock('../../api/hooks/useFirms', () => ({ useFirms: () => ({ data: { firms: [] } }) }));
vi.mock('./CompanySwitcher', () => ({ CompanySwitcher: () => null }));
vi.mock('./PracticeGroup', () => ({ PracticeGroup: () => null }));
vi.mock('./FirmGroup', () => ({ FirmGroup: () => null }));
vi.mock('./SidebarDisplayControls', () => ({ SidebarDisplayControls: () => null }));

const { Sidebar, nestedMenuPaths, shadowedByNested } = await import('./Sidebar');

beforeEach(() => { window.localStorage.clear(); });

const highlighted = () => screen.getAllByRole('link').filter((a) => a.classList.contains('sidebar-active')).map((a) => a.textContent?.trim());

describe('sidebar highlight', () => {
  it('finds the menu paths nested under a parent', () => {
    expect(nestedMenuPaths('/transactions')).toEqual(expect.arrayContaining(['/transactions/batch', '/transactions/journal-templates/enter']));
    expect(nestedMenuPaths('/banking')).toContain('/banking/deposit');
    expect(nestedMenuPaths('/')).toEqual([]);
    expect(nestedMenuPaths('/payroll/import')).toEqual([]);
  });

  it('a nested path owns its pages and below; the parent keeps everything else', () => {
    const nested = nestedMenuPaths('/transactions');
    expect(shadowedByNested('/transactions/batch', nested)).toBe(true);
    expect(shadowedByNested('/transactions/journal-templates/enter', nested)).toBe(true);
    expect(shadowedByNested('/transactions/abc-123', nested)).toBe(false);
    expect(shadowedByNested('/transactions/new/expense', nested)).toBe(false);
  });

  it('on Batch Entry only Batch Entry is highlighted', () => {
    renderRoute(<Sidebar />, { route: '/transactions/batch', path: '*' });
    expect(highlighted()).toEqual(['Batch Entry']);
    expect(screen.getByRole('link', { name: 'Transactions' })).toHaveAttribute('aria-current', 'false');
  });

  it('a transaction detail page still highlights Transactions', () => {
    renderRoute(<Sidebar />, { route: '/transactions/abc-123', path: '*' });
    expect(highlighted()).toEqual(['Transactions']);
  });
});
