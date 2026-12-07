// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Firm single sign-on (Vibe Auth) on the browser side. The API serves it at
// `<app>/auth/*` (packages/sso) only on an Appliance where Vibe Auth is set
// up; everywhere else those paths fall through to the SPA's index.html, so
// a reply that is not JSON means "no single sign-on" and the login page is
// exactly as before. MyBooks's own sign-in always stays (owner 2026-12-05).

import { APP_BASE, getAccessToken, rememberSignInPage, setTokens } from '../../api/client';

export interface SsoStatus {
  mode: 'local' | 'both' | 'oidc_only';
  idpName: string;
  startPath: string;
  /** Is the firm's identity provider answering right now? (The API asks it.) */
  reachable: boolean;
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
  const b = body as { mode?: unknown; oidc?: { enabled?: unknown; idpName?: unknown; startPath?: unknown; reachable?: unknown } };
  if (b.mode !== 'both' && b.mode !== 'oidc_only') return null;
  if (!b.oidc || b.oidc.enabled !== true || typeof b.oidc.startPath !== 'string') return null;
  // Only a path on this site: never send the browser somewhere a reply names.
  if (!b.oidc.startPath.startsWith('/') || b.oidc.startPath.startsWith('//')) return null;
  return {
    mode: b.mode,
    idpName: typeof b.oidc.idpName === 'string' && b.oidc.idpName.trim() ? b.oidc.idpName.trim() : 'your firm',
    startPath: b.oidc.startPath,
    // Only an explicit "no" turns the button off: an older API omits it.
    reachable: b.oidc.reachable !== false,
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
  // Off the address bar first, so a bad fragment can't stick on reload.
  window.history.replaceState(null, '', window.location.pathname + window.location.search);
  let token: string;
  try {
    token = decodeURIComponent(hash.slice('#sso_token='.length));
  } catch {
    return false;
  }
  if (!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) return false;
  setTokens({ accessToken: token });
  localStorage.setItem(SSO_SESSION_KEY, '1');
  rememberSignInPage('firm');
  return true;
}

/**
 * Sign-out of a single sign-on session, as Trial Balance does it: tell the
 * single sign-on layer (it ends this MyBooks session chain and audits it).
 * `local=1` keeps the firm sign-in itself, which the firm's other apps
 * share. Best effort: the normal MyBooks sign-out runs after it either way.
 */
export async function ssoSignOut(): Promise<void> {
  if (localStorage.getItem(SSO_SESSION_KEY) !== '1') return;
  localStorage.removeItem(SSO_SESSION_KEY);
  const token = getAccessToken();
  if (!token) return;
  try {
    await fetch(`${APP_BASE}/auth/oidc/logout?local=1`, {
      method: 'POST',
      credentials: 'include',
      redirect: 'manual',
      headers: { Authorization: `Bearer ${token}`, 'X-App-Base': APP_BASE },
    });
  } catch {
    // The MyBooks sign-out below still ends the session.
  }
}
