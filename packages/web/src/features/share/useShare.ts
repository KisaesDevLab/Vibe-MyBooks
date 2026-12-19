// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// React-query hooks for Settings → Screen Sharing: the session log and the
// company switch. Live Help's own hooks live in features/live-help/api.ts.

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../api/client';

export interface ShareParticipantView {
  id: string;
  viewerName: string;
  viewerFirmName: string;
  status: 'requested' | 'approved' | 'denied' | 'lapsed' | 'ejected' | 'left';
  isCrossFirm: boolean;
  scopeWarningShown?: boolean;
  requestedAt: string;
  approvedAt: string | null;
  endedAt: string | null;
}

// ── Admin ──────────────────────────────────────────────────────────────────

export interface AdminShareSessionRow {
  session: {
    id: string;
    status: string;
    createdAt: string;
    endedAt: string | null;
    endedReason: string | null;
    entityContext: string | null;
    bytesRelayed: number;
  };
  sharerName: string;
  participants: ShareParticipantView[];
}

export function useAdminShareSessions(filters: { crossFirmOnly?: boolean } = {}) {
  return useQuery({
    queryKey: ['share', 'admin-sessions', filters],
    queryFn: () =>
      apiClient<{ sessions: AdminShareSessionRow[] }>(
        `/share/admin/sessions${filters.crossFirmOnly ? '?crossFirm=1' : ''}`,
      ),
  });
}

export interface TenantShareSettingsView {
  enabled?: boolean | null;
  allowInboundCrossFirm?: boolean;
  globalEnabled: boolean;
}

export function useTenantShareSettings() {
  return useQuery({
    queryKey: ['share', 'tenant-settings'],
    queryFn: () => apiClient<TenantShareSettingsView>('/share/admin/settings'),
    retry: false,
  });
}

export function useUpdateTenantShareSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (settings: { enabled?: boolean | null; allowInboundCrossFirm?: boolean }) =>
      apiClient<TenantShareSettingsView>('/share/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(settings),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['share', 'tenant-settings'] }),
  });
}
