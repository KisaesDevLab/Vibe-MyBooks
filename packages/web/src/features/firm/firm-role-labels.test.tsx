// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Firm → Staff: the role pickers showed the codes ("firm_staff — author
// tenant_firm rules") and the invite said "a kis-books account".

import { describe, it, expect, vi } from 'vitest';
import { screen, fireEvent, within } from '@testing-library/react';
import { renderRoute } from '../../test-utils';

const idle = { mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false };
vi.mock('../../api/hooks/useAuth', () => ({
  useMe: () => ({ data: { user: { id: 'me', role: 'owner', isSuperAdmin: false } } }),
}));
vi.mock('../../api/hooks/useFirms', () => ({
  useFirm: () => ({ data: { id: 'f1', name: 'Rivera & Lane CPAs', myRole: 'firm_admin' } }),
  useFirms: () => ({ data: [] }),
  useFirmUsers: () => ({ isLoading: false, error: null, data: { users: [
    { id: 'fu1', userId: 'u1', email: 'owner@demo.example.com', displayName: 'Alex Rivera', firmRole: 'firm_admin', isActive: true },
  ] } }),
  useInviteFirmUser: () => idle,
  useUpdateFirmUser: () => idle,
  useRemoveFirmUser: () => idle,
  useStaffTenantAccess: () => ({ data: undefined, isLoading: false }),
  useSetStaffTenantAccess: () => idle,
  useFirmUserCapabilities: () => ({ data: undefined, isLoading: false, error: null }),
  useSetFirmUserCapabilities: () => idle,
  useFirmTenants: () => ({ isLoading: false, error: null, data: { assignments: [] } }),
  useAssignableTenants: () => ({ isLoading: false, data: { tenants: [{ tenantId: 't2', name: 'Placeholder Co', slug: 'placeholder-co' }] } }),
  useAssignTenantToFirm: () => idle,
  useUnassignTenantFromFirm: () => idle,
}));

const { FirmStaffPage } = await import('./FirmStaffPage');
const { FirmTenantsPage } = await import('./FirmTenantsPage');

describe('Firm managed tenants text', () => {
  it('names the rule tiers as the app shows them and opens Assign as a dialog', () => {
    renderRoute(<FirmTenantsPage />, { path: '/firm/:firmId/tenants', route: '/firm/f1/tenants' });
    expect(screen.getByText("Clients assigned to this firm get the firm's Firm and Global rules.")).toBeTruthy();
    expect(screen.queryByText(/tenant_firm|global_firm/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Assign tenant/ }));
    expect(screen.getByRole('dialog', { name: 'Assign tenant' })).toBeTruthy();
  });
});

describe('Firm staff role names', () => {
  it('names the roles for people in the roster and the invite', () => {
    renderRoute(<FirmStaffPage />, { path: '/firm/:firmId/staff', route: '/firm/f1/staff' });
    const roster = screen.getByRole('combobox', { name: 'Firm role for owner@demo.example.com' });
    expect(within(roster).getAllByRole('option').map((o) => o.textContent)).toEqual(['Firm admin', 'Staff', 'Read-only']);

    fireEvent.click(screen.getByRole('button', { name: /Invite staff/ }));
    expect(screen.getByText('The invitee must already have a Vibe MyBooks account.')).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Invite staff' })).toBeTruthy();
    const options = screen.getAllByRole('option').map((o) => o.textContent ?? '');
    expect(options).toContain('Staff — works assigned clients; writes firm rules');
    expect(options.some((t) => /firm_|tenant_firm/.test(t))).toBe(false);
  });
});
