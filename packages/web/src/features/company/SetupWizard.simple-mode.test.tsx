// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Setup wizard Simple Mode question (D14): yes saves simpleMode with cash
// basis; no leaves Simple Mode out and keeps the chosen method.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent } from '@testing-library/react';
import { renderRoute } from '../../test-utils';

const mutate = vi.fn();
vi.mock('../../api/hooks/useCompany', () => ({
  useUpdateCompany: () => ({ mutate, isPending: false }),
  useMarkSetupComplete: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock('../../api/hooks/useAccounts', () => ({ useAccounts: () => ({ data: { data: [], total: 0 } }) }));

const { SetupWizard } = await import('./SetupWizard');

beforeEach(() => mutate.mockReset());

describe('SetupWizard Simple Mode question', () => {
  it('yes turns Simple Mode on with cash basis', () => {
    renderRoute(<SetupWizard />);
    fireEvent.click(screen.getByRole('radio', { name: 'Yes' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(mutate).toHaveBeenCalledWith(expect.objectContaining({ simpleMode: true, accountingMethod: 'cash' }), expect.anything());
  });

  it('no (the default) sends no Simple Mode and keeps the chosen method', () => {
    renderRoute(<SetupWizard />);
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    const sent = mutate.mock.calls[0]![0] as Record<string, unknown>;
    expect(sent).not.toHaveProperty('simpleMode');
    expect(sent['accountingMethod']).toBe('accrual');
  });
});
