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
  RuleBuilderModal: (p: { open: boolean; initialScope?: string; onCreated?: (r: ConditionalRule) => void; onClose: () => void }) =>
    p.open ? (
      <div data-testid="builder" data-scope={p.initialScope ?? 'none'}>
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
  GlobalMatchModal: ({ rule }: { rule: { name: string } }) => <div data-testid="match-modal">{rule.name}</div>,
}));

const { RulesPage } = await import('./RulesPage');

beforeEach(() => { state.firmRole = 'firm_admin'; });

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
});
