// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Receipts inbox: sort is server-side (the inbox paginates); the Status
// popover and the status select share one filter.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { renderRoute } from '../../../test-utils';

vi.mock('../../../providers/CompanyProvider', () => ({
  useCompanyContext: () => ({ activeCompanyId: 'co1', activeCompanyName: 'Test Co', companies: [] }),
}));

import { ReceiptsInboxPage } from './ReceiptsInboxPage';

const row = {
  id: 'r1', filename: 'lunch.jpg', status: 'unmatched', capturedAt: '2026-05-01T00:00:00.000Z', uploadedBy: 'c1',
  captureSource: 'portal', extractedVendor: 'Deli', extractedTotal: '12.5000', extractedDate: null,
  matchedTransactionId: null, matchScore: null, companyId: 'co1', companyName: 'Test Co',
};
const fetchMock = vi.fn();
const lastQuery = () => new URLSearchParams(String([...fetchMock.mock.calls].reverse().find((a) => String(a[0]).includes('/practice/receipts?'))?.[0]).split('?')[1]);

beforeEach(() => {
  sessionStorage.clear();
  fetchMock.mockReset();
  fetchMock.mockResolvedValue({ ok: true, json: async () => ({ receipts: [row], total: 1 }) });
  vi.stubGlobal('fetch', fetchMock);
});

describe('ReceiptsInboxPage — column sort and status filter', () => {
  it('sends the header sort to the server with the offset reset', async () => {
    renderRoute(<ReceiptsInboxPage />);
    await screen.findByText('lunch.jpg');
    expect(lastQuery().get('sortBy')).toBe('capturedAt');
    fireEvent.click(screen.getByRole('button', { name: /^vendor/i }));
    await waitFor(() => expect(lastQuery().get('sortBy')).toBe('extractedVendor'));
    expect(lastQuery().get('sortDir')).toBe('asc');
    expect(lastQuery().get('offset')).toBe('0');
    expect(JSON.parse(sessionStorage.getItem('vibe:receipts-inbox:view')!)).toMatchObject({ sortCol: 'extractedVendor' });
  });

  it('the Status popover mirrors the status select', async () => {
    renderRoute(<ReceiptsInboxPage />);
    await screen.findByText('lunch.jpg');
    fireEvent.click(screen.getByRole('button', { name: 'Filter Status' }));
    fireEvent.click(screen.getByLabelText('Dismissed'));
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    await waitFor(() => expect(lastQuery().get('status')).toBe('dismissed'));
    expect((screen.getByDisplayValue('Dismissed') as HTMLSelectElement).value).toBe('dismissed');
  });
});

// A new upload is "not read yet" (nothing reads receipts automatically), and
// the inbox used to open on Unmatched, so it looked empty after an upload.
// There was also no way to look at the file or attach it.
describe('ReceiptsInboxPage: default filter, view and attach', () => {
  const pending = { ...row, id: 'r2', filename: 'taxi.png', status: 'pending_ocr', extractedVendor: null, extractedTotal: null };
  const lastCall = (part: string) => [...fetchMock.mock.calls].reverse().find((a) => String(a[0]).includes(part));

  beforeEach(() => {
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/matches')) return { ok: true, json: async () => ({ matches: [] }) };
      if (url.includes('/transactions?')) {
        return { ok: true, json: async () => ({ data: [{ id: 't1', txnDate: '2026-05-02', txnType: 'expense', txnNumber: '104', total: '18.0000', contactName: 'City Cab' }], total: 1 }) };
      }
      if (url.includes('/attach')) return { ok: true, json: async () => ({ ok: true }) };
      return { ok: true, json: async () => ({ receipts: [pending], total: 1 }) };
    });
  });

  it('opens on All and shows a new upload as not read yet', async () => {
    renderRoute(<ReceiptsInboxPage />);
    await screen.findByText('taxi.png');
    expect(lastQuery().get('status')).toBeNull();
    expect((screen.getByLabelText('Status') as HTMLSelectElement).value).toBe('all');
    expect(screen.getAllByText('Not read yet').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'View taxi.png' })).toBeTruthy();
  });

  it('attaches a receipt to a transaction found by search', async () => {
    renderRoute(<ReceiptsInboxPage />);
    await screen.findByText('taxi.png');
    fireEvent.click(screen.getByRole('button', { name: 'Attach taxi.png to a transaction' }));
    await screen.findByText(/No suggestions/);

    fireEvent.change(screen.getByLabelText('Find a transaction'), { target: { value: 'cab' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    await screen.findByText('City Cab');
    // The search looks in the receipt's own company.
    const searchCall = lastCall('/transactions?')!;
    expect(String(searchCall[0])).toContain('search=cab');
    expect((searchCall[1] as RequestInit).headers).toMatchObject({ 'X-Company-Id': 'co1' });

    fireEvent.click(screen.getByRole('button', { name: 'Attach' }));
    await waitFor(() => expect(lastCall('/attach')).toBeTruthy());
    const attachCall = lastCall('/attach')!;
    expect(String(attachCall[0])).toContain('/practice/receipts/r2/attach');
    expect(JSON.parse(String((attachCall[1] as RequestInit).body))).toEqual({ transactionId: 't1' });
    expect((attachCall[1] as RequestInit).headers).toMatchObject({ 'Content-Type': 'application/json' });
    await screen.findByText('taxi.png is attached to the transaction.');
  });

  it('offers Attach only for receipts that still need someone', async () => {
    fetchMock.mockImplementation(async () => ({
      ok: true, json: async () => ({ receipts: [{ ...pending, status: 'manually_matched' }], total: 1 }),
    }));
    renderRoute(<ReceiptsInboxPage />);
    await screen.findByText('taxi.png');
    expect(screen.queryByRole('button', { name: 'Attach taxi.png to a transaction' })).toBeNull();
    expect(screen.getByRole('button', { name: 'View taxi.png' })).toBeTruthy();
  });
});

// View opens the bytes in a tab of this site, so only pictures and PDFs go there.
describe('ReceiptsInboxPage: View', () => {
  const serve = (type: string) => fetchMock.mockImplementation(async (url: string) => (
    String(url).includes('/file')
      ? { ok: true, blob: async () => new Blob(['x'], { type }) }
      : { ok: true, json: async () => ({ receipts: [row], total: 1 }) }
  ));

  it('opens a picture in a new tab', async () => {
    serve('image/jpeg');
    const open = vi.fn(() => ({}) as Window);
    vi.stubGlobal('open', open);
    URL.createObjectURL = vi.fn(() => 'blob:ok');
    renderRoute(<ReceiptsInboxPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'View lunch.jpg' }));
    await waitFor(() => expect(open).toHaveBeenCalledWith('blob:ok', '_blank', 'noopener'));
  });

  it('does not open a file that is not a picture or a PDF', async () => {
    serve('text/html');
    const open = vi.fn();
    vi.stubGlobal('open', open);
    URL.createObjectURL = vi.fn(() => 'blob:no');
    renderRoute(<ReceiptsInboxPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'View lunch.jpg' }));
    await screen.findByText('lunch.jpg is not a picture or a PDF, so it cannot be shown here.');
    expect(open).not.toHaveBeenCalled();
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });
});
