// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Firm → Rules → Suggested: run on demand; firm admins change the settings
// (saved, then run again), create a Global rule from a suggestion or dismiss
// it; staff see the list read-only. An engine without the feature says so.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import { renderRoute } from '../../test-utils';
import type { GlobalSuggestion, GlobalSuggestionsResponse } from '../../api/hooks/useGlobalRuleSuggestions';

const { state, saveFn, dismissFn, restoreFn, refetchFn, navFn, switchFn } = vi.hoisted(() => ({
  state: {
    run: false,
    data: undefined as GlobalSuggestionsResponse | undefined,
    error: null as unknown,
  },
  saveFn: vi.fn(async () => ({})),
  dismissFn: vi.fn(async () => ({})),
  restoreFn: vi.fn(async () => ({})),
  refetchFn: vi.fn(),
  navFn: vi.fn(),
  switchFn: vi.fn(async () => {}),
}));

vi.mock('../../api/hooks/useGlobalRuleSuggestions', async (orig) => ({
  ...(await orig<typeof import('../../api/hooks/useGlobalRuleSuggestions')>()),
  useGlobalRuleSuggestions: (_firmId: string, _limit: number, run: boolean) => {
    state.run = run;
    return run
      ? { isLoading: false, isFetching: false, data: state.data, error: state.error, refetch: refetchFn }
      : { isLoading: false, isFetching: false, data: undefined, error: null, refetch: refetchFn };
  },
  useSaveSuggestionSettings: () => ({ mutateAsync: saveFn, isPending: false }),
  useDismissGlobalSuggestion: () => ({ mutateAsync: dismissFn, isPending: false }),
  useRestoreGlobalSuggestions: () => ({ mutateAsync: restoreFn, isPending: false }),
}));
vi.mock('react-router-dom', async (orig) => ({
  ...(await orig<typeof import('react-router-dom')>()),
  useNavigate: () => navFn,
}));
vi.mock('../../api/hooks/useConditionalRules', () => ({
  useConditionalRules: () => ({ data: { rules: [], firmRole: null }, isLoading: false }),
  useTenantOverrides: () => ({ data: { overrides: [] }, isLoading: false }),
}));
vi.mock('../../api/hooks/useFirms', () => ({
  useFirm: () => ({ data: { name: 'Rivera & Lane CPAs', myRole: 'firm_admin' } }),
  useFirmTenants: () => ({ isLoading: false, isError: false, data: { assignments: [
    { tenantId: 'tA', tenantName: 'Demo Bookkeeping Co', isActive: true },
    { tenantId: 'tB', tenantName: 'Birch Studio', isActive: true },
    { tenantId: 'tC', tenantName: 'Cedar Dental', isActive: true },
  ] } }),
}));
vi.mock('../../api/hooks/useAuth', () => ({
  useMe: () => ({ isLoading: false, data: {
    user: { tenantId: 'tA' }, activeTenantId: 'tA',
    accessibleTenants: [{ tenantId: 'tA' }, { tenantId: 'tB' }, { tenantId: 'tC' }],
  } }),
}));
vi.mock('../../hooks/useSwitchAndOpen', () => ({ useSwitchAndOpen: () => switchFn }));
vi.mock('../practice/rules/GlobalMatchModal', () => ({ GlobalMatchModal: () => null }));
vi.mock('./FirmTabs', () => ({ FirmTabs: () => null }));

const { FirmRulesPage } = await import('./FirmRulesPage');
const { settingsErrors } = await import('./GlobalRuleSuggestionsPanel');

const settings = { minClients: 5, months: 12, minLines: 3, agreementPct: 80, nameMatchPct: 70, minAmount: '5.00' };

const suggestion: GlobalSuggestion = {
  id: 'city power & light|tag:expense:standard:utilities',
  keyText: 'city power & light',
  condition: { type: 'leaf', field: 'descriptor', operator: 'contains', value: 'city power & light' },
  accountKey: 'tag:expense:standard:utilities',
  accountType: 'expense',
  tag: { kind: 'standard', key: 'utilities' },
  referenceName: 'Utilities',
  clientCount: 2,
  lineCount: 6,
  otherClients: 1,
  otherLines: 3,
  clients: [
    { tenantId: 'tB', tenantName: 'Birch Studio', accountId: 'b-util', accountName: 'Utilities', accountNumber: '6600', matchedBy: 'reference', namePercent: null, matchingLines: 3, agreeingLines: 3, agreementPct: 100, candidateLines: 3, hasRule: false },
    { tenantId: 'tC', tenantName: 'Cedar Dental', accountId: 'c-elec', accountName: 'Electric & Gas', accountNumber: null, matchedBy: 'tag', namePercent: null, matchingLines: 4, agreeingLines: 3, agreementPct: 75, candidateLines: 4, hasRule: true },
  ],
};

const response = (over: Partial<GlobalSuggestionsResponse> = {}): GlobalSuggestionsResponse => ({
  settings, settingsSaved: false, canEdit: true, clientsAnalysed: 3, truncated: false, dismissedCount: 0,
  suggestions: [suggestion], total: 1, limit: 25, offset: 0, ...over,
});

const openSuggested = () => {
  renderRoute(<FirmRulesPage />, { route: '/firm/f1/rules', path: '/firm/:firmId/rules' });
  fireEvent.click(screen.getByRole('tab', { name: 'Suggested' }));
};

beforeEach(() => {
  state.data = response();
  state.error = null;
  for (const f of [saveFn, dismissFn, restoreFn, refetchFn, navFn, switchFn]) f.mockClear();
  sessionStorage.clear();
});

describe('Firm → Rules → Suggested', () => {
  it('runs only when asked, then lists each suggestion with its clients', () => {
    openSuggested();
    expect(state.run).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Find suggestions' }));
    expect(state.run).toBe(true);
    const row = screen.getByTestId('suggestion');
    expect(row).toHaveTextContent('Description contains “city power & light” → Utilities (standard tag utilities)');
    expect(row).toHaveTextContent('2 clients · 6 lines');
    expect(row).toHaveTextContent('Also fires at 1 client that codes it differently (3 lines)');
    fireEvent.click(within(row).getByRole('button', { name: 'Clients for "city power & light"' }));
    expect(within(row).getByText('Cedar Dental').closest('tr')).toHaveTextContent('Electric & GasTag3 of 475%');
    expect(within(row).getByText('has a rule')).toBeInTheDocument();
  });

  it('a firm admin saves settings on an explicit action, with the bounds checked', async () => {
    openSuggested();
    fireEvent.click(screen.getByRole('button', { name: 'Find suggestions' }));
    const save = screen.getByRole('button', { name: 'Save and run again' });
    expect(save).toBeDisabled(); // nothing changed
    fireEvent.change(screen.getByLabelText('Clients'), { target: { value: '1' } });
    expect(save).toBeDisabled();
    expect(screen.getByText('2–50')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Clients'), { target: { value: '3' } });
    fireEvent.change(screen.getByLabelText('Minimum amount'), { target: { value: '10' } });
    expect(saveFn).not.toHaveBeenCalled(); // not per keystroke
    fireEvent.click(save);
    expect(saveFn).toHaveBeenCalledWith({ ...settings, minClients: 3, minAmount: '10.00' });
  });

  it('staff see the list and the settings read-only', () => {
    state.data = response({ canEdit: false });
    openSuggested();
    fireEvent.click(screen.getByRole('button', { name: 'Find suggestions' }));
    expect(screen.getByTestId('suggestion-settings-readonly')).toHaveTextContent('5+ clients · last 12 months');
    expect(screen.queryByLabelText('Clients')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Create global rule' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Dismiss' })).toBeNull();
  });

  it('dismisses a suggestion and can show dismissed ones again', () => {
    state.data = response({ dismissedCount: 2 });
    openSuggested();
    fireEvent.click(screen.getByRole('button', { name: 'Find suggestions' }));
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(dismissFn).toHaveBeenCalledWith(suggestion);
    fireEvent.click(screen.getByRole('button', { name: 'Show dismissed again' }));
    expect(restoreFn).toHaveBeenCalled();
  });

  it("creates a rule at one of the suggestion's clients, handing each client's account to the match step", () => {
    openSuggested();
    fireEvent.click(screen.getByRole('button', { name: 'Find suggestions' }));
    fireEvent.click(screen.getByRole('button', { name: 'Create global rule' }));
    const dialog = screen.getByRole('dialog', { name: 'New global rule' });
    const select = within(dialog).getByLabelText('Client to write the rule at') as HTMLSelectElement;
    // Only the suggestion's clients (not the current client, which has no evidence).
    expect([...select.options].map((o) => o.value)).toEqual(['', 'tB', 'tC']);
    fireEvent.change(select, { target: { value: 'tC' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Continue' }));
    expect(switchFn).toHaveBeenCalledWith('tC', '/practice/rules?new=global&contains=city+power+%26+light&account=c-elec');
    expect(JSON.parse(sessionStorage.getItem('kis.globalRuleSuggestion')!)).toEqual({
      keyText: 'city power & light',
      accounts: { tB: { id: 'b-util', name: 'Utilities' }, tC: { id: 'c-elec', name: 'Electric & Gas' } },
    });
  });

  it('empty, unavailable and error states', () => {
    state.data = response({ suggestions: [], total: 0 });
    openSuggested();
    fireEvent.click(screen.getByRole('button', { name: 'Find suggestions' }));
    expect(screen.getByTestId('suggestions-empty')).toHaveTextContent('No payee reaches 5 clients');
  });

  it('says when the engine has no suggestions', async () => {
    const { ApiError } = await import('../../api/client');
    state.data = undefined;
    state.error = new ApiError('Not found', 'NOT_FOUND', undefined, 404);
    openSuggested();
    fireEvent.click(screen.getByRole('button', { name: 'Find suggestions' }));
    expect(screen.getByTestId('suggestions-unavailable')).toBeInTheDocument();
  });

  it('offers Retry on another error', () => {
    state.data = undefined;
    state.error = new Error('boom');
    openSuggested();
    fireEvent.click(screen.getByRole('button', { name: 'Find suggestions' }));
    fireEvent.click(screen.getByRole('button', { name: /Retry/ }));
    expect(refetchFn).toHaveBeenCalled();
  });
});

describe('settingsErrors', () => {
  it('checks each bound', () => {
    expect(settingsErrors(settings)).toEqual({});
    expect(Object.keys(settingsErrors({ ...settings, months: 37, nameMatchPct: 49, minAmount: '5.001' })).sort())
      .toEqual(['minAmount', 'months', 'nameMatchPct']);
    expect(settingsErrors({ ...settings, minLines: Number.NaN })).toHaveProperty('minLines');
  });
});
