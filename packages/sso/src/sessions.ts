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
  /** The gates a password sign-in passes after the password (maintenance holds). Throws to refuse. */
  beforeSession?(userId: string): Promise<void>;
}

/** A sign-in single sign-on refuses: the callback shows the failure page. */
export class SsoRefused extends Error {}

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

/**
 * Whether a MyBooks session chain was started by single sign-on for this
 * user: the row create() below writes at the identity provider's callback,
 * and nothing else writes. The engine asks (AuthExtension.isExtensionSession)
 * before it lets an owner reset a forgotten closing date password without
 * typing a sign-in password. `sid` is the verified access token's chain id.
 * Sign-out and back-channel logout delete the row.
 */
export async function isSsoSession(query: Query, session: { userId: string; sid: string }): Promise<boolean> {
  if (!session.sid || !session.userId) return false;
  const r = await query('SELECT 1 FROM auth_sessions_oidc WHERE sid = $1 AND user_id = $2 LIMIT 1', [session.sid, session.userId]);
  return r.rows.length === 1;
}

export function createSessionAdapter(deps: SessionDeps): SessionAdapter<Request, Response> {
  const { query } = deps;
  const claimsOf = (req: Request) => {
    const t = bearer(req);
    return t ? verifySessionToken(t, deps.jwtSecret) : null;
  };

  return {
    async create(_req, res, user: VibeUser, identity: SessionIdentity) {
      const r = await query(
        'SELECT id, tenant_id, role, is_super_admin, is_active, login_locked_until FROM users WHERE id = $1',
        [user.id],
      );
      const row = r.rows[0];
      if (!row) throw new SsoRefused('The MyBooks user no longer exists');
      const userId = String(row['id']);
      // A super admin gets their full rights, as with a password (owner
      // 2026-12-06: whoever controls the firm's identity provider is trusted
      // with that; MFA is the identity provider's, MyBooks 2FA does not run).
      if (row['is_active'] === false) throw new SsoRefused('The MyBooks user is deactivated');
      // A locked account stays locked whichever way it signs in, by the
      // password sign-in's rule: locked until an admin unlocks it, except a
      // super admin's lock, which ends at login_locked_until.
      const lockedUntil = row['login_locked_until'] == null ? null : new Date(row['login_locked_until'] as string | Date);
      if (lockedUntil && (row['is_super_admin'] !== true || lockedUntil.getTime() > Date.now())) {
        throw new SsoRefused('The MyBooks account is locked');
      }
      if (deps.beforeSession) await deps.beforeSession(userId);
      // The company and role as a password sign-in picks them: the home
      // company if the person still has active access to it, else the most
      // recently used company they can open. A user from before company
      // access rows existed (none at all) gets their home company, as with a
      // password. Rows, but every one turned off: refused (a password
      // sign-in would still open the home company; single sign-on does not).
      const rows = (await query(
        `SELECT uta.tenant_id, uta.role, uta.is_active FROM user_tenant_access uta JOIN tenants t ON t.id = uta.tenant_id
          WHERE uta.user_id = $1
          ORDER BY uta.is_active DESC, (uta.tenant_id = $2) DESC, uta.last_accessed_at DESC NULLS LAST, t.name`,
        [userId, row['tenant_id']],
      )).rows;
      const pick = rows.length === 0
        ? { tenant_id: row['tenant_id'], role: row['role'] }
        : rows[0]!['is_active'] === true ? rows[0]! : null;
      if (!pick) throw new SsoRefused('The MyBooks user has no company they can open');
      const { accessToken, refreshToken } = await deps.issueSession({
        userId,
        tenantId: String(pick['tenant_id']),
        role: String(pick['role']),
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
     * The identity provider's back-channel logout: end the MyBooks session
     * chains that came from that provider session. Only when the logout names
     * no session: every chain of that subject (or user).
     */
    async destroyByIdentity(i) {
      let where: string;
      let params: unknown[];
      if (i.sid) {
        // One provider session (one device): only its chains, and only from
        // that issuer. A chain whose sign-in carried no provider session id
        // can't be told apart, so it ends with any logout of that person.
        where = i.subject
          ? 'issuer = $1 AND (oidc_sid = $2 OR (oidc_sid IS NULL AND subject = $3))'
          : 'issuer = $1 AND oidc_sid = $2';
        params = i.subject ? [i.issuer, i.sid, i.subject] : [i.issuer, i.sid];
      } else if (i.subject) {
        where = 'issuer = $1 AND subject = $2';
        params = [i.issuer, i.subject];
      } else if (i.userId) {
        where = 'user_id = $1';
        params = [String(i.userId)];
      } else {
        return 0;
      }
      const gone = await query(`DELETE FROM auth_sessions_oidc WHERE ${where} RETURNING sid, user_id`, params);
      for (const row of gone.rows) {
        const chain = [String(row['sid']), String(row['user_id'])];
        await query('DELETE FROM sessions WHERE chain_id::text = $1 AND user_id::text = $2', chain);
        await deps.revokeChain(chain[0]!);
        // A refresh running at the same moment may have committed its new
        // row after the first delete: delete again now the chain is revoked.
        // (Revocation also refuses every later token of the chain.)
        await query('DELETE FROM sessions WHERE chain_id::text = $1 AND user_id::text = $2', chain);
      }
      return gone.rows.length;
    },
  };
}
