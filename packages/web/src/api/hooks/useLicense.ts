// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../client';

// License keys (packages/sso/src/license). While the installed version asks
// for no key, both answers are `{ asks: false }` and nothing shows anywhere.

export interface LicenseNoticeText {
  tone: 'warning' | 'error';
  text: string;
}

/** What everyone signed in may know. */
export interface LicenseStatus {
  asks: boolean;
  /** The firm's name on the key. */
  licensed_to?: string | null;
  /** Why the Pro features are read-only for this person, or null. */
  read_only?: string | null;
  /** Super admins only. */
  notice?: LicenseNoticeText | null;
  buy_url?: string;
}

export interface LicensePerson {
  user_id: string;
  name: string;
  email: string;
  has_seat: boolean;
  read_only: boolean;
}

/** The License page (super admins). */
export interface LicenseAdmin {
  asks: true;
  key: {
    key_id: string;
    firm_name: string;
    issued: string;
    source: 'page' | 'file';
    line: { level: 'pro' | 'developer'; seats: number | null; major: number; free_majors_until: string } | null;
    covers: boolean;
  } | null;
  saved: { key_id: string | null; saved_at: string; saved_by: string | null } | null;
  status: 'trial' | 'no_key' | 'no_line' | 'ok' | 'grace' | 'over';
  trial: { active: boolean; day: number; days_left: number; ends_on: string } | null;
  grace: { ends_on: string; days_left: number } | null;
  seats: { used: number; limit: number | null };
  people: LicensePerson[];
  problems: string[];
  notice: LicenseNoticeText | null;
  buy_url: string;
}

const ADMIN_KEY = ['admin', 'license'];

export function useLicense() {
  return useQuery({
    queryKey: ['license'],
    queryFn: () => apiClient<LicenseStatus>('/license'),
    // An API without license support answers 404: same as "asks for nothing".
    retry: false,
    staleTime: 5 * 60 * 1000,
    enabled: !!localStorage.getItem('accessToken'),
  });
}

export function useAdminLicense() {
  return useQuery({
    queryKey: ADMIN_KEY,
    queryFn: () => apiClient<LicenseAdmin | { asks: false }>('/admin/license'),
  });
}

function useLicenseChange<T>(send: (arg: T) => Promise<LicenseAdmin>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: send,
    onSuccess: (data) => {
      client.setQueryData(ADMIN_KEY, data);
      void client.invalidateQueries({ queryKey: ['license'] });
    },
  });
}

export const useSaveLicenseKey = () =>
  useLicenseChange((key: string) => apiClient<LicenseAdmin>('/admin/license/key', { method: 'PUT', body: JSON.stringify({ key }) }));
export const useRemoveLicenseKey = () =>
  useLicenseChange((_: void) => apiClient<LicenseAdmin>('/admin/license/key', { method: 'DELETE' }));
export const useSetProSeat = () =>
  useLicenseChange(({ userId, on }: { userId: string; on: boolean }) =>
    apiClient<LicenseAdmin>(`/admin/license/seats/${userId}`, { method: on ? 'PUT' : 'DELETE' }));
