// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

/**
 * The Vibe Auth session adapter for MyBooks's stateless sessions. A single
 * sign-on mints exactly what a password sign-in mints (issueSession: a
 * 15-minute access token with a `sid` and a rotating refresh cookie), so
 * the rest of MyBooks can't tell them apart. The access token reaches the
 * SPA on the post-login redirect's fragment (`/login#sso_token=…`).
 *
 * auth_sessions_oidc (engine migration 0300) records which identity
 * provider sign-in each session chain came from, so sign-out and the
 * provider's back-channel logout can end it: they delete the chain's
 * refresh row (no more refreshes) and the package's revocation list
 * refuses the access token (authenticate() asks it on every request).
 */

import jwt from 'jsonwebtoken';
import type { Request, Response } from 'express';
import type { SessionAdapter, SessionIdentity, VibeUser } from '@kisaesdevlab/vibe-auth';
import type { Query } from './users.js';

export interface SessionDeps {
  query: Query;
  jwtSecret: string;
  /** The browser-facing app prefix ('' or '/mybooks'): the refresh cookie's path needs it. */
  spaPrefix: string;
  issueSession(payload: { userId: string; tenantId: string; role: string; isSuperAdmin?: boolean }): Promise<{ accessToken: string; refreshToken: string }>;
  setRefreshCookie(res: Response, refreshToken: string): void;
  clearRefreshCookie(res: Response): void;
  /** Refuse every access token of a session chain from now on (back-channel logout). */
  revokeChain(sid: string): Promise<void>;
}

interface SessionClaims {
  userId: string;
  tenantId: string;
  role: string;
  sid?: string;
}

function bearer(req: Request): string | null {
  const h = req.headers.authorization;
  return h?.startsWith('Bearer ') ? h.slice(7) : null;
}

/** A MyBooks session access token, by the same shape rules authenticate() uses. */
export function verifySessionToken(token: string, secret: string): SessionClaims | null {
  try {
    const p = jwt.verify(token, secret, { algorithms: ['HS256'] }) as Record<string, unknown>;
    if (typeof p['userId'] !== 'string' || typeof p['tenantId'] !== 'string' || typeof p['role'] !== 'string') return null;
    if (p['typ'] !== undefined || p['tfa_pending'] !== undefined || p['checks_stepup'] !== undefined) return null;
    return {
      userId: p['userId'],
      tenantId: p['tenantId'],
      role: p['role'],
      sid: typeof p['sid'] === 'string' ? p['sid'] : undefined,
    };
  } catch {
    return null;
  }
}

/**
 * The refresh cookie's Path is derived from the X-App-Base header the SPA
 * sends on its API calls. The sign-in callback is a browser navigation with
 * no such header, so give it the prefix from the app's public URL.
 */
function withAppBase(res: Response, prefix: string): void {
  const req = res.req as Request | undefined;
  if (req && req.headers['x-app-base'] === undefined) req.headers['x-app-base'] = prefix || '/';
}

export function createSessionAdapter(deps: SessionDeps): SessionAdapter<Request, Response> {
  const { query } = deps;
  const claimsOf = (req: Request) => {
    const t = bearer(req);
    return t ? verifySessionToken(t, deps.jwtSecret) : null;
  };

  return {
    async create(_req, res, user: VibeUser, identity: SessionIdentity) {
      const r = await query('SELECT id, tenant_id, role, is_super_admin FROM users WHERE id = $1', [user.id]);
      const row = r.rows[0];
      if (!row) throw new Error('The MyBooks user no longer exists');
      const { accessToken, refreshToken } = await deps.issueSession({
        userId: String(row['id']),
        tenantId: String(row['tenant_id']),
        role: String(row['role']),
        isSuperAdmin: row['is_super_admin'] === true,
      });
      const sid = (jwt.decode(accessToken) as { sid?: string } | null)?.sid;
      if (sid) {
        await query(
          `INSERT INTO auth_sessions_oidc (sid, user_id, issuer, subject, oidc_sid, id_token)
           VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (sid) DO NOTHING`,
          [sid, String(row['id']), identity.issuer, identity.subject, identity.sid ?? null, identity.idToken ?? null],
        );
      }
      await query('UPDATE users SET last_login_at = now() WHERE id = $1', [String(row['id'])]);
      // Rows of sessions that ended without a sign-out (the refresh row
      // expired or was rotated away) are swept on each sign-in.
      await query(
        `DELETE FROM auth_sessions_oidc o WHERE o.created_at < now() - interval '8 days'
           AND NOT EXISTS (SELECT 1 FROM sessions s WHERE s.chain_id::text = o.sid)`,
      );
      withAppBase(res, deps.spaPrefix);
      deps.setRefreshCookie(res, refreshToken);
      res.locals['ssoAccessToken'] = accessToken;
    },

    /**
     * Sign-out from MyBooks (`POST /auth/oidc/logout?local=1` with the
     * session's bearer token): end this session chain. Without a valid
     * token nothing changes.
     */
    async destroy(req, res) {
      const c = claimsOf(req);
      if (!c?.sid) return;
      await query('DELETE FROM sessions WHERE chain_id::text = $1 AND user_id::text = $2', [c.sid, c.userId]);
      await query('DELETE FROM auth_sessions_oidc WHERE sid = $1', [c.sid]);
      withAppBase(res, deps.spaPrefix);
      deps.clearRefreshCookie(res);
    },

    async currentUserId(req) {
      return claimsOf(req)?.userId ?? null;
    },

    async currentIdentity(req) {
      const sid = claimsOf(req)?.sid;
      if (!sid) return null;
      const row = (await query('SELECT issuer, subject, oidc_sid, id_token FROM auth_sessions_oidc WHERE sid = $1', [sid])).rows[0];
      if (!row) return null;
      return {
        issuer: String(row['issuer']),
        subject: String(row['subject']),
        sid: (row['oidc_sid'] as string | null) ?? undefined,
        idToken: (row['id_token'] as string | null) ?? undefined,
      };
    },

    /**
     * The identity provider's back-channel logout: end every MyBooks session
     * chain that came from that provider session (or subject, or user).
     */
    async destroyByIdentity(i) {
      const conds: string[] = [];
      const params: unknown[] = [];
      if (i.sid) { params.push(i.sid); conds.push(`oidc_sid = $${params.length}`); }
      if (i.subject) { params.push(i.issuer, i.subject); conds.push(`(issuer = $${params.length - 1} AND subject = $${params.length})`); }
      if (i.userId) { params.push(String(i.userId)); conds.push(`user_id = $${params.length}`); }
      if (conds.length === 0) return 0;
      const gone = await query(`DELETE FROM auth_sessions_oidc WHERE ${conds.join(' OR ')} RETURNING sid, user_id`, params);
      for (const row of gone.rows) {
        await query('DELETE FROM sessions WHERE chain_id::text = $1 AND user_id::text = $2', [String(row['sid']), String(row['user_id'])]);
        await deps.revokeChain(String(row['sid']));
      }
      return gone.rows.length;
    },
  };
}
