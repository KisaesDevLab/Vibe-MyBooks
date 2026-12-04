// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// The match step for a rule made from a suggested Global rule: each client's
// account from the suggestion is pre-selected for the rule's account, but a
// client's existing mapping is kept and vendors are untouched.

import { describe, it, expect } from 'vitest';
import { changedChoices, defaultChoice } from './GlobalMatchPanel';
import type { MatchClient, MatchClientTarget } from '../../../api/hooks/useGlobalRuleMatch';

const acct = (over: Partial<MatchClientTarget> = {}): MatchClientTarget => ({
  kind: 'account', sourceId: 'src-util', current: { via: 'create' },
  candidates: [{ id: 'b-util', name: 'Utilities', accountNumber: null, percent: 100 }], ...over,
});

describe('defaultChoice with a suggestion', () => {
  it("pre-selects the suggestion's account, even one the ranking does not list", () => {
    expect(defaultChoice(acct(), { id: 'b-elec' })).toBe('b-elec');
    expect(defaultChoice(acct({ candidates: [] }), { id: 'b-elec' })).toBe('b-elec');
  });
  it('keeps a mapping, and nothing to save when the client already uses it', () => {
    expect(defaultChoice(acct({ current: { via: 'mapping', id: 'b-x', name: 'X' } }), { id: 'b-elec' })).toBe('');
    expect(defaultChoice(acct({ current: { via: 'tag', id: 'b-elec', name: 'Electric' } }), { id: 'b-elec' })).toBe('');
  });
  it('a vendor is not pre-selected from the suggestion', () => {
    const vendor = acct({ kind: 'vendor', sourceId: 'src-v', candidates: [{ id: 'v1', name: 'City Power', accountNumber: null, percent: 90 }] });
    expect(defaultChoice(vendor, { id: 'b-elec' })).toBe('');
  });
});

describe('changedChoices with a suggestion', () => {
  it('saves the pre-selected accounts', () => {
    const clients: MatchClient[] = [
      { tenantId: 'tB', tenantName: 'Birch', canSave: true, targets: [acct()] },
      { tenantId: 'tC', tenantName: 'Cedar', canSave: true, targets: [acct({ current: { via: 'mapping', id: 'c-x', name: 'X' } })] },
    ] as MatchClient[];
    expect(changedChoices(clients, {}, { tB: { id: 'b-elec', name: 'Electric' }, tC: { id: 'c-elec', name: 'Electric' } }))
      .toEqual([{ tenantId: 'tB', kind: 'account', sourceId: 'src-util', targetId: 'b-elec' }]);
  });
});
