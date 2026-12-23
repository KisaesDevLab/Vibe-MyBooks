// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderRoute } from '../../test-utils';
import type { FirmMcpAccess, FirmMcpClient } from '../../api/hooks/useMcpAccess';

const { api, openClient } = vi.hoisted(() => ({ api: vi.fn(), openClient: vi.fn() }));
vi.mock('../../api/client', async (orig) => ({ ...(await orig<typeof import('../../api/client')>()), apiClient: api }));
vi.mock('../../api/hooks/useFirms', () => ({ useFirm: () => ({ data: { name: 'Rivera CPAs' } }) }));
vi.mock('../../hooks/useSwitchAndOpen', () => ({ useSwitchAndOpen: () => openClient }));

const { ApiError } = await import('../../api/client');
const { FirmMcpAccessPage } = await import('./FirmMcpAccessPage');

const client = (tenantId: string, name: string, over: Partial<FirmMcpClient> = {}): FirmMcpClient => ({
  tenantId, name, mcp: 'off', companyCount: 1, hiddenCompanies: 0, aiConsentOk: 0, canOpen: true, blocked: null,
  companies: [{ id: `${tenantId}-c`, name, mcpEnabled: false, aiConsent: 'company_not_opted_in' }], ...over,
});
let list: FirmMcpAccess;
let put: (body: unknown) => Promise<unknown>;

beforeEach(() => {
  list = {
    systemMcpEnabled: true, total: 3, limit: 25, offset: 0,
    clients: [
      client('t1', 'Alpha'),
      client('t2', 'Beta', {
        mcp: 'partly', companyCount: 2, aiConsentOk: 1,
        companies: [{ id: 'b1', name: 'Beta One', mcpEnabled: true, aiConsent: 'ok' }, { id: 'b2', name: 'Beta Two', mcpEnabled: false, aiConsent: 'company_not_opted_in' }],
      }),
      client('t3', 'Gamma', { canOpen: false, companies: [], hiddenCompanies: 1, blocked: { code: 'NO_TENANT_ACCESS', message: 'You do not have access to this client.' } }),
    ],
  };
  put = async () => ({ results: [] });
  openClient.mockReset();
  api.mockReset();
  api.mockImplementation((path: string, init?: RequestInit) => init?.method === 'PUT' ? put(JSON.parse(String(init.body))) : Promise.resolve(list));
});

const render = () => renderRoute(<FirmMcpAccessPage />, { route: '/firm/f1/mcp', path: '/firm/:firmId/mcp' });
const puts = () => api.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === 'PUT');

describe('Firm -> MCP access', () => {
  it('shows on, partly on, consent and why a client cannot be changed', async () => {
    render();
    expect(await screen.findByText('Partly on')).toBeInTheDocument();
    expect(screen.getByText('Beta One (on), Beta Two (off)')).toBeInTheDocument();
    expect(screen.getByText('Accepted by 1 of 2 companies')).toBeInTheDocument();
    expect(screen.getByText('You do not have access to this client.')).toBeInTheDocument();
    expect(screen.getByLabelText('Select Gamma')).toBeDisabled();
    expect(screen.queryByLabelText('Open AI settings of Gamma')).toBeNull();
    fireEvent.click(screen.getByLabelText('Open AI settings of Alpha'));
    expect(openClient).toHaveBeenCalledWith('t1', '/settings/ai');
  });

  it('says what changes, changes nothing before the confirmation, and shows a partial failure', async () => {
    put = async () => ({ results: [
      { tenantId: 't1', name: 'Alpha', status: 'changed', companiesChanged: 1 },
      { tenantId: 't2', name: 'Beta', status: 'failed', companiesChanged: 0, code: 'PERMISSION_DENIED', message: 'Your role does not allow it.' },
    ] });
    render();
    fireEvent.click(await screen.findByLabelText('Select all on this page'));
    expect(screen.getByText('2 selected')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Switch MCP on' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('Switch MCP on for 2 clients?');
    expect(dialog).toHaveTextContent('Now: 1 partly on, 1 off. Every company in each client file is switched on.');
    expect(dialog).toHaveTextContent('This does not accept AI consent');
    expect(puts()).toHaveLength(0);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Switch on' }));
    const result = await screen.findByRole('status', { name: 'Result' });
    expect(result).toHaveTextContent('MCP switched on for 1 client. 1 client was not changed.');
    expect(result).toHaveTextContent('Beta: Your role does not allow it.');
    expect(JSON.parse(String((puts()[0]![1] as RequestInit).body))).toEqual({ tenantIds: ['t1', 't2'], enabled: true });
    expect(screen.getByText('0 selected')).toBeInTheDocument();
  });

  it('keeps the selection when the change fails, and says some may be done', async () => {
    put = async () => { throw new ApiError('Network lost', undefined, undefined, 500); };
    render();
    fireEvent.click(await screen.findByLabelText('Select Alpha'));
    fireEvent.click(screen.getByRole('button', { name: 'Switch MCP off' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Switch off' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Network lost Some clients may already be changed.');
    expect(screen.getByText('1 selected')).toBeInTheDocument();
  });

  it('searches on the server, and has empty, error and not-allowed states', async () => {
    const { unmount } = render();
    fireEvent.change(await screen.findByLabelText('Search clients'), { target: { value: 'zed' } });
    list = { ...list, clients: [], total: 0 };
    expect(await screen.findByText('No client matches "zed".')).toBeInTheDocument();
    expect(api.mock.calls.some(([p]) => String(p).includes('search=zed'))).toBe(true);
    unmount();

    api.mockRejectedValueOnce(new ApiError('boom', undefined, undefined, 500));
    const second = render();
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByText(/manages no clients yet/)).toBeInTheDocument();
    second.unmount();

    api.mockRejectedValue(new ApiError('no', 'FIRM_SUPER_ADMIN_MANAGED', undefined, 403));
    render();
    expect(await screen.findByText(/Only a super admin can manage MCP access/)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Switch MCP on' })).toBeNull());
  });

  it('warns when MCP is off for the whole system', async () => {
    list = { ...list, systemMcpEnabled: false };
    render();
    expect(await screen.findByText(/MCP is off for the whole system/)).toBeInTheDocument();
  });
});
