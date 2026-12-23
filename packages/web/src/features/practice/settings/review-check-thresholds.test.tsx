// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Reviewer check thresholds on Practice > Settings: the default shown comes
// from the check registry (the hint used to say "$10,000" after the default
// became $1,000), and saving is owner-only on the server, so others see the
// values locked with the reason.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { renderRoute } from '../../../test-utils';

const setMutate = vi.fn();
const caps = { isOwner: true, isSuperAdmin: false };

vi.mock('../../../api/hooks/useFirmCapabilities', () => ({
  useFirmCapabilities: () => caps,
}));
vi.mock('../../../api/hooks/useReviewChecks', () => ({
  useCheckRegistry: () => ({
    isLoading: false,
    data: {
      checks: [
        { checkKey: 'transaction_above_materiality', name: 'Materiality', defaultParams: { thresholdAmount: 1000 } },
      ],
    },
  }),
  useCheckOverrides: () => ({ isLoading: false, data: { overrides: [] } }),
  useSetCheckOverride: () => ({ mutate: setMutate, isPending: false }),
  useDeleteCheckOverride: () => ({ mutate: vi.fn(), isPending: false }),
}));

import { ReviewCheckThresholds } from './PracticeSettingsPage';

beforeEach(() => {
  setMutate.mockReset();
  caps.isOwner = true;
  caps.isSuperAdmin = false;
});

describe('reviewer check thresholds', () => {
  it('shows the registry default, not a fixed amount in the hint', () => {
    renderRoute(<ReviewCheckThresholds />);
    expect(screen.getByText('Default: $1,000')).toBeInTheDocument();
    expect(screen.queryByText(/\$10,000/)).toBeNull();
  });

  it('the owner can save', () => {
    renderRoute(<ReviewCheckThresholds />);
    const save = screen.getByRole('button', { name: 'Save' });
    expect(save).not.toBeDisabled();
    fireEvent.click(save);
    expect(setMutate).toHaveBeenCalledTimes(1);
    expect(setMutate.mock.calls[0]![0]).toMatchObject({
      checkKey: 'transaction_above_materiality', params: { thresholdAmount: 1000 },
    });
    expect(screen.queryByText(/Only the company owner can change these thresholds/)).toBeNull();
  });

  it('someone who is not the owner sees the values locked, with the reason', () => {
    caps.isOwner = false;
    renderRoute(<ReviewCheckThresholds />);
    expect(screen.getByText(/Only the company owner can change these thresholds/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Reset' })).toBeDisabled();
    expect(screen.getByRole('textbox', { name: 'Materiality threshold ($)' })).toBeDisabled();
  });

  it('a super admin can save', () => {
    caps.isOwner = false;
    caps.isSuperAdmin = true;
    renderRoute(<ReviewCheckThresholds />);
    expect(screen.getByRole('button', { name: 'Save' })).not.toBeDisabled();
  });
});
