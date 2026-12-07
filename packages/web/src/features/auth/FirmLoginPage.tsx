// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// The firm staff sign-in page (`/login/firm`): "Sign in with <firm>" through
// Vibe Auth. It is a page of its own so client and tenant users, who sign in
// on `/login`, never see a button that isn't for them (owner 2026-12-06).
// The firm sign-in comes back to `/login#sso_token=…`, which LoginPage takes.
// When the firm's identity provider is not answering (the status says
// `reachable: false`, or a sign-in start came back here with
// `?sso=unavailable` or the package's `?vibe_auth_error=idp_unreachable`),
// the button is off and the page points to the MyBooks password sign-in
// instead of a dead sign-in page. The page never starts a sign-in by
// itself, so a flag can't loop back to the provider.

/** Query flags that mean "a sign-in start found the provider down". */
const UNAVAILABLE_FLAGS: ReadonlyArray<readonly [string, string]> = [
  ['sso', 'unavailable'],
  ['vibe_auth_error', 'idp_unreachable'],
];

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2 } from 'lucide-react';
import { AuthLayout } from '../../components/layout/AuthLayout';
import { fetchSsoStatus, type SsoStatus } from './sso';

export function FirmLoginPage() {
  // undefined: still asking; null: single sign-on is not set up here.
  const [sso, setSso] = useState<SsoStatus | null | undefined>(undefined);
  useEffect(() => {
    const ac = new AbortController();
    fetchSsoStatus(ac.signal).then((s) => {
      if (!ac.signal.aborted) setSso(s);
    });
    return () => ac.abort();
  }, []);
  // Why the app sent the user here (api/client.ts), as on /login.
  const [adminExpired] = useState(
    () => new URLSearchParams(window.location.search).get('reason') === 'admin_session_expired',
  );
  // A sign-in start the API sent back. Read once and taken off the address
  // bar, so a reload after the provider is back offers the button again.
  const [startRefused] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return UNAVAILABLE_FLAGS.some(([k, v]) => params.get(k) === v);
  });
  useEffect(() => {
    if (!startRefused) return;
    const params = new URLSearchParams(window.location.search);
    for (const [k] of UNAVAILABLE_FLAGS) params.delete(k);
    const qs = params.toString();
    window.history.replaceState(window.history.state, '', window.location.pathname + (qs ? `?${qs}` : '') + window.location.hash);
  }, [startRefused]);
  const unavailable = !!sso && (!sso.reachable || startRefused);

  return (
    <AuthLayout title="Firm sign-in" subtitle="For firm staff who sign in with the firm's account">
      <div className="space-y-4">
        {adminExpired && (
          <p role="alert" className="rounded-md bg-amber-50 p-3 text-sm text-amber-800">
            For security, administrator sessions must be renewed periodically. Please sign in again.
          </p>
        )}
        {sso === undefined && (
          <div className="h-10 w-full animate-pulse rounded-md bg-gray-100" aria-label="Loading" />
        )}
        {unavailable && (
          <p role="status" className="rounded-md bg-amber-50 p-3 text-sm text-amber-800">
            Firm sign-in is unavailable right now. Sign in with your MyBooks password instead.
          </p>
        )}
        {sso && unavailable && (
          <button type="button" disabled
            className="flex w-full cursor-not-allowed items-center justify-center rounded-md bg-gray-300 px-4 py-2 text-sm font-medium text-gray-600">
            <Building2 className="h-5 w-5 mr-2" />
            Sign in with {sso.idpName}
          </button>
        )}
        {sso && !unavailable && (
          <a href={sso.startPath}
            className="flex w-full items-center justify-center rounded-md bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2">
            <Building2 className="h-5 w-5 mr-2" />
            Sign in with {sso.idpName}
          </a>
        )}
        {sso === null && (
          <p className="text-sm text-gray-600 text-center">
            Firm sign-in isn't set up on this server. Sign in with your MyBooks email and password instead.
          </p>
        )}
        <p className="text-center text-sm">
          <Link to="/login" className="text-primary-600 hover:text-primary-500">
            Sign in with a MyBooks email and password
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
}
