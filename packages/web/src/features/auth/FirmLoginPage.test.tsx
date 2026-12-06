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

/** Answers like an install with single sign-on set up (or not). */
function server(sso: boolean) {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = String(input);
    if (url.endsWith('/auth/status')) {
      return sso ? json(ssoOn) : new Response('<!doctype html>', { status: 200, headers: { 'content-type': 'text/html' } });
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
