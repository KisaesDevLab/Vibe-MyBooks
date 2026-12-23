// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { APP_BASE, getAccessToken, refreshAccessToken } from '../../api/client';
import { Button } from '../../components/ui/Button';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { ErrorMessage } from '../../components/ui/ErrorMessage';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toaster';
import { Plug, Trash2 } from 'lucide-react';

interface OAuthApp {
  clientId: string;
  name: string;
  scopes: string;
  authorizedAt: string;
}

// The OAuth routes live beside /api, under the app's install path (which is
// not always the site root), like the consent page's.
const OAUTH_BASE = `${APP_BASE}/oauth`;

/** A signed-in call to an OAuth route; renews a lapsed access token once. */
async function oauthFetch(path: string, method: 'GET' | 'DELETE' = 'GET'): Promise<unknown> {
  const send = () => fetch(`${OAUTH_BASE}${path}`, {
    method,
    headers: { Authorization: `Bearer ${getAccessToken() ?? ''}` },
  });
  let res = await send();
  if (res.status === 401 && (await refreshAccessToken().catch(() => null))) res = await send();
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const o = body as { error?: { message?: unknown }; error_description?: unknown } | null;
    const message = typeof o?.error_description === 'string' ? o.error_description
      : typeof o?.error?.message === 'string' ? o.error.message
      : `The server answered with an error (${res.status}).`;
    throw new Error(message);
  }
  return body;
}

export function ConnectedAppsPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [revokeTarget, setRevokeTarget] = useState<OAuthApp | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['oauth', 'apps'],
    queryFn: async (): Promise<{ apps: OAuthApp[] }> => {
      const body = await oauthFetch('/apps') as { apps?: OAuthApp[] } | null;
      return { apps: Array.isArray(body?.apps) ? body.apps : [] };
    },
  });

  const revoke = useMutation({
    mutationFn: (app: OAuthApp) => oauthFetch(`/apps/${encodeURIComponent(app.clientId)}`, 'DELETE'),
    onSuccess: (_result, app) => {
      queryClient.invalidateQueries({ queryKey: ['oauth', 'apps'] });
      toast.success(`Access revoked for ${app.name}`);
    },
    onError: (e: Error, app) => toast.error(`Could not revoke access for ${app.name}`, { detail: e.message }),
  });

  if (isLoading) return <LoadingSpinner className="py-12" />;
  if (isError) return <ErrorMessage message="Could not load your connected apps." onRetry={() => refetch()} />;
  const apps = data?.apps || [];

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-2">Connected Apps</h1>
      <p className="text-sm text-gray-500 mb-6">Third-party applications you've authorized to access your data.</p>

      {apps.length === 0 ? (
        <div className="bg-white rounded-lg border border-gray-200 p-12 text-center text-gray-500">
          <Plug className="h-12 w-12 mx-auto mb-4 text-gray-300" />
          <p>No connected apps. When you authorize an application, it will appear here.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {apps.map((app: OAuthApp) => (
            <div key={app.clientId} className="bg-white rounded-lg border border-gray-200 shadow-sm p-4 flex items-center justify-between">
              <div>
                <p className="font-medium text-gray-900">{app.name}</p>
                <p className="text-xs text-gray-500">Scopes: {app.scopes} · Authorized: {new Date(app.authorizedAt).toLocaleDateString()}</p>
              </div>
              <Button variant="danger" size="sm" onClick={() => setRevokeTarget(app)} loading={revoke.isPending}>
                <Trash2 className="h-4 w-4 mr-1" /> Revoke
              </Button>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={!!revokeTarget}
        title={`Revoke access for ${revokeTarget?.name ?? ''}?`}
        message="The application will lose access to your data immediately. It will need to be re-authorized to reconnect."
        confirmLabel="Revoke"
        variant="danger"
        onCancel={() => setRevokeTarget(null)}
        onConfirm={() => {
          if (revokeTarget) revoke.mutate(revokeTarget);
          setRevokeTarget(null);
        }}
      />
    </div>
  );
}
