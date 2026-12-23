// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// 1099 Center, IRS Bulk TIN Matching: the server lets only the owner, an
// accountant or a super admin download the file or import results. Everyone
// else saw two working buttons and got an error after pressing one.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { screen } from '@testing-library/react';
import { renderRoute } from '../../../test-utils';
import { Tax1099Page } from './Tax1099Page';

function stubApi(me: unknown) {
  const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('/auth/me')) return json(me);
    if (url.includes('/practice/1099/account-mappings')) return json({ mappings: [], unmapped: [] });
    if (url.includes('/practice/1099/summary')) return json({ eligibleVendorCount: 0, ytdPaymentTotal: 0, vendorsOverThreshold: 0, w9sMissing: 0, w9sExpiring: 0, excludedCount: 0 });
    if (url.includes('/practice/1099/vendors')) return json({ vendors: [] });
    if (url.includes('/practice/1099/filings')) return json({ filings: [] });
    return json({});
  }));
}
const person = (role: string, over: Record<string, unknown> = {}) => ({
  user: { id: 'u1', role: 'owner', isSuperAdmin: false, ...over },
  activeTenantId: 't-client',
  // Owner of their own home company, `role` in the client being worked in.
  accessibleTenants: [{ tenantId: 't-home', role: 'owner' }, { tenantId: 't-client', role }],
});

// useMe only asks when someone is signed in.
beforeEach(() => localStorage.setItem('accessToken', 'test-token'));
afterEach(() => { vi.unstubAllGlobals(); localStorage.removeItem('accessToken'); });

describe('1099 Center TIN matching controls', () => {
  it('are off, with the reason, for a bookkeeper of this company', async () => {
    stubApi(person('bookkeeper'));
    renderRoute(<Tax1099Page />);
    expect(await screen.findByText(/only the owner or an accountant can download it or import the results/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Download TIN file/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Import results/ })).toBeDisabled();
  });

  it('work for the owner, an accountant and a super admin', async () => {
    stubApi(person('owner'));
    const first = renderRoute(<Tax1099Page />);
    const download = await screen.findByRole('button', { name: /Download TIN file/ });
    await vi.waitFor(() => expect(download).not.toBeDisabled());
    expect(screen.getByRole('button', { name: /Import results/ })).not.toBeDisabled();
    expect(screen.queryByText(/only the owner or an accountant can download/)).toBeNull();
    first.unmount();

    stubApi(person('accountant'));
    const second = renderRoute(<Tax1099Page />);
    await vi.waitFor(() => expect(screen.getByRole('button', { name: /Download TIN file/ })).not.toBeDisabled());
    second.unmount();

    stubApi(person('bookkeeper', { isSuperAdmin: true }));
    renderRoute(<Tax1099Page />);
    await vi.waitFor(() => expect(screen.getByRole('button', { name: /Download TIN file/ })).not.toBeDisabled());
  });
});
