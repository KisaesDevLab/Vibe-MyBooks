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
 *   GET  /auth/oidc/start          to the firm sign-in page
 *   GET  /auth/oidc/callback       back from it: a MyBooks session
 *   POST /auth/oidc/logout         sign-out (also at the identity provider)
 *   POST /auth/oidc/backchannel    the identity provider's sign-out of a session
 * /auth/settings* is not served: settings come from the Appliance only.
 */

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

function isHtml(r: HttpResult): boolean {
  return (r.headers['content-type'] ?? '').startsWith('text/html');
}

function isJsonObject(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Buffer.isBuffer(v) && !Array.isArray(v);
}

export function createSsoExtension(env: NodeJS.ProcessEnv = process.env): AuthExtension {
  let auth: VibeAuthInstance | null = null;
  let spaPrefix = '';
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

  async function handle(req: Request, res: Response): Promise<void> {
    if (!auth || !sendHttpResponse || !toHttpRequest) {
      res.status(503).json({ error: { message: 'Single sign-on is not available right now. Sign in with your MyBooks password.', code: 'SSO_UNAVAILABLE' } });
      return;
    }
    if (isSettingsPath(req.path)) {
      res.status(404).json({ error: { message: 'Single sign-on settings are managed by the Vibe Appliance.' } });
      return;
    }
    let r: HttpResult | null;
    try {
      r = await auth.handle(toHttpRequest(req, res));
    } catch (err) {
      // A user adapter refusal (e.g. a first sign-in MyBooks can't place in a
      // company) escapes the package; on the callback it gets the page.
      if (req.path !== '/oidc/callback') throw err;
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
    if (req.path === '/oidc/callback' && r.status >= 500 && !isHtml(r)) {
      res.status(r.status).set('content-security-policy', PAGE_CSP).type('html').send(failurePage(`${spaPrefix}/login`));
      return;
    }

    // After sign-in: the MyBooks access token rides the redirect's fragment.
    const token = res.locals['ssoAccessToken'] as string | undefined;
    if (token && r.status >= 300 && r.status < 400 && r.headers['location']) {
      r.headers['location'] = withSsoToken(r.headers['location'], token);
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
    // MyBooks always shows its own sign-in.
    if (isJsonObject(r.body) && 'localLoginVisible' in r.body) r.body['localLoginVisible'] = true;

    // The package's own pages (signed out, sign-in error) carry inline style.
    if (isHtml(r)) r.headers['content-security-policy'] = PAGE_CSP;
    sendHttpResponse(res, r);
  }

  const handler: RequestHandler = function mybooksSsoRoutes(req, res, next) {
    // Only the single sign-on paths: everything else under /auth (the SPA's
    // /auth/magic magic-link page) goes on as before.
    if (!isSsoPath(req.path)) {
      next();
      return;
    }
    // Sign-out only by POST with the session's bearer token, so a link on
    // another site can't sign anyone out.
    if (req.path === '/oidc/logout' && req.method !== 'POST') {
      res.status(405).set('allow', 'POST').json({ error: { message: 'Use POST.' } });
      return;
    }
    const run = () => handle(req, res).catch(next);
    if (RATE_LIMITED_PATHS.has(req.path.replace(/\/+$/, ''))) {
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
      if (!auth) return false;
      return auth.isRevoked({ userId: session.userId, sid: session.sid }, issuedAtMs);
    },

    async start() {
      const pkg = await import('@kisaesdevlab/vibe-auth');
      const { pool } = await import('../../../engine/packages/api/src/db/index.js');
      const { env: engineEnv } = await import('../../../engine/packages/api/src/config/env.js');
      const { auditLog } = await import('../../../engine/packages/api/src/middleware/audit.js');
      const { encrypt, decrypt } = await import('../../../engine/packages/api/src/utils/encryption.js');
      const authService = await import('../../../engine/packages/api/src/services/auth.service.js');
      const cookies = await import('../../../engine/packages/api/src/utils/refresh-cookie.js');
      const { createUserAdapter, createAuditSink } = await import('./users.js');
      const { createSessionAdapter } = await import('./sessions.js');

      const query: Query = async (sql, params = []) => {
        const r = await pool.query(sql, params);
        return { rows: r.rows as Array<Record<string, unknown>> };
      };

      const publicUrl = env['VIBE_OIDC_PUBLIC_URL']?.trim().replace(/\/+$/, '') || engineEnv.PUBLIC_URL;
      spaPrefix = spaPrefixFrom(publicUrl);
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
          revokeChain: async (sid) => {
            const now = new Date();
            await stores.revocations.revoke({ sid }, now, new Date(now.getTime() + 24 * 60 * 60_000));
          },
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
      console.log(`[sso] mode=${s.mode} issuer=${s.oidc.enabled ? s.oidc.issuer : 'off'} prefix=${spaPrefix || '/'}`);
    },
  };
}
