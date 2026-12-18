// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

/**
 * Is the firm's identity provider (Vibe Auth / authentik) answering right
 * now? The package's own status says "reachable" whenever it discovered the
 * provider once (it rediscovers every 6 hours), so with the provider down
 * the firm button stayed live and led to a blank 502 page. This probe asks
 * the discovery document itself, the way the package fetches it (internal
 * base, forwarded host), with a short timeout and a short cache, so
 * /auth/status tells the truth and /auth/oidc/start can send the person
 * back to the firm login page instead of to a dead provider.
 *
 * No I/O beyond the injected fetch, so it is unit-tested on its own
 * (idp-probe.test.ts). Kept self-contained: a later package version that
 * reports reachability itself only makes this redundant, never wrong.
 */

type FetchFn = typeof fetch;

/**
 * The discovery URL the package fetches for an issuer: the issuer's path,
 * on the internal base's protocol and host (and path prefix) when one is set.
 * Mirrors the package's discover(), so the probe and the package agree.
 */
export function discoveryRequest(issuer: string, internalBase?: string): { url: string; headers: Record<string, string> } {
  const wellKnown = issuer.replace(/\/+$/, '') + '/.well-known/openid-configuration';
  if (!internalBase) return { url: wellKnown, headers: {} };
  const u = new URL(wellKnown);
  const base = new URL(internalBase);
  const iss = new URL(issuer);
  u.protocol = base.protocol;
  u.host = base.host;
  const basePath = base.pathname.replace(/\/+$/, '');
  if (basePath) u.pathname = basePath + u.pathname;
  return {
    url: u.toString(),
    headers: { 'x-forwarded-host': iss.host, 'x-forwarded-proto': iss.protocol.replace(':', '') },
  };
}

export interface IdpProbeOptions {
  /** The raw fetch (never a wrapper that changes timeouts). */
  fetch?: FetchFn;
  /** How long an answer is reused (default 30 s). */
  ttlMs?: number;
  /** How long the provider gets to answer, body included (default 2 s). */
  timeoutMs?: number;
  now?: () => number;
}

export interface IdpProbe {
  /**
   * Whether the provider answered its discovery document. Never rejects.
   * `maxAgeMs` asks for an answer at most that old (a sign-in start wants a
   * fresher one than the status). Concurrent callers share one request.
   */
  reachable(issuer: string, internalBase?: string, maxAgeMs?: number): Promise<boolean>;
}

export function createIdpProbe(opts: IdpProbeOptions = {}): IdpProbe {
  const doFetch: FetchFn = opts.fetch ?? ((input, init) => fetch(input, init));
  const ttlMs = opts.ttlMs ?? 30_000;
  const timeoutMs = opts.timeoutMs ?? 2_000;
  const now = opts.now ?? Date.now;
  let cached: { key: string; at: number; ok: boolean } | null = null;
  let inflight: { key: string; promise: Promise<boolean> } | null = null;

  async function ask(url: string, headers: Record<string, string>): Promise<boolean> {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await doFetch(url, { signal: ctrl.signal, headers: { accept: 'application/json', ...headers } });
      if (!res.ok) return false;
      // The body too: a proxy that answers 200 and then hangs is not up.
      await res.text();
      return true;
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    reachable(issuer, internalBase, maxAgeMs = ttlMs) {
      let req: { url: string; headers: Record<string, string> };
      try {
        req = discoveryRequest(issuer, internalBase);
      } catch {
        return Promise.resolve(false);
      }
      const key = req.url;
      if (cached && cached.key === key && now() - cached.at < Math.min(maxAgeMs, ttlMs)) {
        return Promise.resolve(cached.ok);
      }
      if (inflight && inflight.key === key) return inflight.promise;
      const promise = ask(req.url, req.headers).then((ok) => {
        cached = { key, at: now(), ok };
        if (inflight?.promise === promise) inflight = null;
        return ok;
      });
      inflight = { key, promise };
      return promise;
    },
  };
}

/**
 * A fetch for the package (its `fetch` option) that gives the sign-in's
 * token exchange more time: the package aborts it after 10 seconds, and a
 * slow identity provider turned a sign-in into a failure. Only the
 * authorization-code POST is changed (its own timer replaces the package's);
 * every other request goes through untouched.
 */
export function withTokenExchangeTimeout(base: FetchFn, timeoutMs: number): FetchFn {
  return async (input, init) => {
    const body = init?.body;
    const isCodeExchange = (init?.method ?? 'GET').toUpperCase() === 'POST'
      && body instanceof URLSearchParams
      && body.get('grant_type') === 'authorization_code';
    if (!isCodeExchange) return base(input, init);
    return base(input, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  };
}

/** The token exchange's time limit (the package's own is 10 s). */
export const TOKEN_EXCHANGE_TIMEOUT_MS = 15_000;

/** A sign-in start re-asks the provider when the last answer is older than this. */
export const START_PROBE_MAX_AGE_MS = 5_000;
