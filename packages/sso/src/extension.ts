// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

/**
 * MyBooks single sign-on (Vibe Auth) as an engine sign-in extension
 * (engine services/auth-extension.ts), registered in server mode (server.ts).
 * Without VIBE_OIDC_ISSUER the package runs in mode "local": /auth/status
 * answers (the Appliance's registration probe needs that) and nothing else
 * changes. The engine modules and the package
 * are loaded in start(), after the engine has validated its environment and
 * run its migrations; until then (and if start fails) the routes answer
 * 503 and MyBooks's own sign-in works as always.
 *
 * Routes (the Appliance strips the app prefix, so the API sees /auth/*):
 *   GET  /auth/status              is single sign-on on, and its start path
 *                                  (`oidc.reachable` from a live probe, idp-probe.ts)
 *   GET  /auth/oidc/start          to the firm sign-in page (back to /login/firm
 *                                  when the identity provider is not answering)
 *   GET  /auth/oidc/callback       back from it: a MyBooks session
 *   POST /auth/oidc/logout         sign-out (also at the identity provider)
 *   POST /auth/oidc/backchannel    the identity provider's sign-out of a session
 * /auth/settings* is not served: settings come from the Appliance only.
 */

import { createHash, timingSafeEqual } from 'node:crypto';
import express, { type Request, type RequestHandler, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import type { AuthExtension } from '../../../engine/packages/api/src/services/auth-extension.js';
import {
  BACKCHANNEL_PATHS,
  MYBOOKS_ROLES,
  MYBOOKS_ROLE_MAP,
  RATE_LIMITED_PATHS,
  clampModeEnv,
  clampStoredMode,
  isSettingsPath,
  isSsoPath,
  spaPrefixFrom,
  withSsoToken,
} from './config.js';
import {
  START_PROBE_MAX_AGE_MS,
  TOKEN_EXCHANGE_TIMEOUT_MS,
  createIdpProbe,
  withTokenExchangeTimeout,
  type IdpProbe,
} from './idp-probe.js';
import type { Query } from './users.js';

/** The package's instance, narrowed to what this module calls. */
interface VibeAuthInstance {
  start(): Promise<void>;
  handle(req: unknown): Promise<HttpResult | null>;
  isRevoked(key: { userId?: string; sid?: string }, issuedAtMs: number): Promise<boolean>;
  status(): { mode: string; oidc: { enabled: boolean; issuer?: string } };
}
interface HttpResult {
  status: number;
  headers: Record<string, string>;
  body?: unknown;
}

const PAGE_CSP = "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'";

/** Shown when the sign-in callback fails inside MyBooks. No detail from the error reaches the page. */
export function failurePage(loginPath: string): string {
  const href = loginPath.replace(/[^A-Za-z0-9_\-./]/g, '');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Sign-in failed</title>
<style>body{font-family:system-ui,sans-serif;max-width:32rem;margin:4rem auto;padding:0 1rem;color:#1f2937}a{color:#2563eb}</style></head>
<body><h1>Sign-in failed</h1>
<p>You were identified by your firm, but MyBooks could not start your session.</p>
<p>If this is your first time in MyBooks, an owner may need to invite you from the Team page. You can always sign in with your MyBooks email and password (or use Forgot password).</p>
<p><a href="${href}">Back to sign in</a></p></body></html>`;
}

/**
 * Ties a sign-in to the browser that started it (login CSRF): the start
 * response sets a short-lived cookie holding a hash of the OIDC `state`, and
 * the callback is refused unless the browser sends the matching cookie. A
 * colleague's half-finished sign-in link can't plant their session in
 * someone else's browser.
 */
export const STATE_COOKIE = 'kb_sso_state';

export function stateHash(state: string): string {
  return createHash('sha256').update(state).digest('base64url');
}

export function readCookie(header: string | undefined, name: string): string | null {
  for (const part of (header ?? '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}

function stateCookie(value: string, path: string, secure: boolean, maxAge: number): string {
  return `${STATE_COOKIE}=${value}; Path=${path}; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
}

/**
 * The route and query exactly as the package reads them (the original URL,
 * basePath ''), so every check here keys on the same path the package
 * dispatches on. Null when the package would not handle the URL at all.
 */
export function packageRoute(originalUrl: string): { route: string; query: URLSearchParams } | null {
  const u = new URL(originalUrl, 'http://local');
  if (u.pathname !== '/auth' && !u.pathname.startsWith('/auth/')) return null;
  return { route: u.pathname.slice('/auth'.length) || '/', query: u.searchParams };
}

/** The OIDC `state` on the start redirect to the identity provider, if any. */
export function stateOfRedirect(location: string | undefined): string | null {
  if (!location) return null;
  try {
    return new URL(location).searchParams.get('state');
  } catch {
    return null;
  }
}

function isHtml(r: HttpResult): boolean {
  return (r.headers['content-type'] ?? '').startsWith('text/html');
}

function isJsonObject(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Buffer.isBuffer(v) && !Array.isArray(v);
}

/** Where a sign-in start goes when the identity provider is not answering. */
export function unavailableRedirect(spaPrefix: string): string {
  return `${spaPrefix}/login/firm?sso=unavailable`;
}

/**
 * The package's own "identity provider unreachable" redirect (from
 * @kisaesdevlab/vibe-auth 1.0.30: `<loginPath>?vibe_auth_error=idp_unreachable`,
 * its LOGIN_ERROR_PARAM / LOGIN_ERROR_IDP_UNREACHABLE). MyBooks's loginPath
 * is /login, but the firm sign-in lives on /login/firm, so it is sent there.
 */
export function isIdpUnreachableRedirect(location: string | undefined): boolean {
  if (!location) return false;
  try {
    return new URL(location, 'http://local').searchParams.get('vibe_auth_error') === 'idp_unreachable';
  } catch {
    return false;
  }
}

/**
 * The status body with `oidc.reachable` set from the probe. Only when single
 * sign-on is on: in mode "local" the body stays exactly the package's.
 */
export function withReachability(body: unknown, reachable: boolean): void {
  if (!isJsonObject(body)) return;
  const oidc = body['oidc'];
  if (isJsonObject(oidc) && oidc['enabled'] === true) oidc['reachable'] = reachable;
}

/** Is single sign-on on, and against which issuer? Null when not. */
function enabledIssuer(a: VibeAuthInstance): string | null {
  const s = a.status();
  return s.oidc.enabled && s.oidc.issuer ? s.oidc.issuer : null;
}

export function createSsoExtension(env: NodeJS.ProcessEnv = process.env, probe: IdpProbe = createIdpProbe()): AuthExtension {
  const internalBase = env['VIBE_OIDC_INTERNAL_BASE']?.trim() || undefined;
  let auth: VibeAuthInstance | null = null;
  let spaPrefix = '';
  let secureCookies = false;
  // Whether single sign-on was ever configured here. Until then no session
  // can have been revoked, so authenticate() skips the revocation lookup.
  let everConfigured = false;
  // The engine's pool, once start() has loaded it (isExtensionSession).
  let dbQuery: Query | null = null;
  let sendHttpResponse: ((res: Response, r: HttpResult) => void) | null = null;
  let toHttpRequest: ((req: Request, res: Response) => unknown) | null = null;

  const limiter = rateLimit({
    windowMs: 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: { message: 'Too many sign-in attempts. Try again in a minute.' } },
  });
  const urlencoded = express.urlencoded({ extended: false });

  async function handle(req: Request, res: Response, route: string, query: URLSearchParams): Promise<void> {
    if (!auth || !sendHttpResponse || !toHttpRequest) {
      res.status(503).json({ error: { message: 'Single sign-on is not available right now. Sign in with your MyBooks password.', code: 'SSO_UNAVAILABLE' } });
      return;
    }
    if (isSettingsPath(route)) {
      res.status(404).json({ error: { message: 'Single sign-on settings are managed by the Vibe Appliance.' } });
      return;
    }
    const statePath = `${spaPrefix}/auth/oidc`;
    if (route === '/oidc/callback') {
      // Only the browser that started this sign-in may finish it.
      const sent = readCookie(req.headers.cookie, STATE_COOKIE);
      const state = query.get('state') ?? '';
      res.append('set-cookie', stateCookie('', statePath, secureCookies, 0));
      const want = state ? Buffer.from(stateHash(state)) : null;
      const got = sent ? Buffer.from(sent) : null;
      if (!want || !got || want.length !== got.length || !timingSafeEqual(want, got)) {
        console.warn('[sso] sign-in refused: the callback did not come from the browser that started it');
        res.status(400).set('content-security-policy', PAGE_CSP).type('html').send(failurePage(`${spaPrefix}/login`));
        return;
      }
    }
    // Starting a sign-in while the identity provider is down would send the
    // browser to a dead page: back to the firm login page, which says so.
    // (The admin connection test, ?test=1, still gets the package's answer.)
    const startIssuer = route === '/oidc/start' && query.get('test') !== '1' ? enabledIssuer(auth) : null;
    if (startIssuer && !(await probe.reachable(startIssuer, internalBase, START_PROBE_MAX_AGE_MS))) {
      console.warn('[sso] sign-in start: the identity provider is not answering; back to the firm login page');
      res.redirect(302, unavailableRedirect(spaPrefix));
      return;
    }
    let r: HttpResult | null;
    try {
      r = await auth.handle(toHttpRequest(req, res));
    } catch (err) {
      // A user adapter refusal (e.g. a first sign-in MyBooks can't place in a
      // company) escapes the package; on the callback it gets the page.
      if (route !== '/oidc/callback') throw err;
      console.warn('[sso] sign-in failed:', err instanceof Error ? err.message : String(err));
      res.status(500).set('content-security-policy', PAGE_CSP).type('html').send(failurePage(`${spaPrefix}/login`));
      return;
    }
    if (!r) {
      res.status(404).json({ error: { message: 'Not found' } });
      return;
    }

    // The callback is a browser navigation: a failure there (for example a
    // first sign-in single sign-on can't place in a company) gets a page,
    // not the package's bare JSON.
    if (route === '/oidc/callback' && r.status >= 500 && !isHtml(r)) {
      res.status(r.status).set('content-security-policy', PAGE_CSP).type('html').send(failurePage(`${spaPrefix}/login`));
      return;
    }

    // The package's own "unavailable" answer (it could not discover the
    // provider): its 503 page, or from 1.0.30 a redirect to the login page
    // with ?vibe_auth_error=idp_unreachable. The firm login page says the
    // same, with the way back.
    if (startIssuer && (r.status === 503 || (r.status >= 300 && r.status < 400 && isIdpUnreachableRedirect(r.headers['location'])))) {
      res.redirect(302, unavailableRedirect(spaPrefix));
      return;
    }

    // Starting a sign-in: bind its state to this browser (see STATE_COOKIE).
    if (route === '/oidc/start' && r.status >= 300 && r.status < 400) {
      const state = stateOfRedirect(r.headers['location']);
      if (state) res.append('set-cookie', stateCookie(stateHash(state), statePath, secureCookies, 600));
    }

    // After sign-in: the MyBooks access token rides the fragment of the
    // redirect to MyBooks's own login page, and only that page (it stores
    // the token and moves on to where the person was going). Never to the
    // sign-in's return_to: a crafted one could send the token off-site.
    const token = res.locals['ssoAccessToken'] as string | undefined;
    if (token && r.status >= 300 && r.status < 400 && r.headers['location']) {
      r.headers['location'] = withSsoToken(`${spaPrefix}/login`, token);
    }

    // Paths the package hands the browser get the app prefix.
    if (spaPrefix && r.headers['location']?.startsWith('/') && !r.headers['location'].startsWith(spaPrefix + '/')) {
      r.headers['location'] = spaPrefix + r.headers['location'];
    }
    if (spaPrefix && isJsonObject(r.body)) {
      const oidc = r.body['oidc'];
      if (isJsonObject(oidc) && typeof oidc['startPath'] === 'string' && oidc['startPath'].startsWith('/auth')) {
        oidc['startPath'] = spaPrefix + oidc['startPath'];
      }
    }
    // Whether the firm button can work right now: the package says
    // "reachable" for hours after the provider went away, so ask it.
    if (route === '/status' && r.status === 200) {
      const issuer = enabledIssuer(auth);
      if (issuer) withReachability(r.body, await probe.reachable(issuer, internalBase));
    }
    // MyBooks always shows its own sign-in.
    if (isJsonObject(r.body) && 'localLoginVisible' in r.body) r.body['localLoginVisible'] = true;

    // The package's own pages (signed out, sign-in error) carry inline style.
    if (isHtml(r)) r.headers['content-security-policy'] = PAGE_CSP;
    sendHttpResponse(res, r);
  }

  const handler: RequestHandler = function mybooksSsoRoutes(req, res, next) {
    // Only the single sign-on paths: everything else under /auth (the SPA's
    // /auth/magic magic-link page) goes on as before.
    const parsed = packageRoute(req.originalUrl);
    if (!parsed || !isSsoPath(parsed.route)) {
      next();
      return;
    }
    const { route, query } = parsed;
    // Sign-out only by POST with the session's bearer token, so a link on
    // another site can't sign anyone out.
    if (route === '/oidc/logout' && req.method !== 'POST') {
      res.status(405).set('allow', 'POST').json({ error: { message: 'Use POST.' } });
      return;
    }
    const run = () => handle(req, res, route, query).catch(next);
    if (RATE_LIMITED_PATHS.has(route)) {
      limiter(req, res, (err?: unknown) => (err ? next(err) : run()));
      return;
    }
    // The back-channel logout posts a form.
    urlencoded(req, res, (err?: unknown) => (err ? next(err) : run()));
  };

  return {
    name: 'vibe-auth',
    mountPath: '/auth',
    handler,
    allowlistExemptPaths: BACKCHANNEL_PATHS,

    async isSessionRevoked(session, issuedAtMs) {
      if (!auth || !everConfigured) return false;
      // The person's sign-out at the identity provider: tokens issued before it.
      if (await auth.isRevoked({ userId: session.userId }, issuedAtMs)) return true;
      // An ended session chain (back-channel logout): every token of it, even
      // one a refresh minted after the revocation (chain ids are never reused).
      return !!session.sid && auth.isRevoked({ sid: session.sid }, 0);
    },

    // Did this session chain come from single sign-on? From the row the
    // callback wrote (sessions.ts), never from the request. Before start()
    // has run: no.
    async isExtensionSession(session) {
      if (!dbQuery) return false;
      const { isSsoSession } = await import('./sessions.js');
      return isSsoSession(dbQuery, session);
    },

    async start() {
      const pkg = await import('@kisaesdevlab/vibe-auth');
      const { pool } = await import('../../../engine/packages/api/src/db/index.js');
      const { env: engineEnv } = await import('../../../engine/packages/api/src/config/env.js');
      const { auditLog } = await import('../../../engine/packages/api/src/middleware/audit.js');
      const { encrypt, decrypt } = await import('../../../engine/packages/api/src/utils/encryption.js');
      const authService = await import('../../../engine/packages/api/src/services/auth.service.js');
      const cookies = await import('../../../engine/packages/api/src/utils/refresh-cookie.js');
      const maintenance = await import('../../../engine/packages/api/src/desktop/maintenance.js');
      const { createUserAdapter, createAuditSink } = await import('./users.js');
      const { createSessionAdapter } = await import('./sessions.js');

      const query: Query = async (sql, params = []) => {
        const r = await pool.query(sql, params);
        return { rows: r.rows as Array<Record<string, unknown>> };
      };
      dbQuery = query;

      const publicUrl = env['VIBE_OIDC_PUBLIC_URL']?.trim().replace(/\/+$/, '') || engineEnv.PUBLIC_URL;
      spaPrefix = spaPrefixFrom(publicUrl);
      secureCookies = publicUrl.startsWith('https:');
      const { env: packageEnv, clamped } = clampModeEnv(env);
      if (clamped) {
        console.warn('[sso] VIBE_AUTH_MODE=oidc_only is read as "both": MyBooks always keeps its own sign-in as a backup to single sign-on.');
      }

      const stores = pkg.createPgStores({ query: async (sql: string, params: unknown[] = []) => (await query(sql, params)).rows });
      const settings = {
        get: async () => clampStoredMode(await stores.settings.get()),
        set: async (next: Parameters<typeof stores.settings.set>[0]) => stores.settings.set(clampStoredMode(next) ?? next),
      };
      const auditFn = auditLog as unknown as import('./users.js').AuditLogFn;

      const instance = pkg.createVibeAuth({
        product: {
          slug: 'vibe-mybooks',
          name: 'Vibe MyBooks',
          roles: { roles: [...MYBOOKS_ROLES], adminRole: 'owner', defaultRoleMap: MYBOOKS_ROLE_MAP },
        },
        users: createUserAdapter({
          query,
          auditLog: auditFn,
          bcryptRounds: engineEnv.BCRYPT_ROUNDS,
          defaultTenant: env['VIBE_OIDC_DEFAULT_TENANT'],
        }),
        session: createSessionAdapter({
          query,
          jwtSecret: engineEnv.JWT_SECRET,
          spaPrefix,
          // A back-channel logout ends MyBooks session chains: refuse their
          // access tokens too (the provider's logout may name only its own sid).
          // Kept 8 days: longer than any refresh token of the chain lives.
          revokeChain: async (sid) => {
            const now = new Date();
            await stores.revocations.revoke({ sid }, now, new Date(now.getTime() + 8 * 24 * 60 * 60_000));
          },
          // The holds a password sign-in honours (desktop maintenance).
          beforeSession: (userId) => maintenance.assertMaintenanceAllowsUser(userId),
          issueSession: (p) => authService.issueSession(p),
          setRefreshCookie: cookies.setRefreshCookie,
          clearRefreshCookie: cookies.clearRefreshCookie,
        }),
        identities: stores.identities,
        settings,
        revocations: stores.revocations,
        secretWrap: { wrap: async (p: string) => encrypt(p), unwrap: async (w: string) => decrypt(w) },
        audit: createAuditSink(query, auditFn),
        env: packageEnv,
        // The package matches the original URL (/auth/...); the app prefix is
        // already stripped by the Appliance and is added to browser paths here.
        basePath: '',
        loginPath: `${spaPrefix}/login`,
        breakglassLoginPath: `${spaPrefix}/login`,
        defaultReturnTo: `${spaPrefix}/login`,
        publicUrl,
        trustProxy: true,
        // Owner 2026-12-05: an existing user keeps their MyBooks role.
        syncRoles: false,
        // A slow identity provider gets 15 s (not 10) to answer the sign-in's
        // token exchange; everything else the package fetches is unchanged.
        fetch: withTokenExchangeTimeout((input, init) => fetch(input, init), TOKEN_EXCHANGE_TIMEOUT_MS),
        logger: {
          info: (m: string, meta?: unknown) => console.log(`[sso] ${m}`, meta ?? ''),
          warn: (m: string, meta?: unknown) => console.warn(`[sso] ${m}`, meta ?? ''),
          error: (m: string, meta?: unknown) => console.error(`[sso] ${m}`, meta ?? ''),
        },
      });
      await instance.start();
      sendHttpResponse = pkg.sendHttpResponse as unknown as (res: Response, r: HttpResult) => void;
      toHttpRequest = pkg.toHttpRequest as unknown as (req: Request, res: Response) => unknown;
      auth = instance as unknown as VibeAuthInstance;
      const s = auth.status();
      // Configured now, or before (revocations from then may still be live).
      everConfigured = !!s.oidc.issuer
        || (await query('SELECT 1 FROM auth_revocations WHERE revoked_until > now() LIMIT 1')).rows.length > 0;
      console.log(`[sso] mode=${s.mode} issuer=${s.oidc.enabled ? s.oidc.issuer : 'off'} prefix=${spaPrefix || '/'}`);
    },
  };
}
