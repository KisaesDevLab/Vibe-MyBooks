// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderRoute } from '../../test-utils';
import type { McpConnection } from '../../api/hooks/useMcpAccess';
import type { OAuthApp } from '../../api/oauthApps';

const { api, listApps, disconnect, me } = vi.hoisted(() => ({
  api: vi.fn(), listApps: vi.fn(), disconnect: vi.fn(), me: { current: {} as Record<string, unknown> },
}));
vi.mock('../../api/client', async (orig) => ({ ...(await orig<typeof import('../../api/client')>()), apiClient: api }));
vi.mock('../../api/oauthApps', () => ({ listOAuthApps: listApps, disconnectOAuthApp: disconnect }));
vi.mock('../../api/hooks/useAuth', () => ({ useMe: () => ({ data: me.current }) }));

const { ApiError } = await import('../../api/client');
const { ConnectClaudePage } = await import('./ConnectClaudePage');
const { CompanyProfilePage } = await import('../company/CompanyProfilePage');
const { articles } = await import('../help/articles');

const ready: McpConnection = {
  address: 'https://books.firm.com/mcp', checks: [], total: 1, limit: 10, offset: 0,
  clients: [{ id: 'c1', name: 'Alpha Co', role: 'accountant', reachable: true, reason: null, practice: true, practiceReason: null }],
};
const app = (over: Partial<OAuthApp> = {}): OAuthApp => ({
  clientId: 'app-1', name: 'Claude', scopes: 'read,write', authorizedAt: '2026-12-01T00:00:00Z', active: true, ...over,
});

beforeEach(() => {
  api.mockReset().mockResolvedValue(ready);
  listApps.mockReset().mockResolvedValue({ apps: [] });
  disconnect.mockReset().mockResolvedValue({ revoked: true });
});

describe('Settings -> Connect to Claude', () => {
  it('shows the address the server gives, copies it, and puts the Team guide first', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    renderRoute(<ConnectClaudePage />);
    expect(await screen.findByLabelText('Connector address', { selector: 'input' })).toHaveValue('https://books.firm.com/mcp');
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    expect(await screen.findByText('Copied.')).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith('https://books.firm.com/mcp');
    expect(screen.getByText(/Nothing on this server blocks a connection/)).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      '1. Claude Team or Enterprise: the Claude owner, once', '2. Claude Team or Enterprise: each staff member', '3. Individual Claude plans',
    ]);
    // Anthropic's address ranges are linked, never written out.
    expect(document.body.textContent).not.toMatch(/160\.79|153\.61/);
  });

  it('selects the address when the page has no clipboard', async () => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
    renderRoute(<ConnectClaudePage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Copy' }));
    expect(await screen.findByText(/The address is selected/)).toBeInTheDocument();
  });

  it('names each problem with who can fix it, and tells Practice from the connection', async () => {
    api.mockResolvedValue({
      ...ready,
      checks: [
        { code: 'mcp_off', severity: 'blocks' }, { code: 'oauth_off', severity: 'blocks' }, { code: 'address_not_public', severity: 'blocks' },
        { code: 'mcp_off_every_client', severity: 'blocks' }, { code: 'ai_consent_every_client', severity: 'practice' }, { code: 'staff_ip_allowlist', severity: 'check' },
      ],
      clients: [{ ...ready.clients[0]!, reachable: false, reason: 'MCP access is turned off for Alpha Co.', practice: false }],
    } satisfies McpConnection);
    listApps.mockResolvedValue({ apps: [app()] });
    renderRoute(<ConnectClaudePage />);
    const card = await screen.findByRole('region', { name: 'Ready to connect?' });
    expect(within(card).getAllByRole('listitem')).toHaveLength(6);
    expect(card).toHaveTextContent('MCP is off for the whole system. A super admin can turn it on');
    expect(card).toHaveTextContent('A firm admin can switch it on under Firm > MCP access');
    expect(card).toHaveTextContent('Practice tools do not work yet. The other tools do not need this.');
    expect(card).not.toHaveTextContent('Nothing on this server blocks');
    expect(screen.getByText(/MCP access is turned off for Alpha Co/)).toBeInTheDocument();
    expect(await screen.findByText(/You are connected, but requests are refused/)).toBeInTheDocument();
  });

  it('shows connected apps, one that no longer works, and disconnects after a confirmation', async () => {
    listApps.mockResolvedValue({ apps: [app(), app({ clientId: 'app-2', name: 'Old app', active: false }), app({ clientId: 'app-3', name: 'Full', scopes: 'read,practice' })] });
    renderRoute(<ConnectClaudePage />);
    expect(await screen.findByText('No longer works')).toBeInTheDocument();
    expect(screen.getByText(/Practice: not approved. To add it, disconnect and connect again/)).toBeInTheDocument();
    expect(screen.getByText(/Practice: view and changes/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect Claude' }));
    expect(disconnect).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Disconnect' }));
    await waitFor(() => expect(disconnect).toHaveBeenCalledWith('app-1'));
    await waitFor(() => expect(listApps).toHaveBeenCalledTimes(2));
  });

  it('says why it is refused, retries an error, and warns about approval', async () => {
    api.mockRejectedValueOnce(new ApiError('This page is for staff', 'STAFF_ONLY', undefined, 403));
    const first = renderRoute(<ConnectClaudePage />);
    expect(await screen.findByText('This page is for staff.')).toBeInTheDocument();
    first.unmount();
    api.mockRejectedValueOnce(new ApiError('boom', undefined, undefined, 500));
    renderRoute(<ConnectClaudePage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByText(/does not prove that a person approved it/)).toBeInTheDocument();
    expect(screen.getByText(/Do not switch on automatic approval in Claude/)).toBeInTheDocument();
  });
});

describe('Company Profile -> MCP switch', () => {
  const company = { company: { businessName: 'Alpha Co', mcpEnabled: true } };
  it('sends the owner\'s change to its own route', async () => {
    me.current = { user: { role: 'accountant' }, activeTenantId: 't1', accessibleTenants: [{ tenantId: 't1', role: 'owner' }], permissions: {} };
    api.mockImplementation((path: string) => Promise.resolve(path === '/company/mcp-access' ? { mcpEnabled: false } : company));
    renderRoute(<CompanyProfilePage />);
    const box = await screen.findByRole('checkbox');
    await waitFor(() => expect(box).toBeChecked());
    fireEvent.click(box);
    expect(await screen.findByText('MCP access is off for this company')).toBeInTheDocument();
    expect(api).toHaveBeenCalledWith('/company/mcp-access', { method: 'PUT', body: JSON.stringify({ enabled: false }) });
  });

  it('is read-only for anyone else', async () => {
    me.current = { user: { role: 'owner' }, activeTenantId: 't1', accessibleTenants: [{ tenantId: 't1', role: 'accountant' }], permissions: {} };
    api.mockResolvedValue(company);
    renderRoute(<CompanyProfilePage />);
    expect(await screen.findByRole('checkbox')).toBeDisabled();
  });
});

describe('help', () => {
  it('has the three articles the screens link to, and the Practice scopes', () => {
    const body = (id: string) => articles.find((a) => a.id === id)?.body ?? '';
    for (const id of ['connect-to-claude', 'firm-mcp-access', 'mcp-practice-tools']) expect(body(id), id).not.toBe('');
    expect(new Set(articles.map((a) => a.id)).size).toBe(articles.length);
    expect(body('mcp-practice-tools')).toContain('The code does not prove that a person approved.');
    expect(body('mcp-practice-tools')).toContain('Do not switch on automatic approval');
    expect(body('mcp-server')).toContain('`practice_read`');
  });
});
