// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

/**
 * The Vibe Auth user adapter over MyBooks's `users` table, and the audit
 * sink. Firm staff only: a client user (user_type 'client') or an AI
 * connection (agent) is never found, so single sign-on can't sign one in.
 *
 * Owner decisions 2026-12-05:
 *   - roles: set from the Vibe Auth group only when single sign-on creates
 *     the user; an existing user keeps their MyBooks role (the package runs
 *     with syncRoles off, and setRole refuses);
 *   - a user created by single sign-on gets no email and an unusable
 *     password; their backup sign-in is Forgot password or a magic link;
 *   - MyBooks's own sign-in always stays, so there is no break-glass account.
 */

import bcrypt from 'bcrypt';
import crypto from 'node:crypto';
import type { AuditSink, CreateUserInput, UserAdapter, VibeUser } from '@kisaesdevlab/vibe-auth';
import { pickTenantForNewUser } from './config.js';

/** A pg-style query function ($1..$n placeholders), e.g. the engine's pool. */
export type Query = (sql: string, params?: unknown[]) => Promise<{ rows: Array<Record<string, unknown>> }>;

/** auditLog() from the engine (middleware/audit.ts), narrowed to what is used here. */
export type AuditLogFn = (
  tenantId: string,
  action: 'create' | 'update' | 'login',
  entityType: string,
  entityId: string | null,
  before: unknown | null,
  after: unknown | null,
  userId?: string,
) => Promise<void>;

interface UserRow {
  id: string;
  tenant_id: string;
  email: string;
  display_name: string | null;
  role: string;
  user_type: string;
  is_active: boolean | null;
}

const COLUMNS = 'id, tenant_id, email, display_name, role, user_type, is_active';
const STAFF = "user_type = 'staff'";

function toVibeUser(row: UserRow): VibeUser {
  return {
    id: row.id,
    email: row.email,
    name: row.display_name ?? undefined,
    role: row.role,
    active: row.is_active !== false,
    // Every MyBooks user can sign in locally (password, magic link), or get
    // a password through Forgot password.
    local: true,
    username: row.email,
  };
}

export const REFUSED_NO_TENANT = 'vibe.auth.provision.refused';

export interface UserAdapterDeps {
  query: Query;
  auditLog: AuditLogFn;
  bcryptRounds: number;
  defaultTenant: string | undefined;
}

export function createUserAdapter(deps: UserAdapterDeps): UserAdapter {
  const { query } = deps;

  async function one(where: string, params: unknown[]): Promise<VibeUser | null> {
    // Several rows can share an email across companies; the oldest active
    // staff row is the person's home account.
    const r = await query(
      `SELECT ${COLUMNS} FROM users WHERE ${where} AND ${STAFF} ORDER BY is_active DESC NULLS LAST, created_at ASC LIMIT 1`,
      params,
    );
    const row = r.rows[0] as UserRow | undefined;
    return row ? toVibeUser(row) : null;
  }

  return {
    async findById(id) {
      if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
      return one('id = $1', [id]);
    },

    async findByEmail(email) {
      return one('LOWER(email) = $1', [email.trim().toLowerCase()]);
    },

    /** MyBooks signs in by email; the package's "username" is the email. */
    async findByUsername(username) {
      return one('LOWER(email) = $1', [username.trim().toLowerCase()]);
    },

    /** A firm staff member's first single sign-on: a MyBooks user with no usable password. */
    async create(input: CreateUserInput) {
      const email = input.email.trim().toLowerCase();
      // MyBooks keeps one user per email. A client user (or any row the staff
      // lookups skip) with this email is not a new person to create.
      const taken = (await query('SELECT user_type FROM users WHERE LOWER(email) = $1 LIMIT 1', [email])).rows[0];
      if (taken) {
        console.warn(`[sso] did not sign in ${email}: a MyBooks ${String(taken['user_type'])} user has that email; single sign-on is for firm staff.`);
        throw new Error('Single sign-on is for firm staff. This email belongs to a MyBooks client user.');
      }
      const tenantRows = (await query('SELECT id, slug FROM tenants ORDER BY created_at ASC')).rows as Array<{ id: string; slug: string }>;
      const pick = pickTenantForNewUser(tenantRows, deps.defaultTenant);
      if ('refused' in pick) {
        console.warn(`[sso] did not create a MyBooks user for ${email}: ${pick.refused}. An owner can invite them from the Team page.`);
        throw new Error(`Single sign-on can't create your MyBooks account (${pick.refused}). Ask an owner to invite you.`);
      }
      const unusable = await bcrypt.hash(crypto.randomBytes(48).toString('base64url'), deps.bcryptRounds);
      const name = (input.name ?? email).slice(0, 255);
      const inserted = await query(
        `INSERT INTO users (tenant_id, email, password_hash, display_name, role, user_type, is_active)
         VALUES ($1, $2, $3, $4, $5, 'staff', true) RETURNING ${COLUMNS}`,
        [pick.tenantId, email, unusable, name, input.role],
      );
      const row = inserted.rows[0] as UserRow | undefined;
      if (!row) throw new Error('Could not create the MyBooks user');
      await query(
        'INSERT INTO user_tenant_access (user_id, tenant_id, role) VALUES ($1, $2, $3) ON CONFLICT (user_id, tenant_id) DO NOTHING',
        [row.id, pick.tenantId, input.role],
      );
      await deps.auditLog(pick.tenantId, 'create', 'user', row.id, null, {
        email, role: input.role, source: 'single sign-on', issuer: input.issuer,
      });
      return toVibeUser(row);
    },

    /** Roles are managed in MyBooks; single sign-on never changes an existing user's role. */
    async setRole() {
      return false;
    },

    async createLocalUser() {
      throw new Error('MyBooks keeps its own sign-in, so it has no break-glass account. Use an owner account.');
    },

    async setLocalPassword() {
      throw new Error('Set MyBooks passwords in MyBooks (Team page or Forgot password).');
    },

    async setActive(id, active) {
      await query(`UPDATE users SET is_active = $2, updated_at = now() WHERE id = $1 AND ${STAFF}`, [id, active]);
    },
  };
}

/**
 * Every package event becomes one audit row on the user's company when the
 * event names a user; otherwise (configuration events) it is logged only.
 * Package events never carry tokens or secrets.
 */
export function createAuditSink(query: Query, auditLog: AuditLogFn): AuditSink {
  return {
    async emit(event) {
      const { type, at, ...rest } = event;
      const userId = typeof rest['user_id'] === 'string' ? rest['user_id'] : undefined;
      const tenant = userId && /^[0-9a-f-]{36}$/i.test(userId)
        ? ((await query('SELECT tenant_id FROM users WHERE id = $1', [userId])).rows[0]?.['tenant_id'] as string | undefined)
        : undefined;
      if (!tenant) {
        console.log(`[sso] ${type}`, JSON.stringify(rest));
        return;
      }
      const action = type.endsWith('.login.success') ? 'login' : 'update';
      await auditLog(tenant, action, 'single_sign_on', userId ?? null, null, { event: type, at, ...rest }, userId);
    },
  };
}
