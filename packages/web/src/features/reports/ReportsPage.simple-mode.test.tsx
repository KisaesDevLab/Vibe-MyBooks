// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Simple Mode (D10): a restricted user's Reports page lists only the kept reports.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';
import { renderRoute } from '../../test-utils';

const sm = { restricted: true, simpleMode: true, ready: true };
vi.mock('../../hooks/useSimpleMode', () => ({ useSimpleMode: () => sm }));

const { ReportsPage } = await import('./ReportsPage');

beforeEach(() => { sm.restricted = true; });

describe('ReportsPage in Simple Mode', () => {
  it('a restricted user sees the kept reports only', () => {
    renderRoute(<ReportsPage />);
    for (const name of ['Profit and Loss', 'Balance Sheet', 'Check Register']) expect(screen.getByRole('button', { name }), name).toBeInTheDocument();
    for (const name of ['Cash Flow Statement', 'Unpaid Bills']) expect(screen.queryByRole('button', { name }), name).toBeNull();
    expect(screen.queryByText('Receivables')).toBeNull();
  });

  it('anyone not restricted sees every report', () => {
    sm.restricted = false;
    renderRoute(<ReportsPage />);
    expect(screen.getByRole('button', { name: 'Unpaid Bills' })).toBeInTheDocument();
  });
});
