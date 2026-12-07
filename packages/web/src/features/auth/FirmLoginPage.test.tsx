// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// The firm sign-in has a page of its own (owner 2026-12-06): the button is
// on /login/firm, never on /login, which client and tenant users use.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { renderRoute } from '../../test-utils';
import { FirmLoginPage } from './FirmLoginPage';
import { LoginPage } from './LoginPage';

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
const ssoOn = { mode: 'both', oidc: { enabled: true, idpName: 'Acme CPAs', startPath: '/mybooks/auth/oidc/start' } };
const methods = { loginMethods: { password: true, magicLink: false, passkey: false } };

/** Answers like an install with single sign-on set up (or not), its identity provider up (or down). */
function server(sso: boolean, reachable?: boolean) {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = String(input);
    if (url.endsWith('/auth/status')) {
      const body = reachable === undefined ? ssoOn : { ...ssoOn, oidc: { ...ssoOn.oidc, reachable } };
      return sso ? json(body) : new Response('<!doctype html>', { status: 200, headers: { 'content-type': 'text/html' } });
    }
    if (url.includes('/auth/methods')) return json(methods);
    return json({ setupComplete: true, hasAdminUser: true });
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('firm sign-in page', () => {
  it('offers "Sign in with <firm>" and a way back to the MyBooks password sign-in', async () => {
    server(true);
    renderRoute(<FirmLoginPage />);
    const button = await screen.findByRole('link', { name: /sign in with acme cpas/i });
    expect(button).toHaveAttribute('href', '/mybooks/auth/oidc/start');
    expect(screen.getByRole('link', { name: /mybooks email and password/i })).toHaveAttribute('href', '/login');
  });

  it('says so when single sign-on is not set up, and keeps the password sign-in', async () => {
    server(false);
    renderRoute(<FirmLoginPage />);
    expect(await screen.findByText(/firm sign-in isn't set up/i)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /sign in with acme/i })).toBeNull();
    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(screen.getByRole('link', { name: /mybooks email and password/i })).toBeInTheDocument();
  });

  it('the MyBooks login page never shows the firm button, even with single sign-on on', async () => {
    server(true);
    renderRoute(<LoginPage />);
    expect(await screen.findByLabelText(/email/i)).toBeInTheDocument();
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalled());
    expect(screen.queryByText(/sign in with acme cpas/i)).toBeNull();
    expect(vi.mocked(globalThis.fetch).mock.calls.some(([u]) => String(u).endsWith('/auth/status'))).toBe(false);
  });

  it('turns the firm button off and points to the password sign-in when the identity provider is down', async () => {
    server(true, false);
    renderRoute(<FirmLoginPage />);
    expect(await screen.findByText(/firm sign-in is unavailable right now\. sign in with your mybooks password instead\./i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /sign in with acme cpas/i })).toBeDisabled();
    expect(screen.queryByRole('link', { name: /sign in with acme cpas/i })).toBeNull();
    expect(screen.getByRole('link', { name: /mybooks email and password/i })).toHaveAttribute('href', '/login');
  });

  it('keeps the firm button live when the identity provider is up', async () => {
    server(true, true);
    renderRoute(<FirmLoginPage />);
    expect(await screen.findByRole('link', { name: /sign in with acme cpas/i })).toHaveAttribute('href', '/mybooks/auth/oidc/start');
    expect(screen.queryByText(/firm sign-in is unavailable/i)).toBeNull();
  });

  it('says so when a sign-in start came back (?sso=unavailable), and takes the flag off the address bar', async () => {
    server(true, true);
    window.history.replaceState(null, '', '/login/firm?sso=unavailable&reason=admin_session_expired');
    try {
      renderRoute(<FirmLoginPage />);
      expect(await screen.findByText(/firm sign-in is unavailable right now/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /sign in with acme cpas/i })).toBeDisabled();
      await waitFor(() => expect(window.location.search).toBe('?reason=admin_session_expired'));
    } finally {
      window.history.replaceState(null, '', '/');
    }
  });

  it("also reads the package's own flag (?vibe_auth_error=idp_unreachable) and never starts a sign-in", async () => {
    server(true, true);
    window.history.replaceState(null, '', '/login/firm?vibe_auth_error=idp_unreachable');
    try {
      renderRoute(<FirmLoginPage />);
      expect(await screen.findByText(/firm sign-in is unavailable right now/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /sign in with acme cpas/i })).toBeDisabled();
      expect(document.querySelector('a[href*="/auth/oidc/start"]')).toBeNull();
      await waitFor(() => expect(window.location.search).toBe(''));
      expect(window.location.pathname).toBe('/login/firm');
    } finally {
      window.history.replaceState(null, '', '/');
    }
  });

  it('says why when an administrator session ran out', async () => {
    server(true);
    window.history.replaceState(null, '', '/login/firm?reason=admin_session_expired');
    try {
      renderRoute(<FirmLoginPage />);
      expect(await screen.findByRole('alert')).toHaveTextContent(/administrator sessions must be renewed/i);
      expect(await screen.findByRole('link', { name: /sign in with acme cpas/i })).toBeInTheDocument();
    } finally {
      window.history.replaceState(null, '', '/');
    }
  });
});
