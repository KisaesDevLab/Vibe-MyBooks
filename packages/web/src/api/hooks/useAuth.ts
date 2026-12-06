// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { LoginInput, RegisterInput, User, UserType, EffectivePermissions, MeFirmCapabilities, ClientBankingStatus, ClientPortalActivity } from '@kis-books/shared';
import { apiClient, setTokens, clearTokens } from '../client';
import { ssoSignOut } from '../../features/auth/sso';

// The wire User type from shared has userType optional; the
// MeResponse User is the same but the consumer-side helper below
// normalizes missing values to 'staff' for backwards compatibility
// with pre-Phase-1 servers.
export type UserWithType = User & { userType: UserType };

interface AuthResponse {
  user: User;
  tokens: { accessToken: string };
}

export function useLogin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: LoginInput) => {
      const data = await apiClient<AuthResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      setTokens(data.tokens);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['me'] });
    },
  });
}

export function useRegister() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: RegisterInput) => {
      const data = await apiClient<AuthResponse>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      setTokens(data.tokens);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['me'] });
    },
  });
}

export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      // A session from firm single sign-on ends there too: MyBooks ends it
      // and hands back the firm sign-in's sign-out address.
      const ssoLocation = await ssoSignOut();
      // The refresh token lives in an HttpOnly cookie; the server reads it
      // off the request automatically and clears the cookie on response.
      await apiClient('/auth/logout', {
        method: 'POST',
        body: JSON.stringify({}),
      }).catch(() => {});
      clearTokens();
      if (ssoLocation) window.location.assign(ssoLocation);
    },
    onSuccess: () => {
      queryClient.clear();
    },
  });
}

export function useChangePassword() {
  return useMutation({
    mutationFn: async (input: { currentPassword: string; newPassword: string }) => {
      const data = await apiClient<{ message: string; tokens: { accessToken: string } }>('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      // The server revokes every session and re-mints one for this device;
      // adopt the new access token (the rotated refresh token arrives as an
      // HttpOnly cookie automatically).
      setTokens(data.tokens);
      return data;
    },
  });
}

export interface AccessibleTenant {
  tenantId: string;
  tenantName: string;
  role?: string;
  isActive?: boolean;
  // ISO timestamp of when the user last switched into this tenant (null if
  // never). Backend returns accessibleTenants ordered most-recent-first.
  lastAccessedAt?: string | null;
}

export interface MeResponse {
  user: User;
  branding?: { appName: string; isCustomName: boolean };
  accessibleTenants?: AccessibleTenant[];
  activeTenantId?: string;
  // Effective per-resource access levels resolved by the server. The UI
  // gates identically to the backend by reading this map (see
  // usePermissions). Optional so a pre-permission server still parses.
  permissions?: EffectivePermissions;
  // Firm member access rights: owner-parity elevations on the active tenant
  // and delegated-admin capabilities across firms. Optional so a pre-
  // capability server still parses; consumers must treat absent as none
  // (useFirmCapabilities fails CLOSED).
  firmCapabilities?: MeFirmCapabilities;
}

export function useMe() {
  return useQuery({
    queryKey: ['me'],
    queryFn: () => apiClient<MeResponse>('/auth/me'),
    retry: false,
    staleTime: 5 * 60 * 1000,
    enabled: !!localStorage.getItem('accessToken'),
  });
}

/**
 * Bank-feed backlog + Plaid freshness per client, for the Clients screen.
 * Separate from useMe so the aggregate queries don't sit on the app-boot path;
 * the table renders from /me immediately and fills these columns in after.
 */
export function useClientBankingStatus(enabled = true) {
  return useQuery({
    queryKey: ['client-banking-status'],
    queryFn: () => apiClient<{ data: ClientBankingStatus[] }>('/auth/accessible-tenants/banking'),
    staleTime: 60 * 1000,
    enabled: enabled && !!localStorage.getItem('accessToken'),
  });
}

// Unread client submissions + overdue document requests per client, for the
// Clients screen's attention icons. Same shape of fetch as the banking one.
export function useClientPortalActivity(enabled = true) {
  return useQuery({
    queryKey: ['client-portal-activity'],
    queryFn: () => apiClient<{ data: ClientPortalActivity[] }>('/auth/accessible-tenants/portal-activity'),
    staleTime: 60 * 1000,
    enabled: enabled && !!localStorage.getItem('accessToken'),
  });
}
