// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.
// Live Help API hooks (docs/build-plans/live-help-plan.md). The client side
// is /help; the firm side is /firms/:firmId/help.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { HelpRequestStatus, LiveHelpSettings } from '@kis-books/shared';
import { apiClient } from '../../api/client';

// ── Client ─────────────────────────────────────────────────────────────────

export interface ClientRequestView {
  id: string;
  status: HelpRequestStatus;
  shareSessionId: string | null;
  createdAt: string;
  helperName: string | null;
  colleagueName: string | null;
  callbackSent: boolean;
  expiresAt: string;
}

export interface ClientHelpState {
  available: boolean;
  firmName: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  request: ClientRequestView | null;
}

export const CLIENT_STATE_KEY = ['live-help', 'state'] as const;

/** Polled: every 3 s while a request is open, else every minute (hours open and close). */
export function useClientHelpState() {
  return useQuery({
    queryKey: CLIENT_STATE_KEY,
    queryFn: () => apiClient<ClientHelpState>('/help/state'),
    retry: false,
    refetchInterval: (q) => {
      const s = q.state.data?.request?.status;
      return s === 'waiting' || s === 'active' ? 3000 : 60_000;
    },
  });
}

export function useAskForHelp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (pagePath: string) =>
      apiClient<{ request: ClientRequestView }>('/help/requests', { method: 'POST', body: JSON.stringify({ pagePath }) }),
    onSettled: () => qc.invalidateQueries({ queryKey: CLIENT_STATE_KEY }),
  });
}

export function useStopHelp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiClient<{ status: HelpRequestStatus }>(`/help/requests/${id}/stop`, { method: 'POST' }),
    onSettled: () => qc.invalidateQueries({ queryKey: CLIENT_STATE_KEY }),
  });
}

export function useLeaveCallback() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; note: string }) =>
      apiClient<{ request: ClientRequestView }>(`/help/requests/${v.id}/callback`, { method: 'POST', body: JSON.stringify({ note: v.note }) }),
    onSettled: () => qc.invalidateQueries({ queryKey: CLIENT_STATE_KEY }),
  });
}

export const fetchClientTicket = (id: string) =>
  apiClient<{ ticket: string }>(`/help/requests/${id}/ticket`, { method: 'POST' }).then((r) => r.ticket);

/** The route pattern of a path: record ids become :id, the query is dropped. */
export function routePattern(pathname: string): string {
  const parts = pathname.split('/').map((seg) =>
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(seg) || /^\d+$/.test(seg) ? ':id' : seg,
  );
  const path = parts.join('/').replace(/[^A-Za-z0-9/_:-]/g, '');
  return (path.startsWith('/') ? path : `/${path}`).slice(0, 200);
}

// ── Firm ───────────────────────────────────────────────────────────────────

export interface HelpSettingsView {
  settings: LiveHelpSettings;
  saved: boolean;
  openNow: boolean;
  canEdit: boolean;
  serverAllowsHelp: boolean;
}

export interface QueueItem {
  id: string;
  status: HelpRequestStatus;
  tenantId: string;
  companyName: string;
  requesterName: string;
  requesterRole: string | null;
  requesterEmail: string | null;
  pagePath: string | null;
  createdAt: string;
  realerted: boolean;
  expiresAt: string;
  helperUserId: string | null;
  helperName: string | null;
  colleagueUserId: string | null;
  colleagueName: string | null;
  answeredAt: string | null;
  endedAt: string | null;
  endReason: string | null;
  callbackNote: string | null;
  callbackAt: string | null;
  callbackDoneAt: string | null;
  callbackDoneByName: string | null;
}

export interface HelpQueue {
  waiting: QueueItem[];
  active: QueueItem[];
  missed: QueueItem[];
  endedToday: QueueItem[];
}

export interface WaitingCount {
  waiting: number;
  /** Waiting past 3 minutes (the re-alert). */
  realerted: number;
  missed: number;
  enabled: boolean;
  serverAllowsHelp?: boolean;
}

const firmKey = (firmId: string, ...rest: string[]) => ['firms', firmId, 'help', ...rest];

export function useFirmHelpSettings(firmId: string) {
  return useQuery({
    queryKey: firmKey(firmId, 'settings'),
    queryFn: () => apiClient<HelpSettingsView>(`/firms/${firmId}/help/settings`),
    enabled: !!firmId,
  });
}

export function useSaveFirmHelpSettings(firmId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (settings: LiveHelpSettings) =>
      apiClient(`/firms/${firmId}/help/settings`, { method: 'PUT', body: JSON.stringify(settings) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: firmKey(firmId) }),
  });
}

export function useHelpQueue(firmId: string) {
  return useQuery({
    queryKey: firmKey(firmId, 'queue'),
    queryFn: () => apiClient<HelpQueue>(`/firms/${firmId}/help/queue`),
    enabled: !!firmId,
    refetchInterval: 5000,
  });
}

/** The sidebar badge, refreshed every 15 s. */
export function useHelpWaiting(firmId: string | null) {
  return useQuery({
    queryKey: firmKey(firmId ?? '', 'waiting'),
    queryFn: () => apiClient<WaitingCount>(`/firms/${firmId}/help/waiting`),
    enabled: !!firmId,
    refetchInterval: 15_000,
    retry: false,
  });
}

export function useJoinHelp(firmId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiClient<{ participantId: string; shareSessionId: string }>(`/firms/${firmId}/help/requests/${id}/join`, { method: 'POST' }),
    onSettled: () => qc.invalidateQueries({ queryKey: firmKey(firmId) }),
  });
}

export function useCallbackDone(firmId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiClient(`/firms/${firmId}/help/requests/${id}/callback-done`, { method: 'POST' }),
    onSettled: () => qc.invalidateQueries({ queryKey: firmKey(firmId) }),
  });
}

export function useColleagues(firmId: string, enabled: boolean) {
  return useQuery({
    queryKey: firmKey(firmId, 'colleagues'),
    queryFn: () => apiClient<{ colleagues: { userId: string; name: string }[] }>(`/firms/${firmId}/help/colleagues`),
    enabled: !!firmId && enabled,
  });
}

export function useInviteColleague(firmId: string, requestId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) =>
      apiClient<{ colleagueName: string | null }>(`/firms/${firmId}/help/requests/${requestId}/invite`, { method: 'POST', body: JSON.stringify({ userId }) }),
    onSettled: () => qc.invalidateQueries({ queryKey: firmKey(firmId) }),
  });
}

export const fetchStaffTicket = (firmId: string, id: string) =>
  apiClient<{ ticket: string; participantId: string }>(`/firms/${firmId}/help/requests/${id}/ticket`, { method: 'POST' });

export const endStaffSession = (firmId: string, id: string) =>
  apiClient<{ ended: boolean }>(`/firms/${firmId}/help/requests/${id}/end`, { method: 'POST' });

export interface HelpLogFilters {
  from?: string;
  to?: string;
  tenantId?: string;
  staffUserId?: string;
  outcome?: HelpRequestStatus;
  limit: number;
  offset: number;
}

export function logQueryString(f: Omit<HelpLogFilters, 'limit' | 'offset'> & Partial<Pick<HelpLogFilters, 'limit' | 'offset'>>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) if (v !== undefined && v !== '') p.set(k, String(v));
  return p.toString();
}

export function useHelpLog(firmId: string, filters: HelpLogFilters) {
  return useQuery({
    queryKey: firmKey(firmId, 'log', JSON.stringify(filters)),
    queryFn: () => apiClient<{ items: QueueItem[]; total: number }>(`/firms/${firmId}/help/log?${logQueryString(filters)}`),
    enabled: !!firmId,
  });
}

// ── Words shared by the pages ──────────────────────────────────────────────

export const END_REASONS: Record<string, string> = {
  ended_by_client: 'Client ended it',
  ended_by_staff: 'Staff ended it',
  cancelled_by_client: 'Client cancelled',
  no_one_joined: 'No one joined in 10 minutes',
  idle_timeout: 'Idle for 90 seconds',
  expired: 'Reached the time limit',
  kill_switch: 'Screen sharing was turned off',
  sharer_disconnected: 'Client closed MyBooks',
  help_duplicate: 'Duplicate request',
};

export function minutesSince(iso: string, now: number = Date.now()): number {
  return Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000));
}

export function durationText(from: string | null, to: string | null): string {
  if (!from) return '—';
  const ms = (to ? new Date(to).getTime() : Date.now()) - new Date(from).getTime();
  const m = Math.max(0, Math.round(ms / 60_000));
  return m < 1 ? 'under a minute' : m === 1 ? '1 minute' : `${m} minutes`;
}
