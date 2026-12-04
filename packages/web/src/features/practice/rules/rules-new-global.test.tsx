// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Practice → Rules opened from Firm → Rules "New global rule"
// (?new=global): the builder starts on the Global tier for a firm admin,
// and creating a Global rule goes on to the match step.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import type { ConditionalRule } from '@kis-books/shared';
import { renderRoute } from '../../../test-utils';

const { state } = vi.hoisted(() => ({ state: { firmRole: 'firm_admin' as string | null } }));

vi.mock('../../../api/hooks/useConditionalRules', () => ({
  useConditionalRules: () => ({ data: { rules: [], firmRole: state.firmRole, firmId: 'f1' }, isLoading: false }),
  useReorderConditionalRules: () => ({ mutate: vi.fn(), isPending: false }),
  useUpdateConditionalRule: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false }),
  useDeleteConditionalRule: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock('./RuleBuilderModal', () => ({
  RuleBuilderModal: (p: { open: boolean; initialScope?: string; initialDraft?: unknown; onCreated?: (r: ConditionalRule) => void; onClose: () => void }) =>
    p.open ? (
      <div data-testid="builder" data-scope={p.initialScope ?? 'none'} data-draft={JSON.stringify(p.initialDraft ?? null)}>
        <button type="button" onClick={() => { p.onCreated?.({ id: 'g1', name: 'City Power → Utilities', scope: 'global_firm' } as ConditionalRule); p.onClose(); }}>
          create global
        </button>
        <button type="button" onClick={() => { p.onCreated?.({ id: 'm1', name: 'Mine', scope: 'tenant_user' } as ConditionalRule); p.onClose(); }}>
          create mine
        </button>
      </div>
    ) : null,
}));
vi.mock('./GlobalMatchModal', () => ({
  GlobalMatchModal: ({ rule, preselect }: { rule: { name: string }; preselect?: unknown }) => (
    <div data-testid="match-modal" data-preselect={JSON.stringify(preselect ?? null)}>{rule.name}</div>
  ),
}));

const { RulesPage } = await import('./RulesPage');

beforeEach(() => { state.firmRole = 'firm_admin'; sessionStorage.clear(); });

describe('Rules page: ?new=global', () => {
  it('opens the builder on the Global tier for a firm admin, then the match step after a Global rule is created', () => {
    renderRoute(<RulesPage />, { route: '/practice/rules?new=global', path: '/practice/rules' });
    expect(screen.getByTestId('builder')).toHaveAttribute('data-scope', 'global_firm');
    fireEvent.click(screen.getByRole('button', { name: 'create global' }));
    expect(screen.getByTestId('match-modal')).toHaveTextContent('City Power → Utilities');
  });

  it('no match step for a rule that is not Global', () => {
    renderRoute(<RulesPage />, { route: '/practice/rules?new=global', path: '/practice/rules' });
    fireEvent.click(screen.getByRole('button', { name: 'create mine' }));
    expect(screen.queryByTestId('match-modal')).toBeNull();
  });

  it('does not open the builder for anyone but a firm admin', () => {
    state.firmRole = 'firm_staff';
    renderRoute(<RulesPage />, { route: '/practice/rules?new=global', path: '/practice/rules' });
    expect(screen.queryByTestId('builder')).toBeNull();
  });

  it("from a suggested Global rule: the builder starts filled in, the match step gets each client's account", () => {
    sessionStorage.setItem('kis.globalRuleSuggestion', JSON.stringify({
      keyText: 'city power & light', accounts: { tB: { id: 'b-util', name: 'Utilities' } },
    }));
    renderRoute(<RulesPage />, { route: '/practice/rules?new=global&contains=city+power+%26+light&account=a-util', path: '/practice/rules' });
    expect(JSON.parse(screen.getByTestId('builder').getAttribute('data-draft')!)).toEqual({
      name: 'City Power & Light',
      conditions: { type: 'group', op: 'AND', children: [{ type: 'leaf', field: 'descriptor', operator: 'contains', value: 'city power & light' }] },
      actions: [{ type: 'set_account', accountId: 'a-util' }],
    });
    expect(sessionStorage.getItem('kis.globalRuleSuggestion')).toBeNull(); // read once
    fireEvent.click(screen.getByRole('button', { name: 'create global' }));
    expect(JSON.parse(screen.getByTestId('match-modal').getAttribute('data-preselect')!)).toEqual({ sourceId: 'a-util', accounts: { tB: { id: 'b-util', name: 'Utilities' } } });
  });

  it('ignores a hand-off left over from another suggestion', () => {
    sessionStorage.setItem('kis.globalRuleSuggestion', JSON.stringify({ keyText: 'other payee', accounts: { tB: { id: 'x', name: 'X' } } }));
    renderRoute(<RulesPage />, { route: '/practice/rules?new=global&contains=city+power&account=a-util', path: '/practice/rules' });
    fireEvent.click(screen.getByRole('button', { name: 'create global' }));
    expect(screen.getByTestId('match-modal').getAttribute('data-preselect')).toBe('null');
  });
});
