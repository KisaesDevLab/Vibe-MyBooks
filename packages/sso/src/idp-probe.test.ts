// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Firm sign-in when Vibe Auth is down or slow: the reachability probe behind
// /auth/status and /auth/oidc/start, and the longer token-exchange time limit.

import { describe, expect, it, vi } from 'vitest';
import { createIdpProbe, discoveryRequest, withTokenExchangeTimeout } from './idp-probe.js';
import { isIdpUnreachableRedirect, unavailableRedirect, withReachability } from './extension.js';

const ISSUER = 'https://firm.example/auth/application/o/vibe-mybooks/';
const INTERNAL = 'http://vibe-auth-authentik-server:9000';

const ok = () => new Response('{"issuer":"x"}', { status: 200, headers: { 'content-type': 'application/json' } });

describe('discovery request', () => {
  it('asks the issuer itself when there is no internal base', () => {
    expect(discoveryRequest(ISSUER)).toEqual({
      url: 'https://firm.example/auth/application/o/vibe-mybooks/.well-known/openid-configuration',
      headers: {},
    });
  });

  it('asks the internal base with the public host forwarded, as the package does', () => {
    expect(discoveryRequest(ISSUER, INTERNAL)).toEqual({
      url: 'http://vibe-auth-authentik-server:9000/auth/application/o/vibe-mybooks/.well-known/openid-configuration',
      headers: { 'x-forwarded-host': 'firm.example', 'x-forwarded-proto': 'https' },
    });
    expect(discoveryRequest(ISSUER, 'http://idp:9000/prefix/').url)
      .toBe('http://idp:9000/prefix/auth/application/o/vibe-mybooks/.well-known/openid-configuration');
  });
});

describe('identity provider probe', () => {
  it('is reachable when the discovery document answers, and reuses the answer for 30 s', async () => {
    let t = 0;
    const f = vi.fn<typeof fetch>(async () => ok());
    const probe = createIdpProbe({ fetch: f, now: () => t });
    expect(await probe.reachable(ISSUER, INTERNAL)).toBe(true);
    expect(f).toHaveBeenCalledTimes(1);
    expect(String(f.mock.calls[0]?.[0])).toContain('vibe-auth-authentik-server:9000');
    t = 29_000;
    expect(await probe.reachable(ISSUER, INTERNAL)).toBe(true);
    expect(f).toHaveBeenCalledTimes(1);
    t = 31_000;
    await probe.reachable(ISSUER, INTERNAL);
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('a sign-in start asks again when the answer is more than a few seconds old', async () => {
    let t = 0;
    const f = vi.fn<typeof fetch>(async () => ok());
    const probe = createIdpProbe({ fetch: f, now: () => t });
    await probe.reachable(ISSUER);
    t = 6_000;
    await probe.reachable(ISSUER, undefined, 5_000);
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('is unreachable on a refused connection, a proxy error page, or no answer in time', async () => {
    expect(await createIdpProbe({ fetch: async () => { throw new TypeError('fetch failed'); } }).reachable(ISSUER)).toBe(false);
    expect(await createIdpProbe({ fetch: async () => new Response('Bad Gateway', { status: 502 }) }).reachable(ISSUER)).toBe(false);
    const hang = (_u: unknown, init?: RequestInit) => new Promise<Response>((_res, rej) => {
      init?.signal?.addEventListener('abort', () => rej(new Error('aborted')));
    });
    const started = Date.now();
    expect(await createIdpProbe({ fetch: hang as typeof fetch, timeoutMs: 50 }).reachable(ISSUER)).toBe(false);
    expect(Date.now() - started).toBeLessThan(2_000);
  });

  it('shares one request between callers and follows the provider back up', async () => {
    let t = 0;
    let up = false;
    const f = vi.fn<typeof fetch>(async () => (up ? ok() : new Response('', { status: 502 })));
    const probe = createIdpProbe({ fetch: f, now: () => t });
    const [a, b] = await Promise.all([probe.reachable(ISSUER), probe.reachable(ISSUER)]);
    expect([a, b]).toEqual([false, false]);
    expect(f).toHaveBeenCalledTimes(1);
    up = true;
    t = 31_000;
    expect(await probe.reachable(ISSUER)).toBe(true);
  });

  it('never throws, even for an issuer that is not a URL', async () => {
    expect(await createIdpProbe({ fetch: async () => ok() }).reachable('not a url', 'also not')).toBe(false);
  });
});

describe('status and start', () => {
  it('sets oidc.reachable only when single sign-on is on', () => {
    const on = { mode: 'both', oidc: { enabled: true, reachable: true } };
    withReachability(on, false);
    expect(on.oidc.reachable).toBe(false);
    const local = { mode: 'local', oidc: { enabled: false, reachable: false } };
    const before = JSON.stringify(local);
    withReachability(local, true);
    expect(JSON.stringify(local)).toBe(before);
    expect(() => withReachability(null, true)).not.toThrow();
  });

  it('sends a start back to the firm login page, under the app prefix', () => {
    expect(unavailableRedirect('/mybooks')).toBe('/mybooks/login/firm?sso=unavailable');
    expect(unavailableRedirect('')).toBe('/login/firm?sso=unavailable');
  });

  it("recognises the package's own unreachable redirect (vibe-auth 1.0.30)", () => {
    expect(isIdpUnreachableRedirect('/mybooks/login?vibe_auth_error=idp_unreachable')).toBe(true);
    expect(isIdpUnreachableRedirect('/login?x=1&vibe_auth_error=idp_unreachable')).toBe(true);
    expect(isIdpUnreachableRedirect('https://idp/authorize?state=abc')).toBe(false);
    expect(isIdpUnreachableRedirect('/mybooks/login?vibe_auth_error=other')).toBe(false);
    expect(isIdpUnreachableRedirect(undefined)).toBe(false);
  });
});

describe('token exchange time limit', () => {
  it('replaces the package timer on the authorization-code POST only', async () => {
    const base = vi.fn<typeof fetch>(async () => ok());
    const wrapped = withTokenExchangeTimeout(base, 15_000);
    const pkgSignal = new AbortController().signal;
    const body = new URLSearchParams({ grant_type: 'authorization_code', code: 'c' });
    await wrapped('http://idp/token', { method: 'POST', body, signal: pkgSignal });
    const exchange = base.mock.calls[0]?.[1];
    expect(exchange?.body).toBe(body);
    expect(exchange?.signal).not.toBe(pkgSignal);
    expect(exchange?.signal).toBeInstanceOf(AbortSignal);

    const other = { method: 'POST', body: new URLSearchParams({ grant_type: 'refresh_token' }), signal: pkgSignal };
    await wrapped('http://idp/token', other);
    expect(base.mock.calls[1]?.[1]).toBe(other);
    const get = { signal: pkgSignal };
    await wrapped('http://idp/.well-known/openid-configuration', get);
    expect(base.mock.calls[2]?.[1]).toBe(get);
  });
});
