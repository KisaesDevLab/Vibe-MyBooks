// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Firm single sign-on (Vibe Auth) on the browser side. The API serves it at
// `<app>/auth/*` (packages/sso) only on an Appliance where Vibe Auth is set
// up; everywhere else those paths fall through to the SPA's index.html, so
// a reply that is not JSON means "no single sign-on" and the login page is
// exactly as before. MyBooks's own sign-in always stays (owner 2026-12-05).

import { APP_BASE, getAccessToken, setTokens } from '../../api/client';

export interface SsoStatus {
  mode: 'local' | 'both' | 'oidc_only';
  idpName: string;
  startPath: string;
}

/** Set while the current session came from single sign-on, so sign-out also ends it there. */
const SSO_SESSION_KEY = 'ssoSession';

/** Is single sign-on offered here? null when not (or unreachable). */
export async function fetchSsoStatus(signal?: AbortSignal): Promise<SsoStatus | null> {
  try {
    const r = await fetch(`${APP_BASE}/auth/status`, { signal, headers: { Accept: 'application/json' } });
    if (!r.ok || !(r.headers.get('content-type') ?? '').includes('application/json')) return null;
    const body: unknown = await r.json();
    return parseSsoStatus(body);
  } catch {
    return null;
  }
}

export function parseSsoStatus(body: unknown): SsoStatus | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as { mode?: unknown; oidc?: { enabled?: unknown; idpName?: unknown; startPath?: unknown } };
  if (b.mode !== 'both' && b.mode !== 'oidc_only') return null;
  if (!b.oidc || b.oidc.enabled !== true || typeof b.oidc.startPath !== 'string') return null;
  // Only a path on this site: never send the browser somewhere a reply names.
  if (!b.oidc.startPath.startsWith('/') || b.oidc.startPath.startsWith('//')) return null;
  return {
    mode: b.mode,
    idpName: typeof b.oidc.idpName === 'string' && b.oidc.idpName.trim() ? b.oidc.idpName.trim() : 'your firm',
    startPath: b.oidc.startPath,
  };
}

/**
 * Back from the firm sign-in: the API put the MyBooks access token on the
 * fragment (`/login#sso_token=…`; the refresh cookie is already set). Store
 * it and take it off the address bar. True when a token was taken.
 */
export function consumeSsoTokenFromHash(): boolean {
  const hash = window.location.hash;
  if (!hash.startsWith('#sso_token=')) return false;
  const token = decodeURIComponent(hash.slice('#sso_token='.length));
  window.history.replaceState(null, '', window.location.pathname + window.location.search);
  if (!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) return false;
  setTokens({ accessToken: token });
  localStorage.setItem(SSO_SESSION_KEY, '1');
  return true;
}

/**
 * Sign-out of a single sign-on session: end it in MyBooks and get the firm
 * sign-in's sign-out address, so the browser can end it there too. Returns
 * that address, or null for a session that did not come from single sign-on
 * (or when the call fails: the normal MyBooks sign-out still runs).
 */
export async function ssoSignOut(): Promise<string | null> {
  if (localStorage.getItem(SSO_SESSION_KEY) !== '1') return null;
  localStorage.removeItem(SSO_SESSION_KEY);
  const token = getAccessToken();
  if (!token) return null;
  try {
    const r = await fetch(`${APP_BASE}/auth/oidc/logout`, {
      method: 'POST',
      credentials: 'include',
      headers: { Authorization: `Bearer ${token}`, 'X-SSO-Logout': 'json', 'X-App-Base': APP_BASE, Accept: 'application/json' },
    });
    if (!r.ok || !(r.headers.get('content-type') ?? '').includes('application/json')) return null;
    const body = (await r.json()) as { location?: unknown };
    return typeof body.location === 'string' && /^(https?:\/\/|\/(?!\/))/.test(body.location) ? body.location : null;
  } catch {
    return null;
  }
}
