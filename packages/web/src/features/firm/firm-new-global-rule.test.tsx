// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Firm → Rules: a firm admin can start a Global rule (choose the client it
// is written at, then the builder opens there on Global) and match an
// existing Global rule at the other clients.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import type { ConditionalRule } from '@kis-books/shared';
import { renderRoute } from '../../test-utils';

const { navFn, switchFn, state } = vi.hoisted(() => ({
  navFn: vi.fn(),
  switchFn: vi.fn(async () => {}),
  state: { firmRole: 'firm_admin' as string | null, rules: [] as unknown[] },
}));

vi.mock('react-router-dom', async (orig) => ({
  ...(await orig<typeof import('react-router-dom')>()),
  useNavigate: () => navFn,
}));
vi.mock('../../api/hooks/useConditionalRules', () => ({
  // The active client's firm role differs on purpose: the page must use the firm's own (myRole).
  useConditionalRules: () => ({ data: { rules: state.rules, firmRole: null }, isLoading: false }),
  useTenantOverrides: () => ({ data: { overrides: [{ ruleId: 'fork-1', tenantId: 'tB', updatedAt: '2026-11-30T00:00:00.000Z' }] }, isLoading: false }),
}));
vi.mock('../../api/hooks/useFirms', () => ({
  useFirm: () => ({ data: { name: 'Rivera & Lane CPAs', myRole: state.firmRole } }),
  useFirmTenants: () => ({ isLoading: false, isError: false, data: { assignments: [
    { tenantId: 'tA', tenantName: 'Demo Bookkeeping Co', isActive: true },
    { tenantId: 'tB', tenantName: 'Birch Studio', isActive: true },
    { tenantId: 'tC', tenantName: 'Cedar Dental', isActive: true }, // the user does not work it
    { tenantId: 'tD', tenantName: 'Dogwood Farm', isActive: false }, // no longer managed
  ] } }),
}));
vi.mock('../../api/hooks/useAuth', () => ({
  useMe: () => ({ isLoading: false, data: {
    user: { tenantId: 'tA' }, activeTenantId: 'tA',
    accessibleTenants: [{ tenantId: 'tA', tenantName: 'Demo' }, { tenantId: 'tB', tenantName: 'Birch' }, { tenantId: 'tD', tenantName: 'Dogwood' }],
  } }),
}));
vi.mock('../../hooks/useSwitchAndOpen', () => ({ useSwitchAndOpen: () => switchFn }));
vi.mock('../practice/rules/GlobalMatchModal', () => ({
  GlobalMatchModal: ({ rule }: { rule: { name: string } }) => <div data-testid="match-modal">{rule.name}</div>,
}));
vi.mock('./FirmTabs', () => ({ FirmTabs: () => null }));

const { FirmRulesPage } = await import('./FirmRulesPage');

const globalRule = { id: 'g1', name: 'City Power → Utilities', scope: 'global_firm', priority: 100, ownerFirmId: 'f1' } as unknown as ConditionalRule;
const otherFirmRule = { id: 'g2', name: 'Other firm rule', scope: 'global_firm', priority: 110, ownerFirmId: 'f2' } as unknown as ConditionalRule;
const open = () => renderRoute(<FirmRulesPage />, { route: '/firm/f1/rules', path: '/firm/:firmId/rules' });

beforeEach(() => {
  navFn.mockClear();
  switchFn.mockClear();
  state.firmRole = 'firm_admin';
  state.rules = [globalRule];
});

describe('Firm → Rules: New global rule', () => {
  it('asks which client to write it at: the firm\'s active clients the admin works, current first choice', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: /New global rule/ }));
    const dialog = screen.getByRole('dialog', { name: 'New global rule' });
    const select = within(dialog).getByLabelText('Client to write the rule at') as HTMLSelectElement;
    expect([...select.options].map((o) => o.textContent)).toEqual(['Choose a client…', 'Birch Studio', 'Demo Bookkeeping Co (current)']);
    expect(select.value).toBe('tA');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Continue' }));
    expect(navFn).toHaveBeenCalledWith('/practice/rules?new=global');
    expect(switchFn).not.toHaveBeenCalled();
  });

  it('switches to another client first', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: /New global rule/ }));
    const dialog = screen.getByRole('dialog', { name: 'New global rule' });
    fireEvent.change(within(dialog).getByLabelText('Client to write the rule at'), { target: { value: 'tB' } });
    expect(within(dialog).getByText('You will switch to this client.')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Continue' }));
    expect(switchFn).toHaveBeenCalledWith('tB', '/practice/rules?new=global');
    expect(navFn).not.toHaveBeenCalled();
  });

  it('opens the match step for an existing Global rule and names the clients that forked it', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Match City Power → Utilities at clients' }));
    expect(screen.getByTestId('match-modal')).toHaveTextContent('City Power → Utilities');
    fireEvent.click(screen.getByText('City Power → Utilities', { selector: 'span' }));
    expect(screen.getByText('Client forks (1)')).toBeInTheDocument();
    expect(screen.getByText('Birch Studio')).toBeInTheDocument();
  });

  it('offers Match only on rules this firm owns', () => {
    state.rules = [globalRule, otherFirmRule];
    open();
    expect(screen.getByRole('button', { name: 'Match City Power → Utilities at clients' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Match Other firm rule at clients' })).toBeNull();
  });

  it('shows neither action to firm staff, and says "client" not "tenant"', () => {
    state.firmRole = 'firm_staff';
    state.rules = [];
    open();
    expect(screen.queryByRole('button', { name: /New global rule/ })).toBeNull();
    expect(screen.getByText(/A firm admin can create one, or promote a\s+Firm rule from Practice → Rules at one of your clients\./)).toBeInTheDocument();
    expect(screen.queryByText(/tenant/i)).toBeNull();
  });
});
