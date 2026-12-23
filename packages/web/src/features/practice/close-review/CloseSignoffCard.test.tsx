// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { renderRoute } from '../../../test-utils';
import type { CloseRecordClient } from '../../../api/hooks/useReviewChecks';

const signMutate = vi.fn();
const store: { close: CloseRecordClient; myId: string } = { close: {} as CloseRecordClient, myId: 'user-1' };

vi.mock('../../../api/hooks/useReviewChecks', () => ({
  useCloseRecord: () => ({ data: { close: store.close } }),
  useSignClose: () => ({ mutate: signMutate, isPending: false }),
  useUndoCloseSignoff: () => ({ mutate: vi.fn(), isPending: false }),
}));

vi.mock('../../../api/hooks/useAuth', () => ({
  useMe: () => ({ data: { user: { id: store.myId } } }),
}));

import { CloseSignoffCard, signoffWarnings } from './CloseSignoffCard';
import type { ClosePeriod } from './ClosePeriodSelector';

const PERIOD: ClosePeriod = {
  label: 'June 2026',
  periodStart: '2026-06-01T00:00:00.000Z',
  periodEnd: '2026-07-01T00:00:00.000Z',
};

const record = (over: Partial<CloseRecordClient>): CloseRecordClient => ({
  companyId: null, periodStart: '2026-06-01', periodEnd: '2026-07-01', status: 'in_progress',
  preparedBy: null, preparedByName: null, preparedAt: null, preparedNote: null,
  reviewedBy: null, reviewedByName: null, reviewedAt: null, reviewedNote: null,
  openFindings: 0, hasRun: true, ...over,
});

beforeEach(() => {
  signMutate.mockReset();
  store.myId = 'user-1';
  store.close = record({});
});

describe('CloseSignoffCard: warn, then allow', () => {
  it('signs at once when nothing is open', () => {
    renderRoute(<CloseSignoffCard companyId={null} period={PERIOD} openTaskCount={0} />);
    fireEvent.click(screen.getByRole('button', { name: 'Sign off as preparer' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(signMutate).toHaveBeenCalledTimes(1);
    expect(signMutate.mock.calls[0]![0]).toMatchObject({ role: 'preparer', periodStart: '2026-06-01' });
  });

  it('asks first when items are open; Cancel sends nothing', () => {
    store.close = record({ openFindings: 2 });
    renderRoute(<CloseSignoffCard companyId={null} period={PERIOD} openTaskCount={1} />);
    fireEvent.click(screen.getByRole('button', { name: 'Sign off as preparer' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('Sign off June 2026?');
    expect(dialog).toHaveTextContent('3 items are still open (2 review items and 1 checklist task)');
    expect(signMutate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(signMutate).not.toHaveBeenCalled();
  });

  it('never disables the button because items are open, and Sign anyway signs once', () => {
    store.close = record({ openFindings: 1 });
    renderRoute(<CloseSignoffCard companyId={null} period={PERIOD} openTaskCount={0} />);
    const button = screen.getByRole('button', { name: 'Sign off as preparer' });
    expect(button).not.toBeDisabled();
    fireEvent.click(button);
    fireEvent.click(screen.getByRole('button', { name: 'Sign anyway' }));
    expect(signMutate).toHaveBeenCalledTimes(1);
    expect(signMutate.mock.calls[0]![0]).toMatchObject({ role: 'preparer' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('warns the reviewer who also signed as preparer, and still lets them sign', () => {
    store.close = record({ status: 'prepared', preparedBy: 'user-1', preparedAt: '2026-07-02T10:00:00.000Z' });
    renderRoute(<CloseSignoffCard companyId={null} period={PERIOD} openTaskCount={0} />);
    fireEvent.click(screen.getByRole('button', { name: 'Sign off as reviewer and close' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('You also signed as preparer.');
    expect(signMutate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Sign anyway' }));
    expect(signMutate).toHaveBeenCalledTimes(1);
    expect(signMutate.mock.calls[0]![0]).toMatchObject({ role: 'reviewer' });
  });

  it('a different reviewer with nothing open signs at once', () => {
    store.close = record({ status: 'prepared', preparedBy: 'user-2', preparedAt: '2026-07-02T10:00:00.000Z' });
    renderRoute(<CloseSignoffCard companyId={null} period={PERIOD} openTaskCount={0} />);
    fireEvent.click(screen.getByRole('button', { name: 'Sign off as reviewer and close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(signMutate).toHaveBeenCalledTimes(1);
  });
});

describe('signoffWarnings', () => {
  it('gives both sentences when both apply', () => {
    const w = signoffWarnings({ role: 'reviewer', openFindings: 0, openTaskCount: 2, preparedBy: 'u', myUserId: 'u' });
    expect(w).toHaveLength(2);
    expect(w[0]).toContain('2 items are still open (2 checklist tasks)');
  });

  it('does not treat an unknown signer as the preparer', () => {
    expect(signoffWarnings({ role: 'reviewer', openFindings: 0, openTaskCount: 0, preparedBy: null, myUserId: undefined })).toEqual([]);
  });
});
