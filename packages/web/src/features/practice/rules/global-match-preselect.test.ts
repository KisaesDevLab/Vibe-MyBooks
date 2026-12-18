// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// The match step for a rule made from a suggested Global rule: each client's
// account from the suggestion is pre-selected for the account the rule was
// built on, only where the client has nothing yet. A mapping, tag or name the
// client already resolves by is kept, and other targets are untouched.

import { describe, it, expect } from 'vitest';
import { changedChoices, defaultChoice, preselectFor } from './GlobalMatchPanel';
import type { MatchClient, MatchClientTarget } from '../../../api/hooks/useGlobalRuleMatch';
import type { MatchPreselect } from './suggestionDraft';

const acct = (over: Partial<MatchClientTarget> = {}): MatchClientTarget => ({
  kind: 'account', sourceId: 'src-util', current: { via: 'create' },
  candidates: [{ id: 'b-util', name: 'Utilities', accountNumber: null, percent: 100 }], ...over,
});
const pre: MatchPreselect = { sourceId: 'src-util', accounts: { tB: { id: 'b-elec', name: 'Electric' }, tC: { id: 'c-elec', name: 'Electric' } } };

describe('defaultChoice with a suggestion', () => {
  it("pre-selects the suggestion's account where the client has none, even one the ranking does not list", () => {
    expect(defaultChoice(acct(), { id: 'b-elec' })).toBe('b-elec');
    expect(defaultChoice(acct({ current: { via: 'none' }, candidates: [] }), { id: 'b-elec' })).toBe('b-elec');
  });
  it('keeps a mapping, a tag or a name the client already resolves by', () => {
    expect(defaultChoice(acct({ current: { via: 'mapping', id: 'b-x', name: 'X' } }), { id: 'b-elec' })).toBe('');
    expect(defaultChoice(acct({ current: { via: 'tag', id: 'b-util', name: 'Utilities' } }), { id: 'b-elec' })).toBe('');
    expect(defaultChoice(acct({ current: { via: 'name', id: 'b-elec', name: 'Electric' } }), { id: 'b-elec' })).toBe('');
  });
});

describe('preselectFor', () => {
  it('applies only to the account the suggestion was built on', () => {
    expect(preselectFor(pre, 'tB', acct())).toEqual({ id: 'b-elec', name: 'Electric' });
    expect(preselectFor(pre, 'tB', acct({ sourceId: 'src-other' }))).toBeUndefined(); // changed or added in the builder
    expect(preselectFor(pre, 'tB', acct({ kind: 'vendor' }))).toBeUndefined();
    expect(preselectFor(pre, 'tZ', acct())).toBeUndefined();
    expect(preselectFor(undefined, 'tB', acct())).toBeUndefined();
  });
});

describe('changedChoices with a suggestion', () => {
  it('saves the pre-selected accounts only', () => {
    const clients: MatchClient[] = [
      { tenantId: 'tB', tenantName: 'Birch', canSave: true, targets: [acct(), acct({ sourceId: 'src-other', current: { via: 'create' }, candidates: [] })] },
      { tenantId: 'tC', tenantName: 'Cedar', canSave: true, targets: [acct({ current: { via: 'tag', id: 'c-util', name: 'Utilities' }, candidates: [] })] },
    ] as MatchClient[];
    expect(changedChoices(clients, {}, pre)).toEqual([{ tenantId: 'tB', kind: 'account', sourceId: 'src-util', targetId: 'b-elec' }]);
  });
});
