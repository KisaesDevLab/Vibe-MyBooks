// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// The License page, the menu entry and foot, and the line above the pages:
// nothing at all while the app asks for no key, and the right words when it does.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderRoute } from '../../test-utils';
import { ApiError } from '../../api/client';
import type { LicenseAdmin, LicenseStatus } from '../../api/hooks/useLicense';

const api = vi.fn<(url: string, init?: RequestInit) => Promise<unknown>>();
vi.mock('../../api/client', async (original) => ({
  ...(await original<typeof import('../../api/client')>()),
  apiClient: (url: string, init?: RequestInit) => api(url, init),
}));
const me = { isSuperAdmin: true };
vi.mock('../../api/hooks/useAuth', () => ({
  useMe: () => ({ data: { user: { id: 'u1', email: 'a@example.com', role: 'owner', userType: 'staff', ...me }, branding: { appName: 'Vibe MyBooks', isCustomName: false } } }),
  useLogout: () => ({ mutate: vi.fn() }),
}));
vi.mock('../../api/hooks/usePermissions', () => ({ usePermissions: () => ({ can: () => true }) }));
vi.mock('../../api/hooks/useFirms', () => ({ useFirms: () => ({ data: { firms: [] } }) }));
vi.mock('../../components/layout/CompanySwitcher', () => ({ CompanySwitcher: () => null }));
vi.mock('../../components/layout/PracticeGroup', () => ({ PracticeGroup: () => null }));
vi.mock('../../components/layout/FirmGroup', () => ({ FirmGroup: () => null }));
vi.mock('../../components/layout/SidebarDisplayControls', () => ({ SidebarDisplayControls: () => null }));

const { Sidebar } = await import('../../components/layout/Sidebar');
const { LicenseNotice, isProPath } = await import('../../components/layout/LicenseNotice');
const { LicensePage } = await import('./LicensePage');

const BUY = 'https://vibemyfirm.com/firm-page';
const person = (n: string, o = {}) => ({ user_id: n, name: n, email: `${n}@example.com`, has_seat: false, read_only: false, ...o });
const view = (o: Partial<LicenseAdmin> = {}): LicenseAdmin => ({
  asks: true,
  key: {
    key_id: 'VMF-TEST-0005', firm_name: 'Example CPA LLC', issued: '2027-01-01', source: 'page', covers: true,
    line: { level: 'pro', seats: 2, major: 1, free_majors_until: '2028-12-15' },
  },
  saved: { key_id: 'VMF-TEST-0005', saved_at: '2027-01-02T15:00:00.000Z', saved_by: 'Dana' },
  status: 'ok', trial: { active: false, day: 200, days_left: 0, ends_on: '2027-03-31' }, grace: null,
  seats: { used: 1, limit: 2 }, people: [person('Ann', { has_seat: true }), person('Bob')], problems: [], notice: null, buy_url: BUY, ...o,
});
/** Answers GETs with these; anything else with the current page. */
function answers(status: LicenseStatus | Error, page: LicenseAdmin | { asks: false } = view()) {
  api.mockImplementation(async (url, init) => {
    if (url === '/license') { if (status instanceof Error) throw status; return status; }
    if (url.startsWith('/admin/license')) return page;
    throw new Error(`unexpected ${init?.method ?? 'GET'} ${url}`);
  });
}

beforeEach(() => {
  api.mockReset();
  me.isSuperAdmin = true;
  localStorage.clear();
  localStorage.setItem('accessToken', 't');
});

describe('while the app asks for no key', () => {
  it.each([['the server says so', { asks: false }], ['the API has no license support', new ApiError('Not found', 'NOT_FOUND', undefined, 404)]] as const)(
    'shows nothing when %s', async (_n, status) => {
      answers(status as LicenseStatus);
      renderRoute(<><LicenseNotice /><Sidebar /></>, { route: '/practice/client-portal' });
      await waitFor(() => expect(api).toHaveBeenCalledWith('/license', undefined));
      fireEvent.click(screen.getByRole('button', { name: 'Admin' }));
      expect(screen.getByRole('link', { name: 'System Settings' })).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: 'License' })).toBeNull();
      expect(screen.queryByText(/Licensed to/)).toBeNull();
      expect(screen.queryByRole('status')).toBeNull();
    });

  it('the page says no key is needed', async () => {
    answers({ asks: false }, { asks: false });
    renderRoute(<LicensePage />);
    expect(await screen.findByText(/need a license key/)).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
  });
});

describe('menu', () => {
  it('shows the firm name to everyone, and the page to super admins', async () => {
    answers({ asks: true, licensed_to: 'Example CPA LLC', read_only: null });
    const { unmount } = renderRoute(<Sidebar />);
    expect(await screen.findByText('Licensed to Example CPA LLC')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Admin' }));
    expect(screen.getByRole('link', { name: 'License' })).toHaveAttribute('href', '/admin/license');
    unmount();
    me.isSuperAdmin = false;
    renderRoute(<Sidebar />);
    expect(await screen.findByText('Licensed to Example CPA LLC')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'License' })).toBeNull();
  });
});

describe('the line above the page', () => {
  const readOnly = "This is read-only. You don't have a Pro seat. Ask your MyBooks administrator for one.";
  it('tells staff why on Pro screens only, with no buy link', async () => {
    answers({ asks: true, licensed_to: 'Example CPA LLC', read_only: readOnly });
    const { unmount } = renderRoute(<LicenseNotice />, { route: '/tax-estimator/taxpayers' });
    expect(await screen.findByRole('status')).toHaveTextContent(readOnly);
    expect(screen.queryByRole('link')).toBeNull();
    unmount();
    const { queryClient } = renderRoute(<LicenseNotice />, { route: '/invoices' });
    await waitFor(() => expect(queryClient.getQueryData(['license'])).toBeDefined());
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('tells administrators everywhere, with the way to fix it', async () => {
    answers({ asks: true, licensed_to: null, read_only: null, notice: { tone: 'warning', text: 'The Pro trial ends soon.' }, buy_url: BUY });
    const { unmount } = renderRoute(<LicenseNotice />, { route: '/invoices' });
    expect(await screen.findByRole('status')).toHaveTextContent('The Pro trial ends soon.');
    expect(screen.getByRole('link', { name: 'Buy a license' })).toHaveAttribute('href', BUY);
    expect(screen.getByRole('link', { name: 'License' })).toHaveAttribute('href', '/admin/license');
    unmount();
    const { queryClient } = renderRoute(<LicenseNotice />, { route: '/admin/license' }); // the page says it itself
    await waitFor(() => expect(queryClient.getQueryData(['license'])).toBeDefined());
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('knows the Pro screens', () => {
    for (const p of ['/practice/client-portal', '/practice/report-builder', '/tax-estimator', '/tax-estimator/x/1']) expect(isProPath(p), p).toBe(true);
    for (const p of ['/', '/practice/close', '/reports/packs', '/practice/client-portals', '/dashboard/tax-estimates']) expect(isProPath(p), p).toBe(false);
  });
});

describe('License page', () => {
  it('shows the firm, the key, the line, the seats and the free upgrade date', async () => {
    answers({ asks: true });
    renderRoute(<LicensePage />);
    expect(await screen.findByText('Example CPA LLC')).toBeInTheDocument();
    for (const t of ['1 of 2 in use', 'New versions released by December 15, 2028', 'Pro']) expect(screen.getAllByText(t).length, t).toBeGreaterThan(0);
    expect(screen.getByText(/issued January 1, 2027/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Buy or change a license/ })).toHaveAttribute('href', BUY);
  });

  it('shows the trial and grace days left, and an upgrade date without an end', async () => {
    const key = { ...view().key!, line: { ...view().key!.line!, free_majors_until: '9999-12-31' } };
    answers({ asks: true }, view({ key, trial: { active: true, day: 89, days_left: 2, ends_on: '2027-03-31' }, grace: { ends_on: '2027-06-30', days_left: 1 }, problems: ['The license key file on the server can\'t be read.'] }));
    renderRoute(<LicensePage />);
    expect(await screen.findByText('Ends March 31, 2027 (2 days left)')).toBeInTheDocument();
    expect(screen.getByText('Until June 30, 2027 (1 day left)')).toBeInTheDocument();
    expect(screen.getByText('Always')).toBeInTheDocument();
    expect(screen.getByText(/key file on the server can't be read/)).toBeInTheDocument();
  });

  it('saves a pasted key and a .vibekey file, and shows why one is refused', async () => {
    answers({ asks: true }, view({ key: null, saved: null, status: 'no_key' }));
    renderRoute(<LicensePage />);
    const box = await screen.findByLabelText('Paste your key');
    expect(screen.getByRole('button', { name: 'Save key' })).toBeDisabled();
    fireEvent.change(box, { target: { value: 'VMF1.a.b' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save key' }));
    expect(await screen.findByText('The key was saved.')).toBeInTheDocument();
    expect(api).toHaveBeenCalledWith('/admin/license/key', { method: 'PUT', body: JSON.stringify({ key: 'VMF1.a.b' }) });
    expect(box).toHaveValue('');

    api.mockRejectedValueOnce(new ApiError("This isn't a license key.", 'LICENSE_KEY_INVALID', undefined, 400));
    const file = new File(['nonsense'], 'firm.vibekey');
    Object.defineProperty(file, 'text', { value: async () => 'nonsense' });
    fireEvent.change(screen.getByLabelText('Upload .vibekey file'), { target: { files: [file] } });
    expect(await screen.findByRole('alert')).toHaveTextContent("This isn't a license key.");

    const calls = api.mock.calls.length;
    fireEvent.change(screen.getByLabelText('Upload .vibekey file'), { target: { files: [new File(['x'.repeat(9000)], 'photo.png')] } });
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Choose the .vibekey file'));
    expect(api.mock.calls.length).toBe(calls);
  });

  it('asks before removing the key', async () => {
    answers({ asks: true });
    renderRoute(<LicensePage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Remove key' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('Nothing is deleted');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove key' }));
    await waitFor(() => expect(api).toHaveBeenCalledWith('/admin/license/key', { method: 'DELETE' }));
  });

  it('gives and takes seats', async () => {
    answers({ asks: true });
    renderRoute(<LicensePage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Give Bob a Pro seat' }));
    await waitFor(() => expect(api).toHaveBeenCalledWith('/admin/license/seats/Bob', { method: 'PUT' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Remove the Pro seat of Ann' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Remove the Pro seat of Ann' }));
    await waitFor(() => expect(api).toHaveBeenCalledWith('/admin/license/seats/Ann', { method: 'DELETE' }));
  });

  it('has no seats to give on a Developer license', async () => {
    answers({ asks: true }, view({ key: { ...view().key!, line: { level: 'developer', seats: null, major: 1, free_majors_until: '2028-12-15' } }, seats: { used: 0, limit: null } }));
    renderRoute(<LicensePage />);
    expect(await screen.findByText(/no seat limit/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /seat/ })).toBeNull();
  });
});
