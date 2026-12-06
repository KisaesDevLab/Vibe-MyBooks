// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// 1099 Center: only expense accounts mapped to a 1099 box count as 1099
// payments. With none mapped every total read $0.00 and nothing said why;
// saving a mapping also left the totals above stale until a page reload.

import { describe, it, expect, vi, afterEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderRoute } from '../../../test-utils';
import { Tax1099Page } from './Tax1099Page';

const contractors = { id: 'a1', accountNumber: '60500', name: 'Contractors' };

function stubApi() {
  let mapped = false;
  const calls: string[] = [];
  const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push(`${init?.method ?? 'GET'} ${url}`);
    if (url.includes('/practice/1099/account-mappings/') && init?.method === 'PUT') { mapped = true; return json({ ok: true }); }
    if (url.includes('/practice/1099/account-mappings')) {
      return json(mapped
        ? { mappings: [{ formBox: '1099-NEC-1', label: 'NEC 1', accounts: [contractors] }], unmapped: [] }
        : { mappings: [], unmapped: [contractors] });
    }
    if (url.includes('/practice/1099/summary')) {
      return json({ eligibleVendorCount: 1, ytdPaymentTotal: mapped ? 1200 : 0, vendorsOverThreshold: mapped ? 1 : 0, w9sMissing: 0, w9sExpiring: 0, excludedCount: 0 });
    }
    if (url.includes('/practice/1099/vendors')) return json({ vendors: [] });
    if (url.includes('/practice/1099/filings')) return json({ filings: [] });
    return json({});
  }));
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe('1099 Center account mapping', () => {
  it('says why totals are $0 with nothing mapped, and refreshes them after a save', async () => {
    const calls = stubApi();
    renderRoute(<Tax1099Page />);
    expect(await screen.findByText(/No expense accounts are mapped to a 1099 box yet/)).toBeTruthy();
    expect(screen.getByRole('link', { name: '1099 account mapping' }).getAttribute('href')).toBe('#account-mapping');

    const user = userEvent.setup();
    await user.click(await screen.findByRole('checkbox', { name: /Contractors/ }));
    await user.click(screen.getByRole('button', { name: 'Save mapping' }));

    await waitFor(() => expect(calls.filter((c) => c.includes('/practice/1099/summary')).length).toBe(2));
    expect(await screen.findByText('$1,200.00')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText(/No expense accounts are mapped/)).toBeNull());
  });
});
