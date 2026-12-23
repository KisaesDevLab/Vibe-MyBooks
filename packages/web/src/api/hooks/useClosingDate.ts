// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../client';
import type { ClosingDateStatus } from '../../utils/closingDate';

/**
 * The lock date of the active company, whether a closing date password is
 * set, and whether this user may change the date (Settings > Preferences).
 * Under the ['company'] key, so saving company settings refreshes it.
 */
export function useClosingDateStatus() {
  return useQuery({
    queryKey: ['company', 'closing-password'],
    queryFn: () => apiClient<ClosingDateStatus>('/company/closing-password'),
  });
}

/**
 * Set, change or remove the closing date password
 * (PUT /company/closing-password; build the body with closingPasswordBody).
 * Refreshes both closing-date screens: Preferences reads ['company', 'closing-password'],
 * Trial Balance settings reads ['tb', 'closing-date'].
 */
export function useSetClosingPassword() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { currentPassword?: string; newPassword: string | null }) =>
      apiClient<{ closingPasswordSet: boolean }>('/company/closing-password', {
        method: 'PUT',
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      // Only the status, not all of ['company']: refetching the settings would
      // reset unsaved edits on the Preferences form.
      void queryClient.invalidateQueries({ queryKey: ['company', 'closing-password'] });
      void queryClient.invalidateQueries({ queryKey: ['tb', 'closing-date'] });
    },
  });
}

/**
 * The owner's reset of a forgotten closing date password
 * (POST /company/closing-password/reset; build the body with
 * closingPasswordResetBody). The caller's own sign-in password goes in the
 * body and nowhere else; it is left out only when the server said this
 * session (single sign-on) does not need one. Owner or super admin only;
 * the server checks.
 */
export function useResetClosingPassword() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { accountPassword?: string; newPassword: string | null }) =>
      apiClient<{ closingPasswordSet: boolean }>('/company/closing-password/reset', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['company', 'closing-password'] });
      void queryClient.invalidateQueries({ queryKey: ['tb', 'closing-date'] });
    },
  });
}
