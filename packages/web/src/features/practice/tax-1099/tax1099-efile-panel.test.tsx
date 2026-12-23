// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// 1099 Center, "Submit to Tax1099": the confirmation named neither the vendor
// count nor an earlier submission, and the button could be pressed again for
// the same year. The server now refuses vendors that were already filed
// unless allowResubmit is sent; the panel shows what was filed and asks.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor, within } from '@testing-library/react';
import { renderRoute } from '../../../test-utils';

const apiClientMock = vi.hoisted(() => vi.fn());
vi.mock('../../../api/client', async () => {
  const actual = await vi.importActual<typeof import('../../../api/client')>('../../../api/client');
  return { ...actual, apiClient: (...args: unknown[]) => apiClientMock(...args) };
});

import { ApiError } from '../../../api/client';
import { Tax1099EfilePanel } from './Tax1099EfilePanel';

const ctx = { available: true, reason: null, canSubmit: true, isEnabled: true, environment: 'production', firmName: 'CPA Firm' };
const prior = { id: 'f1', submittedAt: '2027-01-15T15:00:00.000Z', submissionStatus: 'accepted', providerReference: 'REF-1', vendorCount: 2, overlapCount: 2 };
const cleanPreview = { environment: 'production', vendorCount: 3, totalAmount: 7200, skipped: ['Bob: missing TIN'], priorFilings: [], overlapCount: 0, overlapVendors: [] };
const filedPreview = { ...cleanPreview, priorFilings: [prior], overlapCount: 2, overlapVendors: ['Jane Contractor', 'Sam Roofer'] };
const ok = { filingId: 'f2', providerReference: 'REF-2', vendorCount: 3, totalAmount: 7200, skipped: [], environment: 'production' };

let previewBody: unknown;
let submitImpl: (body: Record<string, unknown>) => Promise<unknown>;
const submits = () => apiClientMock.mock.calls
  .filter((c) => c[0] === '/practice/1099/efile/submit')
  .map((c) => JSON.parse(String((c[1] as { body: string }).body)) as Record<string, unknown>);

beforeEach(() => {
  apiClientMock.mockReset();
  previewBody = cleanPreview;
  submitImpl = async () => ok;
  apiClientMock.mockImplementation(async (url: string, init?: { body?: string }) => {
    if (url === '/practice/1099/efile/context') return ctx;
    if (url.startsWith('/practice/1099/efile/preview')) return previewBody;
    if (url === '/practice/1099/efile/submit') return submitImpl(JSON.parse(String(init?.body)));
    return {};
  });
});

const open = async () => {
  renderRoute(<Tax1099EfilePanel taxYear={2026} formType="1099-NEC" />);
  fireEvent.click(await screen.findByRole('button', { name: /Submit to Tax1099/ }));
  return screen.findByRole('dialog');
};

describe('Tax1099EfilePanel', () => {
  it('names the vendor count, amount and skipped vendors before a first submission', async () => {
    const dialog = await open();
    await within(dialog).findByText(/This submits 3 vendors, \$7,200\.00, for 2026 1099-NEC/);
    expect(dialog.textContent).toContain('REAL IRS filings');
    expect(dialog.textContent).toContain('Bob: missing TIN');
    expect(submits()).toHaveLength(0);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Submit filings' }));
    await waitFor(() => expect(submits()).toEqual([{ taxYear: 2026, formType: '1099-NEC' }]));
    // After a success the button stays off for this year and form.
    await screen.findByText(/Submitted 3 vendor/);
    expect(screen.getByRole('button', { name: /Submit to Tax1099/ })).toBeDisabled();
  });

  it('shows an earlier filing and needs the tick box before "File again" sends allowResubmit', async () => {
    previewBody = filedPreview;
    const dialog = await open();
    await within(dialog).findByText('Already submitted');
    expect(dialog.textContent).toContain('ref REF-1');
    expect(dialog.textContent).toContain('status accepted');
    expect(dialog.textContent).toContain('2 of the 3 vendors were in an earlier submission: Jane Contractor, Sam Roofer');
    const again = within(dialog).getByRole('button', { name: 'File again' });
    expect(again).toBeDisabled();
    fireEvent.click(within(dialog).getByRole('checkbox', { name: /I want to file these vendors again/ }));
    expect(again).not.toBeDisabled();
    fireEvent.click(again);
    await waitFor(() => expect(submits()).toEqual([{ taxYear: 2026, formType: '1099-NEC', allowResubmit: true }]));
  });

  it('when the server refuses (filed meanwhile), shows what was filed and offers File again', async () => {
    submitImpl = async (body) => {
      if (body['allowResubmit'] === true) return ok;
      throw new ApiError('2 of the 3 vendor(s) were already submitted', 'TAX1099_ALREADY_SUBMITTED',
        { environment: 'production', vendorCount: 3, overlapCount: 2, overlapVendors: ['Jane Contractor', 'Sam Roofer'], priorFilings: [prior] }, 409);
    };
    const dialog = await open();
    await within(dialog).findByText(/This submits 3 vendors/);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Submit filings' }));
    const refusedDialog = await screen.findByRole('dialog', { name: 'File 2026 1099-NEC again?' });
    expect(refusedDialog.textContent).toContain('ref REF-1');
    expect(submits()).toEqual([{ taxYear: 2026, formType: '1099-NEC' }]);
    // Cancel sends nothing more.
    fireEvent.click(within(refusedDialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(submits()).toHaveLength(1);
  });

  it('does not offer a submit when nothing can be sent', async () => {
    previewBody = { ...cleanPreview, vendorCount: 0, totalAmount: 0, skipped: [] };
    const dialog = await open();
    await within(dialog).findByText(/No vendor can be submitted/);
    expect(within(dialog).getByRole('button', { name: 'Submit filings' })).toBeDisabled();
  });
});
