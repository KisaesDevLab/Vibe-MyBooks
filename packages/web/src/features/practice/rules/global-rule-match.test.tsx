// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Promote to Global with ranked matches (engine #146): each other client's
// accounts and vendors are listed best first with a %, an exact match is
// pre-selected, and only picks that change what a client uses today are
// saved, before the rule is promoted.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ConditionalRule } from '@kis-books/shared';
import type { MatchClient, MatchPreview } from '../../../api/hooks/useGlobalRuleMatch';

const calls: string[] = [];
const promote = vi.fn(async () => { calls.push('promote'); });
const save = vi.fn(async (_input: unknown) => { calls.push('save'); return { saved: 1 }; });
let preview: { data?: MatchPreview; error?: Error | null; isLoading?: boolean } = {};

vi.mock('../../../api/hooks/useConditionalRules', () => ({
  usePromoteConditionalRule: () => ({ mutateAsync: promote, isPending: false }),
}));
vi.mock('../../../api/hooks/useAccounts', () => ({
  useAccounts: () => ({ data: { total: 1, data: [{ id: 'src-util', name: 'Utilities', systemTag: null }] } }),
}));
vi.mock('../../../api/hooks/useGlobalRuleMatch', async (orig) => ({
  ...(await orig<typeof import('../../../api/hooks/useGlobalRuleMatch')>()),
  useGlobalMatchPreview: () => [{ isFetching: false, refetch: vi.fn(), error: null, isLoading: false, ...preview }],
  useSaveGlobalMatches: () => ({ mutateAsync: save, isPending: false }),
}));

const { PromoteRuleModal } = await import('./PromoteRuleModal');
const { changedChoices, defaultChoice } = await import('./GlobalMatchPanel');
const { GlobalMatchModal } = await import('./GlobalMatchModal');

const rule = {
  id: 'r1', name: 'City Power → Utilities', scope: 'tenant_firm',
  actions: [{ type: 'set_account', accountId: 'src-util' }, { type: 'set_vendor', vendorId: 'src-ven' }],
} as unknown as ConditionalRule;

const clientB: MatchClient = {
  tenantId: 'tB', tenantName: 'Birch Studio', canSave: true,
  targets: [
    { kind: 'account', sourceId: 'src-util', current: { via: 'none' }, candidates: [
      { id: 'b-util', name: 'Utilities', accountNumber: '62600', percent: 100 },
      { id: 'b-elec', name: 'Utilities - Electric', accountNumber: '96610', percent: 74 },
    ] },
    { kind: 'vendor', sourceId: 'src-ven', current: { via: 'create' }, candidates: [
      { id: 'b-ven', name: 'City Power and Light Co', accountNumber: null, percent: 81 },
    ] },
  ],
};
const clientC: MatchClient = {
  tenantId: 'tC', tenantName: 'Cedar Dental', canSave: false,
  targets: [
    { kind: 'account', sourceId: 'src-util', current: { via: 'tag', id: 'c-util', name: 'Utilities' }, candidates: [
      { id: 'c-util', name: 'Utilities', accountNumber: '6200', percent: 100 },
    ] },
    { kind: 'vendor', sourceId: 'src-ven', current: { via: 'name', id: 'c-ven', name: 'City Power & Light' }, candidates: [] },
  ],
};
const data = (clients: MatchClient[]): MatchPreview => ({
  ruleId: 'r1', total: clients.length, limit: 25, offset: 0, clients,
  sources: [
    { kind: 'account', sourceId: 'src-util', tenantId: 'tA', name: 'Utilities', accountNumber: '96600', accountType: 'expense', matchText: 'Utilities' },
    { kind: 'vendor', sourceId: 'src-ven', tenantId: 'tA', name: 'City Power & Light', accountNumber: null, accountType: null, matchText: 'City Power & Light' },
  ],
});

beforeEach(() => {
  calls.length = 0;
  promote.mockClear();
  save.mockClear();
  preview = { data: data([clientB, clientC]) };
});

const confirmBox = () => fireEvent.click(screen.getByRole('checkbox'));

describe('Promote to Global with ranked matches', () => {
  it('lists each client\'s candidates best first with a percent and what it uses today', () => {
    render(<PromoteRuleModal rule={rule} onClose={() => {}} />);
    const panel = screen.getByTestId('global-match-panel');
    const util = within(panel).getByLabelText('Birch Studio: Utilities') as HTMLSelectElement;
    expect([...util.options].map((o) => o.textContent)).toEqual([
      'Keep: Skipped (not mapped)', 'Utilities · 62600 — 100%', 'Utilities - Electric · 96610 — 74%',
    ]);
    expect(util.value).toBe('b-util'); // exact match pre-selected
    const ven = within(panel).getByLabelText('Birch Studio: City Power & Light') as HTMLSelectElement;
    expect(ven.value).toBe(''); // 81% waits for a pick
    expect(ven.options[0]!.textContent).toBe('Keep: Creates "City Power & Light" at this client');
    expect(within(panel).getByLabelText('Cedar Dental: Utilities')).toBeDisabled();
    expect(within(panel).getByText('Standard tag: Utilities')).toBeInTheDocument();
    expect(within(panel).getAllByText('You do not have banking permission at this client.')).toHaveLength(2);
    expect(within(panel).getByText(/every Firm or Global rule that sets the same account or vendor/)).toBeInTheDocument();
  });

  it('saves only the picks that change something, then promotes', async () => {
    render(<PromoteRuleModal rule={rule} onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText('Birch Studio: City Power & Light'), { target: { value: 'b-ven' } });
    confirmBox();
    fireEvent.click(screen.getByRole('button', { name: 'Save 2 matches and promote' }));
    await waitFor(() => expect(promote).toHaveBeenCalled());
    expect(calls).toEqual(['save', 'promote']);
    expect(save).toHaveBeenCalledWith({ ruleId: 'r1', choices: [
      { tenantId: 'tB', kind: 'account', sourceId: 'src-util', targetId: 'b-util' },
      { tenantId: 'tB', kind: 'vendor', sourceId: 'src-ven', targetId: 'b-ven' },
    ] });
  });

  it('does not promote when saving the matches fails', async () => {
    save.mockRejectedValueOnce(new Error('Vendor not found in this client'));
    render(<PromoteRuleModal rule={rule} onClose={() => {}} />);
    confirmBox();
    fireEvent.click(screen.getByRole('button', { name: 'Save 1 match and promote' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Matches not saved, so the rule was not promoted: Vendor not found in this client');
    expect(promote).not.toHaveBeenCalled();
  });

  it('promotes with nothing to save when every pick is kept', async () => {
    render(<PromoteRuleModal rule={rule} onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText('Birch Studio: Utilities'), { target: { value: '' } });
    confirmBox();
    fireEvent.click(screen.getByRole('button', { name: 'Promote to Global' }));
    await waitFor(() => expect(promote).toHaveBeenCalled());
    expect(save).not.toHaveBeenCalled();
  });

  it('shows loading, error with retry, and the no-other-clients state', () => {
    preview = { isLoading: true };
    const { unmount } = render(<PromoteRuleModal rule={rule} onClose={() => {}} />);
    expect(screen.getByTestId('global-match-loading')).toBeInTheDocument();
    unmount();
    preview = { error: Object.assign(new Error('Server error'), { name: 'ApiError', status: 500 }) };
    const r2 = render(<PromoteRuleModal rule={rule} onClose={() => {}} />);
    expect(screen.getByText(/Could not load the matches at your other clients: Server error/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Retry/ })).toBeInTheDocument();
    r2.unmount();
    preview = { data: data([]) };
    render(<PromoteRuleModal rule={rule} onClose={() => {}} />);
    expect(screen.getByTestId('global-match-empty')).toBeInTheDocument();
  });
});

describe('pre-selection and changed rows', () => {
  it('keeps an existing mapping and never re-sends what a client already uses', () => {
    const mapped = { kind: 'account' as const, sourceId: 's', current: { via: 'mapping' as const, id: 'x', name: 'X' }, candidates: [{ id: 'y', name: 'Y', accountNumber: null, percent: 100 }] };
    expect(defaultChoice(mapped)).toBe('');
    const tagged = { kind: 'account' as const, sourceId: 's', current: { via: 'tag' as const, id: 'y', name: 'Y' }, candidates: [{ id: 'y', name: 'Y', accountNumber: null, percent: 100 }] };
    expect(defaultChoice(tagged)).toBe('');
    const client: MatchClient = { tenantId: 't', tenantName: 'T', canSave: true, targets: [tagged] };
    expect(changedChoices([client], { 't|account:s': 'y' })).toEqual([]);
  });
});

describe('GlobalMatchModal (a rule that is already Global)', () => {
  it('saves the changed picks and closes', async () => {
    const onClose = vi.fn();
    render(<GlobalMatchModal rule={{ id: 'r1', name: 'City Power → Utilities' }} onClose={onClose} />);
    expect(screen.getByRole('dialog', { name: 'Match City Power → Utilities at your other clients' })).toBeInTheDocument();
    expect(screen.getByText(/Nothing is saved until you save\./)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save 1 match' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(save).toHaveBeenCalledWith({ ruleId: 'r1', choices: [{ tenantId: 'tB', kind: 'account', sourceId: 'src-util', targetId: 'b-util' }] });
    expect(promote).not.toHaveBeenCalled();
  });

  it('points to Client Rules Overview when the engine has no ranked matching', () => {
    preview = { error: Object.assign(new Error('Not found'), { name: 'ApiError', status: 404 }) };
    render(<GlobalMatchModal rule={{ id: 'r1', name: 'X' }} onClose={() => {}} />);
    expect(screen.getByTestId('global-match-unavailable')).toHaveTextContent('Practice → Client Rules Overview');
  });
});

describe('GlobalMatchModal from a suggested Global rule', () => {
  it('pre-selects the suggestion where the client has nothing, labels it, and offers an unranked one', () => {
    preview = { data: data([clientB, clientC]) };
    render(
      <GlobalMatchModal
        rule={{ id: 'r1', name: 'City Power & Light' }}
        preselect={{ sourceId: 'src-util', accounts: { tB: { id: 'b-elec', name: 'Utilities - Electric' }, tC: { id: 'c-elec', name: 'Electric' } } }}
        onClose={() => {}}
      />,
    );
    expect(screen.getByTestId('global-match-suggested')).toBeInTheDocument();
    const birch = screen.getByLabelText('Birch Studio: Utilities') as HTMLSelectElement;
    expect(birch.value).toBe('b-elec'); // ranked at 74%, pre-selected over nothing
    expect(within(birch).getByRole('option', { name: /Utilities - Electric · 96610 — 74% \(suggested\)/ })).toBeInTheDocument();
    // Cedar resolves by tag today: kept, and the unranked suggestion is offered.
    const cedar = screen.getByLabelText('Cedar Dental: Utilities') as HTMLSelectElement;
    expect(cedar.value).toBe('');
    expect(within(cedar).getByRole('option', { name: 'Suggested: Electric' })).toBeInTheDocument();
    // The vendor is untouched.
    expect((screen.getByLabelText('Birch Studio: City Power & Light') as HTMLSelectElement).value).toBe('');
  });
});
