// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// A stopped recurring schedule can be restarted: Resume asks first, says
// that missed dates are skipped, and calls POST /recurring/:id/resume.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor, within } from '@testing-library/react';
import { renderRoute } from '../../test-utils';

const apiClientMock = vi.hoisted(() => vi.fn());
vi.mock('../../api/client', async () => {
  const actual = await vi.importActual<typeof import('../../api/client')>('../../api/client');
  return { ...actual, apiClient: (...args: unknown[]) => apiClientMock(...args) };
});

import { RecurringListPage, resumeDate } from './RecurringListPage';

const sched = (id: string, name: string, isActive: boolean, over: Record<string, unknown> = {}) => ({
  id, templateTransactionId: 'tx1', name, frequency: 'monthly', intervalValue: 1, mode: 'auto',
  startDate: '2026-01-01', endDate: null, nextOccurrence: '2026-07-01', isActive, lastPostedAt: null, archivedAt: null, ...over,
});

beforeEach(() => {
  sessionStorage.clear();
  apiClientMock.mockReset();
  apiClientMock.mockImplementation((path: string) => {
    if (String(path).endsWith('/resume')) return Promise.resolve({ schedule: sched('r2', 'Alarm', true, { nextOccurrence: '2027-01-01' }) });
    return Promise.resolve({ schedules: [sched('r1', 'Rent', true), sched('r2', 'Alarm', false)], total: 2 });
  });
});

describe('RecurringListPage: resume a stopped schedule', () => {
  it('offers Resume on a stopped schedule only, confirms, then calls the resume route', async () => {
    renderRoute(<RecurringListPage />);
    await screen.findByText('Rent');
    expect(screen.queryByRole('button', { name: /resume/i })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /^Paused/ }));
    await screen.findByText('Alarm');
    fireEvent.click(screen.getByRole('button', { name: /resume/i }));

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Resume this schedule?');
    expect(dialog).toHaveTextContent(/Dates missed while it was stopped are skipped/);
    // Nothing is sent until the user confirms.
    expect(apiClientMock.mock.calls.some((c) => String(c[0]).endsWith('/resume'))).toBe(false);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Resume' }));
    await waitFor(() => expect(apiClientMock).toHaveBeenCalledWith('/recurring/r2/resume', { method: 'POST' }));
    expect(await screen.findByText(/Schedule resumed\. The next entry is due/)).toBeInTheDocument();
  });

  it('Cancel sends nothing', async () => {
    renderRoute(<RecurringListPage />);
    await screen.findByText('Rent');
    fireEvent.click(screen.getByRole('button', { name: /^Paused/ }));
    await screen.findByText('Alarm');
    fireEvent.click(screen.getByRole('button', { name: /resume/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(apiClientMock.mock.calls.some((c) => String(c[0]).endsWith('/resume'))).toBe(false);
  });
});

describe('resumeDate', () => {
  const monthly = { frequency: 'monthly', intervalValue: 1, startDate: '2026-01-31', anchorDate: null };
  it('moves a missed date forward to the first date on or after today', () => {
    expect(resumeDate({ ...monthly, nextOccurrence: '2026-03-31' }, '2026-12-22')).toBe('2026-12-31');
    expect(resumeDate({ frequency: 'weekly', intervalValue: 1, startDate: '2026-12-01', nextOccurrence: '2026-12-01' }, '2026-12-22')).toBe('2026-12-22');
  });
  it('keeps a next date that is still ahead', () => {
    expect(resumeDate({ ...monthly, nextOccurrence: '2027-01-31' }, '2026-12-22')).toBe('2027-01-31');
  });
});
