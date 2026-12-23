// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { APP_BASE, getAccessToken, refreshAccessToken } from './client';

/** An app the signed-in person connected. Never carries a token. */
export interface OAuthApp {
  clientId: string;
  name: string;
  scopes: string;
  authorizedAt: string;
  /** Its sign-in can still be used or renewed; absent from an older server. */
  active?: boolean;
}

// The OAuth routes live beside /api, under the app's install path (which is
// not always the site root), like the consent page's.
const OAUTH_BASE = `${APP_BASE}/oauth`;

/** A signed-in call to an OAuth route; renews a lapsed access token once. */
export async function oauthFetch(path: string, method: 'GET' | 'DELETE' = 'GET'): Promise<unknown> {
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

export async function listOAuthApps(): Promise<{ apps: OAuthApp[] }> {
  const body = await oauthFetch('/apps') as { apps?: OAuthApp[] } | null;
  return { apps: Array.isArray(body?.apps) ? body.apps : [] };
}

export function disconnectOAuthApp(clientId: string): Promise<unknown> {
  return oauthFetch(`/apps/${encodeURIComponent(clientId)}`, 'DELETE');
}
