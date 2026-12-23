// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// MCP access: the firm's switch for its managed clients, the owner's switch
// for one company, and what a person needs to connect an AI assistant.

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../client';
import { disconnectOAuthApp, listOAuthApps, type OAuthApp } from '../oauthApps';

export type ClientMcpState = 'on' | 'off' | 'partly' | 'no_company';
export type CompanyAiConsent = 'ok' | 'system_disabled' | 'system_disclosure_not_accepted' | 'company_not_opted_in' | 'consent_stale' | 'task_disabled';

export interface FirmMcpClient {
  tenantId: string;
  name: string;
  mcp: ClientMcpState;
  companyCount: number;
  companies: Array<{ id: string; name: string; mcpEnabled: boolean; aiConsent: CompanyAiConsent }>;
  hiddenCompanies: number;
  aiConsentOk: number;
  canOpen: boolean;
  blocked: { code: string; message: string } | null;
}

export interface FirmMcpAccess {
  systemMcpEnabled: boolean;
  clients: FirmMcpClient[];
  total: number;
  limit: number;
  offset: number;
}

export interface McpChangeResult {
  tenantId: string;
  name: string | null;
  status: 'changed' | 'unchanged' | 'failed';
  companiesChanged: number;
  code?: string;
  message?: string;
}

export function useFirmMcpAccess(firmId: string, params: { search: string; limit: number; offset: number }) {
  const qs = new URLSearchParams({ limit: String(params.limit), offset: String(params.offset) });
  if (params.search.trim()) qs.set('search', params.search.trim());
  return useQuery({
    queryKey: ['firms', firmId, 'mcp-access', params],
    queryFn: () => apiClient<FirmMcpAccess>(`/firms/${firmId}/mcp-access?${qs}`),
    enabled: !!firmId,
    placeholderData: keepPreviousData,
  });
}

export function useSetFirmMcpAccess(firmId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { tenantIds: string[]; enabled: boolean }) =>
      apiClient<{ results: McpChangeResult[] }>(`/firms/${firmId}/mcp-access`, { method: 'PUT', body: JSON.stringify(input) }),
    // Also after an error: some clients may have been changed before it.
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['firms', firmId, 'mcp-access'] });
      qc.invalidateQueries({ queryKey: ['company'] });
      qc.invalidateQueries({ queryKey: ['mcp-connection'] });
    },
  });
}

export function useSetCompanyMcpAccess() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (enabled: boolean) =>
      apiClient<{ mcpEnabled: boolean }>('/company/mcp-access', { method: 'PUT', body: JSON.stringify({ enabled }) }),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['company'] });
      qc.invalidateQueries({ queryKey: ['mcp-connection'] });
    },
  });
}

export type McpCheckCode =
  | 'mcp_off' | 'oauth_off' | 'address_not_public' | 'address_tailnet'
  | 'no_clients' | 'mcp_off_every_client' | 'no_client_opens'
  | 'ai_system_off' | 'ai_disclosure' | 'ai_consent_every_client'
  | 'staff_ip_allowlist';

export interface McpConnection {
  address: string;
  checks: Array<{ code: McpCheckCode; severity: 'blocks' | 'practice' | 'check' }>;
  clients: Array<{
    id: string; name: string; role: string; reachable: boolean; reason: string | null; practice: boolean; practiceReason: string | null;
  }>;
  total: number;
  limit: number;
  offset: number;
}

export function useMcpConnection(params: { limit: number; offset: number }) {
  return useQuery({
    queryKey: ['mcp-connection', params],
    queryFn: () => apiClient<McpConnection>(`/users/me/mcp-connection?limit=${params.limit}&offset=${params.offset}`),
    placeholderData: keepPreviousData,
  });
}

const OAUTH_APPS_KEY = ['oauth', 'apps'];

export function useOAuthApps(enabled = true) {
  return useQuery({ queryKey: OAUTH_APPS_KEY, queryFn: listOAuthApps, enabled });
}

export function useDisconnectOAuthApp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (app: OAuthApp) => disconnectOAuthApp(app.clientId),
    onSettled: () => qc.invalidateQueries({ queryKey: OAUTH_APPS_KEY }),
  });
}
