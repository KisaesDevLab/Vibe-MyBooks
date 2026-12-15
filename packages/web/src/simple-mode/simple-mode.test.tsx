// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Simple Mode web lists (features/simple-mode D7, D10, D13, D15): which paths
// a restricted user may open, and the page they get instead.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';
import { Routes, Route } from 'react-router-dom';
import { renderRoute } from '../test-utils';
import { isSimpleModeHiddenPath, simpleModeEntryTypes, SIMPLE_MODE_NEW_MENU, SIMPLE_MODE_REPORT_PATHS } from './index';

const sm = { restricted: false, simpleMode: false, ready: true };
const meState: { data: unknown } = { data: undefined };
vi.mock('../hooks/useSimpleMode', () => ({ useSimpleMode: () => sm }));
vi.mock('../api/hooks/useAuth', () => ({ useMe: () => meState }));

const { SimpleModeOutlet } = await import('./SimpleModeOutlet');

beforeEach(() => { sm.restricted = false; meState.data = undefined; });

describe('isSimpleModeHiddenPath', () => {
  it('hides every D7 screen and the pages under it', () => {
    for (const p of ['/invoices', '/invoices/new', '/invoices/abc/edit', '/receive-payment', '/banking/deposit', '/bills/capture/x',
      '/pay-bills', '/vendor-credits/new', '/items', '/daily-sales/new', '/recurring', '/duplicates', '/imports/s1',
      '/payroll/imports', '/attachments', '/budgets/vs-actuals', '/transactions/batch', '/transactions/journal-templates/enter',
      '/transactions/new/journal-entry', '/transactions/new/cash-sale', '/transactions/abc/edit/journal-entry',
      '/transactions/abc/edit/cash-sale']) {
      expect(isSimpleModeHiddenPath(p), p).toBe(true);
    }
  });

  it('keeps the D8 screens', () => {
    for (const p of ['/', '/registers', '/transactions', '/transactions/abc', '/transactions/new/expense', '/transactions/new/deposit',
      '/transactions/new/transfer', '/transactions/abc/edit/expense', '/checks/write', '/checks/print', '/banking', '/banking/feed',
      '/banking/reconcile', '/banking/rules', '/accounts', '/contacts', '/settings/preferences', '/help', '/reports']) {
      expect(isSimpleModeHiddenPath(p), p).toBe(false);
    }
  });

  it('keeps the D10 reports, packs and shared views; hides other reports', () => {
    for (const p of SIMPLE_MODE_REPORT_PATHS) expect(isSimpleModeHiddenPath(p), p).toBe(false);
    expect(SIMPLE_MODE_REPORT_PATHS).toEqual(expect.arrayContaining(['/reports/profit-loss', '/reports/transaction-report', '/reports/trial-balance']));
    for (const p of ['/reports/packs', '/reports/packs/new', '/reports/view/tok']) expect(isSimpleModeHiddenPath(p), p).toBe(false);
    for (const p of ['/reports/ar-aging-summary', '/reports/unpaid-bills', '/reports/budget-vs-actual', '/reports/cash-flow']) {
      expect(isSimpleModeHiddenPath(p), p).toBe(true);
    }
  });

  it('New menu and entry types keep only money in and out', () => {
    expect(SIMPLE_MODE_NEW_MENU).toEqual(['/transactions/new/expense', '/transactions/new/deposit', '/transactions/new/transfer', '/checks/write']);
    for (const p of SIMPLE_MODE_NEW_MENU) expect(isSimpleModeHiddenPath(p)).toBe(false);
    expect(simpleModeEntryTypes(['journal_entry', 'expense', 'deposit', 'transfer'])).toEqual(['expense', 'deposit', 'transfer']);
  });
});

describe('SimpleModeOutlet (D15)', () => {
  const tree = (
    <Routes>
      <Route element={<SimpleModeOutlet />}>
        <Route path="*" element={<p>the screen</p>} />
      </Route>
    </Routes>
  );

  it('a restricted user on a hidden path gets the plain page, with the settings link only for the owner', () => {
    sm.restricted = true;
    meState.data = { user: { role: 'owner' } };
    renderRoute(tree, { route: '/invoices/new' });
    expect(screen.getByText('This screen is turned off')).toBeInTheDocument();
    expect(screen.queryByText('the screen')).toBeNull();
    expect(screen.getByRole('link', { name: /Simple Mode settings/ })).toHaveAttribute('href', '/settings/preferences');
  });

  it('other business users get no settings link', () => {
    sm.restricted = true;
    meState.data = { user: { role: 'bookkeeper' } };
    renderRoute(tree, { route: '/bills' });
    expect(screen.getByText('This screen is turned off')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Simple Mode settings/ })).toBeNull();
  });

  it('kept paths, and anyone not restricted, see the screen', () => {
    sm.restricted = true;
    renderRoute(tree, { route: '/transactions/new/expense' });
    expect(screen.getByText('the screen')).toBeInTheDocument();
  });

  it('firm staff (not restricted) open hidden paths', () => {
    renderRoute(tree, { route: '/invoices' });
    expect(screen.getByText('the screen')).toBeInTheDocument();
  });
});
