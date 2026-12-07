// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { consumeSsoTokenFromHash, fetchSsoStatus, parseSsoStatus, ssoSignOut } from './sso';
import { getAccessToken, clearTokens, rememberSignInPage, signInRoute } from '../../api/client';

const status = { mode: 'both', oidc: { enabled: true, idpName: 'Acme CPAs', startPath: '/mybooks/auth/oidc/start' }, localLoginVisible: true };

afterEach(() => {
  vi.restoreAllMocks();
  clearTokens();
  window.history.replaceState(null, '', '/login');
});

describe('firm single sign-on (web)', () => {
  it('offers single sign-on only for an enabled, on-site start path', () => {
    expect(parseSsoStatus(status)).toEqual({ mode: 'both', idpName: 'Acme CPAs', startPath: '/mybooks/auth/oidc/start', reachable: true });
    expect(parseSsoStatus({ ...status, mode: 'local' })).toBeNull();
    expect(parseSsoStatus({ ...status, oidc: { ...status.oidc, enabled: false } })).toBeNull();
    expect(parseSsoStatus({ ...status, oidc: { ...status.oidc, startPath: 'https://evil.example/' } })).toBeNull();
    expect(parseSsoStatus({ ...status, oidc: { ...status.oidc, startPath: '//evil.example/' } })).toBeNull();
    expect(parseSsoStatus({ ...status, oidc: { ...status.oidc, idpName: '' } })?.idpName).toBe('your firm');
    expect(parseSsoStatus('<!doctype html>')).toBeNull();
  });

  it('reads whether the identity provider is answering (only an explicit false means no)', () => {
    expect(parseSsoStatus({ ...status, oidc: { ...status.oidc, reachable: false } })?.reachable).toBe(false);
    expect(parseSsoStatus({ ...status, oidc: { ...status.oidc, reachable: true } })?.reachable).toBe(true);
    expect(parseSsoStatus(status)?.reachable).toBe(true);
  });

  it('reads the SPA fallback page (no single sign-on here) as none', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('<!doctype html><html></html>', { status: 200, headers: { 'content-type': 'text/html' } }));
    expect(await fetchSsoStatus()).toBeNull();
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('offline'));
    expect(await fetchSsoStatus()).toBeNull();
  });

  it('takes the token off the fragment and the address bar', () => {
    window.history.replaceState(null, '', '/login?x=1#sso_token=aaa.bbb.ccc');
    expect(consumeSsoTokenFromHash()).toBe(true);
    expect(getAccessToken()).toBe('aaa.bbb.ccc');
    expect(window.location.hash).toBe('');
    expect(window.location.search).toBe('?x=1');
    expect(localStorage.getItem('ssoSession')).toBe('1');

    window.history.replaceState(null, '', '/login#sso_token=not-a-jwt');
    clearTokens();
    expect(consumeSsoTokenFromHash()).toBe(false);
    expect(getAccessToken()).toBeNull();
    expect(consumeSsoTokenFromHash()).toBe(false);

    // A malformed escape neither throws nor stays on the address bar.
    window.history.replaceState(null, '', '/login#sso_token=%E0%A4%A');
    expect(consumeSsoTokenFromHash()).toBe(false);
    expect(window.location.hash).toBe('');
  });

  it('signs out at the firm only for a single sign-on session', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    await ssoSignOut();
    expect(fetchSpy).not.toHaveBeenCalled();

    window.history.replaceState(null, '', '/login#sso_token=aaa.bbb.ccc');
    consumeSsoTokenFromHash();
    fetchSpy.mockResolvedValue(new Response(null, { status: 302 }));
    await ssoSignOut();
    const [url, init] = fetchSpy.mock.calls[0]! as [string, RequestInit];
    expect(url).toMatch(/\/auth\/oidc\/logout\?local=1$/);
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>)['Authorization']).toBe('Bearer aaa.bbb.ccc');
    // A failure is swallowed: the MyBooks sign-out still runs.
    window.history.replaceState(null, '', '/login#sso_token=aaa.bbb.ccc');
    consumeSsoTokenFromHash();
    fetchSpy.mockRejectedValue(new TypeError('offline'));
    await expect(ssoSignOut()).resolves.toBeUndefined();
    expect(localStorage.getItem('ssoSession')).toBeNull();
  });

  it('after a firm sign-in, an ended session goes back to the firm sign-in page', () => {
    localStorage.removeItem('signInPage');
    expect(signInRoute()).toBe('/login');
    window.history.replaceState(null, '', '/login#sso_token=aaa.bbb.ccc');
    consumeSsoTokenFromHash();
    expect(signInRoute()).toBe('/login/firm');
    // Sign-out or expiry clears the session, not where to sign in again.
    clearTokens();
    expect(signInRoute()).toBe('/login/firm');
    // A MyBooks sign-in (password, passkey, magic link) goes back to /login.
    rememberSignInPage('mybooks');
    expect(signInRoute()).toBe('/login');
  });
});
