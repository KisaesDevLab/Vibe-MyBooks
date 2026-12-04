// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useQueryClient } from '@tanstack/react-query';
import { apiClient, setTokens } from '../api/client';
import { useCompanyContext } from '../providers/CompanyProvider';
import { useToast } from '../components/ui/Toaster';

// Switch the session into `tenantId`, then land on `path` there — the same
// full-navigation switch the Clients screen does, plus a destination.
export function useSwitchAndOpen() {
  const { clearActiveCompany } = useCompanyContext();
  const queryClient = useQueryClient();
  const toast = useToast();
  return async (tenantId: string, path: string) => {
    try {
      const result = await apiClient<{ tokens: { accessToken: string } }>('/auth/switch-tenant', {
        method: 'POST',
        body: JSON.stringify({ tenantId }),
      });
      if (!result?.tokens?.accessToken) throw new Error('Server did not return new access tokens.');
      setTokens(result.tokens);
      clearActiveCompany();
      queryClient.clear();
      window.onbeforeunload = null;
      window.location.assign(`${window.location.origin}${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not switch client.');
    }
  };
}
