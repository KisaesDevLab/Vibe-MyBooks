// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// "New Company" is the only create option in the company switcher. "New
// Business (separate books)" stays hidden even when the server would allow it.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { renderRoute } from '../../test-utils';

const meState: { data: unknown } = { data: undefined };
const apiClient = vi.fn();
vi.mock('../../api/client', () => ({ apiClient: (...args: unknown[]) => apiClient(...args), setTokens: vi.fn() }));
vi.mock('../../api/hooks/useAuth', () => ({ useMe: () => meState }));
const firmsState: { data: unknown } = { data: undefined };
vi.mock('../../api/hooks/useFirms', () => ({ useFirms: () => firmsState }));
vi.mock('../../api/hooks/useCoaTemplateOptions', () => ({ useCoaTemplateOptions: () => [{ value: 'general_business', label: 'General' }] }));
vi.mock('../../providers/CompanyProvider', () => ({
  useCompanyContext: () => ({
    activeCompanyId: 'c1', activeCompanyName: 'Acme', companies: [{ id: 'c1', businessName: 'Acme' }],
    setActiveCompany: vi.fn(), refreshCompanies: vi.fn(), clearActiveCompany: vi.fn(),
  }),
}));

const { CompanySwitcher } = await import('./CompanySwitcher');

const firm = (myRole: string, id = 'f1') => ({ id, name: `Firm ${id}`, slug: id, isActive: true, myRole });
const me = (role: string, isSuperAdmin = false) => ({ user: { id: 'u1', role, isSuperAdmin }, accessibleTenants: [], activeTenantId: 't1' });

function open() {
  renderRoute(<CompanySwitcher />);
  fireEvent.click(screen.getByRole('button', { name: /Acme/ }));
}

beforeEach(() => {
  firmsState.data = { firms: [firm('firm_staff')] };
  apiClient.mockReset();
  apiClient.mockResolvedValue({ allowed: true, used: 1, limit: 3 });
});

describe('company switcher — create options', () => {
  it.each([
    ['accountant', 'firm_staff'], ['owner', 'firm_staff'], ['readonly', 'firm_staff'], ['owner', 'firm_admin'], ['bookkeeper', 'firm_readonly'],
  ])('%s in the open client, %s of the firm: sees only New Company', (role, firmRole) => {
    meState.data = me(role);
    firmsState.data = { firms: [firm(firmRole)] };
    open();
    expect(screen.getAllByRole('button', { name: /^New / }).map((b) => b.textContent)).toEqual(['New Company']);
  });

  it('a super admin with no firm sees only New Company', () => {
    meState.data = me('owner', true);
    firmsState.data = { firms: [] };
    open();
    expect(screen.getAllByRole('button', { name: /^New / }).map((b) => b.textContent)).toEqual(['New Company']);
  });

  it.each([['owner', []], ['accountant', []], ['owner', [firm('firm_readonly')]]])('%s with firms %j sees no create option, and eligibility is not asked', (role, firms) => {
    meState.data = me(role);
    firmsState.data = { firms };
    open();
    expect(screen.queryByRole('button', { name: /^New / })).toBeNull();
    expect(apiClient).not.toHaveBeenCalled();
  });

  it('New Company creates a client company', async () => {
    meState.data = me('accountant');
    open();
    fireEvent.click(screen.getByRole('button', { name: 'New Company' }));
    expect(screen.getByRole('heading', { name: 'New Company' })).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Beta LLC' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(apiClient).toHaveBeenCalledWith('/auth/create-client', expect.objectContaining({ method: 'POST' })));
  });
});
