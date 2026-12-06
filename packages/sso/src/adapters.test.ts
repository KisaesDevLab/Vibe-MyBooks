// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

/**
 * The user and session adapters against a migrated MyBooks database
 * (DATABASE_URL, JWT_SECRET, ENCRYPTION_KEY, PLAID_ENCRYPTION_KEY as for the
 * engine's own tests). Skipped without DATABASE_URL.
 */

import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Query } from './users.js';

const run = !!process.env['DATABASE_URL'];

describe.skipIf(!run)('single sign-on adapters (database)', () => {
  let query: Query;
  let close: () => Promise<void>;
  const audits: Array<{ tenantId: string; action: string; after: unknown }> = [];
  const auditLog = async (tenantId: string, action: string, _e: string, _id: string | null, _b: unknown, after: unknown) => {
    audits.push({ tenantId, action, after });
  };
  const tag = crypto.randomBytes(4).toString('hex');
  let tenantA = '';
  let tenantB = '';

  beforeAll(async () => {
    const { pool } = await import('../../../engine/packages/api/src/db/index.js');
    query = async (sql, params = []) => ({ rows: (await pool.query(sql, params)).rows as Array<Record<string, unknown>> });
    close = async () => { /* the engine pool is shared by the run */ };
    tenantA = String((await query(`INSERT INTO tenants (name, slug) VALUES ('SSO A', $1) RETURNING id`, [`sso-a-${tag}`])).rows[0]!['id']);
    tenantB = String((await query(`INSERT INTO tenants (name, slug) VALUES ('SSO B', $1) RETURNING id`, [`sso-b-${tag}`])).rows[0]!['id']);
  }, 120_000);

  afterAll(async () => close?.());

  async function adapter(defaultTenant?: string) {
    const { createUserAdapter } = await import('./users.js');
    return createUserAdapter({ query, auditLog, bcryptRounds: 4, defaultTenant });
  }

  it('finds staff only, by email in any case', async () => {
    const users = await adapter();
    const staff = `staff-${tag}@example.com`;
    const client = `client-${tag}@example.com`;
    await query(`INSERT INTO users (tenant_id, email, password_hash, role, user_type) VALUES ($1, $2, 'x', 'accountant', 'staff')`, [tenantA, staff]);
    await query(`INSERT INTO users (tenant_id, email, password_hash, role, user_type) VALUES ($1, $2, 'x', 'readonly', 'client')`, [tenantA, client]);
    const found = await users.findByEmail(staff.toUpperCase());
    expect(found).toMatchObject({ email: staff, role: 'accountant', active: true });
    expect(await users.findByUsername(staff)).toMatchObject({ id: found!.id });
    expect(await users.findById(found!.id)).toMatchObject({ email: staff });
    expect(await users.findByEmail(client)).toBeNull();
    expect(await users.findById('not-a-uuid')).toBeNull();
  }, 60_000);

  it('never signs in or duplicates a client user', async () => {
    const users = await adapter();
    await expect(users.create({ email: `CLIENT-${tag}@example.com`, role: 'owner', emailVerified: true, issuer: 'i', subject: 'c' }))
      .rejects.toThrow(/firm staff/);
    expect((await query('SELECT count(*)::int AS n FROM users WHERE LOWER(email) = $1', [`client-${tag}@example.com`])).rows[0]!['n']).toBe(1);
  }, 60_000);

  it('never changes an existing role', async () => {
    const users = await adapter();
    const u = await users.findByEmail(`staff-${tag}@example.com`);
    expect(await users.setRole(u!.id, 'owner')).toBe(false);
    expect((await users.findById(u!.id))!.role).toBe('accountant');
  }, 60_000);

  it('creates a new user only in a company it can name, with no usable password and no email', async () => {
    // Several companies and no default: refused.
    const refuse = await adapter();
    await expect(refuse.create({ email: `new-${tag}@example.com`, role: 'bookkeeper', emailVerified: true, issuer: 'i', subject: 's' }))
      .rejects.toThrow(/Ask an owner to invite you/);

    const users = await adapter(`sso-b-${tag}`);
    const created = await users.create({ email: `New-${tag}@Example.com`, name: 'New Person', role: 'bookkeeper', emailVerified: true, issuer: 'i', subject: 's' });
    expect(created).toMatchObject({ email: `new-${tag}@example.com`, role: 'bookkeeper', name: 'New Person' });
    const row = (await query('SELECT tenant_id, user_type, password_hash FROM users WHERE id = $1', [created.id])).rows[0]!;
    expect(row['tenant_id']).toBe(tenantB);
    expect(row['user_type']).toBe('staff');
    expect(String(row['password_hash'])).toMatch(/^\$2[aby]\$/);
    const access = (await query('SELECT tenant_id, role FROM user_tenant_access WHERE user_id = $1', [created.id])).rows;
    expect(access).toEqual([{ tenant_id: tenantB, role: 'bookkeeper' }]);
    expect(audits.at(-1)).toMatchObject({ tenantId: tenantB, action: 'create' });
  }, 60_000);

  it('signs in with a normal MyBooks session, and sign-out and back-channel logout end it', async () => {
    const { env } = await import('../../../engine/packages/api/src/config/env.js');
    const { issueSession } = await import('../../../engine/packages/api/src/services/auth.service.js');
    const { createSessionAdapter, verifySessionToken } = await import('./sessions.js');
    const cookies: string[] = [];
    const revoked: string[] = [];
    const sessions = createSessionAdapter({
      query,
      jwtSecret: env.JWT_SECRET,
      spaPrefix: '/mybooks',
      issueSession,
      setRefreshCookie: (_res, t) => { cookies.push(`set:${t.length}`); },
      clearRefreshCookie: () => { cookies.push('clear'); },
      revokeChain: async (sid) => { revoked.push(sid); },
    });
    const users = await adapter();
    const user = (await users.findByEmail(`staff-${tag}@example.com`))!;
    const req = { headers: {} } as unknown as Request;
    const res = { locals: {}, req } as unknown as Response;
    const identity = { issuer: 'https://idp/', subject: `sub-${tag}`, sid: `idp-sid-${tag}`, idToken: 'id.tok.en' };

    await sessions.create(req, res, user, identity);
    const token = res.locals['ssoAccessToken'] as string;
    const claims = verifySessionToken(token, env.JWT_SECRET)!;
    expect(claims).toMatchObject({ userId: user.id, tenantId: tenantA, role: 'accountant' });
    expect(claims.sid).toBeTruthy();
    expect(cookies[0]).toMatch(/^set:/);
    expect(req.headers['x-app-base']).toBe('/mybooks');

    const authed = { headers: { authorization: `Bearer ${token}` } } as unknown as Request;
    expect(await sessions.currentUserId(authed)).toBe(user.id);
    expect(await sessions.currentIdentity!(authed)).toEqual({ issuer: identity.issuer, subject: identity.subject, sid: identity.sid, idToken: identity.idToken });
    const chain = async () => (await query('SELECT count(*)::int AS n FROM sessions WHERE chain_id::text = $1', [claims.sid])).rows[0]!['n'];
    expect(await chain()).toBe(1);

    // The identity provider's back-channel logout, by its session id.
    expect(await sessions.destroyByIdentity!({ issuer: identity.issuer, sid: identity.sid })).toBe(1);
    expect(await chain()).toBe(0);
    expect(revoked).toEqual([claims.sid]);
    expect(await sessions.currentIdentity!(authed)).toBeNull();

    // A second sign-in, ended by MyBooks sign-out.
    const res2 = { locals: {}, req: { headers: {} } } as unknown as Response;
    await sessions.create(res2.req as Request, res2, user, identity);
    const t2 = res2.locals['ssoAccessToken'] as string;
    const sid2 = verifySessionToken(t2, env.JWT_SECRET)!.sid;
    const authed2 = { headers: { authorization: `Bearer ${t2}` } } as unknown as Request;
    // Without the session's token, sign-out changes nothing.
    const before = cookies.length;
    await sessions.destroy({ headers: {} } as unknown as Request, { req: { headers: {} } } as unknown as Response);
    expect(cookies.length).toBe(before);
    expect((await query('SELECT count(*)::int AS n FROM sessions WHERE chain_id::text = $1', [sid2])).rows[0]!['n']).toBe(1);
    await sessions.destroy(authed2, { req: authed2 } as unknown as Response);
    expect((await query('SELECT count(*)::int AS n FROM sessions WHERE chain_id::text = $1', [sid2])).rows[0]!['n']).toBe(0);
    expect(cookies.at(-1)).toBe('clear');
  }, 120_000);

  it('rejects tokens that are not full sessions', async () => {
    const { verifySessionToken } = await import('./sessions.js');
    const jwt = (await import('jsonwebtoken')).default;
    const secret = 'k';
    expect(verifySessionToken(jwt.sign({ userId: 'u', tenantId: 't', role: 'owner' }, secret), secret)).toMatchObject({ userId: 'u' });
    expect(verifySessionToken(jwt.sign({ userId: 'u', tenantId: 't', role: 'owner', tfa_pending: true }, secret), secret)).toBeNull();
    expect(verifySessionToken(jwt.sign({ userId: 'u', tenantId: 't', role: 'owner' }, 'other'), secret)).toBeNull();
  });
});
