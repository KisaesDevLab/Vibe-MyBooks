// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';
import { renderRoute } from '../../test-utils';

const apiClient = vi.fn();
vi.mock('../../api/client', async () => {
  const actual = await vi.importActual<typeof import('../../api/client')>('../../api/client');
  return { ...actual, apiClient: (...args: unknown[]) => apiClient(...args) };
});

import { RecurringSkippedNotice, skippedReasonText } from './RecurringSkippedNotice';

describe('RecurringSkippedNotice', () => {
  beforeEach(() => apiClient.mockReset());

  it('lists each entry the scheduler could not enter, with its reason', async () => {
    apiClient.mockResolvedValue({
      skipped: [
        { templateId: 't1', templateName: 'Monthly rent', occurrenceDate: '2026-11-01', reason: 'CLOSED_PERIOD' },
        { templateId: 't2', templateName: 'Software', occurrenceDate: '2026-11-15', reason: 'VALIDATION' },
      ],
      skippedTotal: 5,
    });
    renderRoute(<RecurringSkippedNotice />);
    expect(await screen.findByText('2 recurring entries were not entered')).toBeInTheDocument();
    expect(screen.getByText('Monthly rent').parentElement).toHaveTextContent('2026-11-01: the date is in a closed period.');
    expect(screen.getByText('Software').parentElement).toHaveTextContent(/fraction of a cent/);
    expect(screen.getByText('And 3 more.')).toBeInTheDocument();
    expect(apiClient).toHaveBeenCalledWith('/recurring/attention');
  });

  it('shows nothing when nothing was skipped', async () => {
    apiClient.mockResolvedValue({ skipped: [], skippedTotal: 0 });
    const { container } = renderRoute(<RecurringSkippedNotice />);
    await vi.waitFor(() => expect(apiClient).toHaveBeenCalled());
    expect(container.querySelector('[role="status"]')).toBeNull();
  });

  it('has wording for an unknown reason', () => {
    expect(skippedReasonText('SOMETHING_NEW')).toBe('it could not be entered');
  });
});
