// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Promote to Global: the dialog spoke of "system_tag rebinding" in general.
// It now names the accounts this rule sets that other clients cannot match.

import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { ConditionalRule } from '@kis-books/shared';

vi.mock('../../../api/hooks/useConditionalRules', () => ({
  usePromoteConditionalRule: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
// An engine without ranked matching (engine #146) answers 404: the plain dialog.
vi.mock('../../../api/hooks/useGlobalRuleMatch', async (orig) => ({
  ...(await orig<typeof import('../../../api/hooks/useGlobalRuleMatch')>()),
  useGlobalMatchPreview: () => [{
    data: undefined, isLoading: false, isFetching: false, refetch: vi.fn(),
    error: Object.assign(new Error('Not found'), { name: 'ApiError', status: 404 }),
  }],
  useSaveGlobalMatches: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock('../../../api/hooks/useAccounts', () => ({
  useAccounts: () => ({ data: { total: 2, data: [
    { id: 'a-util', name: 'Utilities', systemTag: null },
    { id: 'a-cash', name: 'Cash', systemTag: 'cash' },
    { id: 'a-office', name: 'Office Supplies', systemTag: null, standardTag: 'office_supplies' },
  ] } }),
}));

const { PromoteRuleModal, ruleTargetAccountIds } = await import('./PromoteRuleModal');

const rule = (actions: unknown, scope: ConditionalRule['scope'] = 'tenant_firm') =>
  ({ id: 'r1', name: 'City Power → Utilities', scope, actions }) as unknown as ConditionalRule;

describe('PromoteRuleModal', () => {
  it('collects account targets from plain, split and branch actions', () => {
    expect(ruleTargetAccountIds([
      { type: 'set_account', accountId: 'a' },
      { type: 'split_by_percentage', splits: [{ accountId: 'b', percent: 50 }, { accountId: 'a', percent: 50 }] },
      { type: 'if', then: [{ type: 'set_account', accountId: 'c' }], else: [] },
    ]).sort()).toEqual(['a', 'b', 'c']);
  });

  it('names an account without a standard tag when promoting to Global', () => {
    render(<PromoteRuleModal rule={rule([{ type: 'set_account', accountId: 'a-util' }])} onClose={() => {}} />);
    expect(screen.getByTestId('untagged-targets')).toHaveTextContent('Utilities has no standard tag. This rule uses it here as is; at your other clients it sets it only once mapped in Client Rules Overview.');
    expect(screen.queryByText(/system_tag/)).toBeNull();
    expect(screen.queryByTestId('global-match-panel')).toBeNull();
    expect(screen.getByRole('button', { name: 'Promote to Global' })).toBeInTheDocument();
  });

  it('says nothing extra when every target has a tag, or when promoting to Firm', () => {
    const { unmount } = render(<PromoteRuleModal rule={rule([{ type: 'set_account', accountId: 'a-cash' }])} onClose={() => {}} />);
    expect(screen.queryByTestId('untagged-targets')).toBeNull();
    unmount();
    // A starter-chart account with a standard tag (engine migration 0303).
    const second = render(<PromoteRuleModal rule={rule([{ type: 'set_account', accountId: 'a-office' }])} onClose={() => {}} />);
    expect(screen.queryByTestId('untagged-targets')).toBeNull();
    second.unmount();
    render(<PromoteRuleModal rule={rule([{ type: 'set_account', accountId: 'a-util' }], 'tenant_user')} onClose={() => {}} />);
    expect(screen.queryByTestId('untagged-targets')).toBeNull();
  });
});
