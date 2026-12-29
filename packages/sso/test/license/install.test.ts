// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// The license on the engine's real app and a migrated database (DATABASE_URL
// and the engine's other variables, as for the other sso tests). Skipped
// without one. First the version as shipped, then one that asks for a key.

import crypto from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import { inspect } from 'node:util';
import path from 'node:path';
import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { GATED_TOOLS, GATE_RULES } from '../../src/license/gates.js';
import { withLicense } from '../../src/license/install.js';
import type { LicenseAdmin, Status } from './views.test-support.js';
import { DEVELOPER, FIRM, LINE, asking, idOf, keyFor } from './keys.test-support.js';

const run = !!process.env['DATABASE_URL'];
const SETTING = 'vibe_license';

// Each test makes many real requests, which can take longer than the default 5 s on a busy machine.
describe.skipIf(!run)('license on the running API', { timeout: 60_000 }, () => {
  const tag = crypto.randomBytes(4).toString('hex');
  const signIn: RequestHandler = (_req, _res, next) => next();
  /** The engine's app is one per process, with the extension it was built with; `setup` is what the next install uses. */
  const setup: Parameters<typeof withLicense>[1] = { now: () => clock };
  const extension = withLicense({ name: 'test', mountPath: '/auth', handler: signIn }, setup);
  let sql: (text: string, params?: unknown[]) => Promise<Record<string, unknown>[]>;
  let server: Server;
  let base = '';
  let dir = '';
  let keyFile = '';
  let clock = new Date('2027-01-01T12:00:00Z');
  let stack: unknown[] = [];
  let pristine: unknown[] = [];
  const ids: Record<'admin' | 'ann' | 'bob' | 'client', string> = { admin: '', ann: '', bob: '', client: '' };
  let tenant = '';
  let company = '';
  type Who = keyof typeof ids;
  let calls = 0;

  const token = (who: Who): string =>
    jwt.sign({ userId: ids[who], tenantId: tenant, role: 'owner', auth_time: Math.floor(Date.now() / 1000) }, process.env['JWT_SECRET']!, { expiresIn: '10m' });
  async function call(who: Who | null, method: string, url: string, body?: unknown) {
    const res = await fetch(base + url, {
      method,
      headers: {
        // A new address each time: the API allows 300 requests a minute from one.
        'x-forwarded-for': `10.1.${++calls >> 8}.${calls & 255}`,
        ...(who ? { authorization: `Bearer ${token(who)}` } : {}),
        ...(company ? { 'x-company-id': company } : {}),
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await res.text();
    let json: { error?: { code?: string; message?: string; details?: Record<string, unknown> } } & Record<string, unknown> = {};
    try { json = JSON.parse(text) as typeof json; } catch { /* not JSON */ }
    return { status: res.status, json, headers: res.headers };
  }
  const admin = async (method: string, sub = '', body?: unknown) => {
    const r = await call('admin', method, `/api/v1/admin/license${sub}`, body);
    return { ...r, view: r.json as unknown as LicenseAdmin };
  };
  const status = async (who: Who) => (await call(who, 'GET', '/api/v1/license')).json as unknown as Status;
  const row = async () => (await sql('SELECT value FROM system_settings WHERE key = $1', [SETTING]))[0]?.['value'] as string | undefined;
  const audits = () => sql(`SELECT action, entity_type, entity_id, before_data::text AS b, after_data::text AS a, user_id FROM audit_log WHERE tenant_id = $1 AND entity_type IN ('license_key', 'pro_seat') ORDER BY created_at`, [tenant]);

  /** The app as the engine built it, then with this license setup. */
  async function install(shipped?: typeof setup.shipped): Promise<void> {
    stack.splice(0, stack.length, ...pristine);
    Object.assign(setup, { keyFile, shipped });
    await extension.start!();
  }

  beforeAll(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), 'mybooks-license-'));
    keyFile = path.join(dir, 'license.vmf');
    process.env['TRUST_PROXY'] = '1';
    const { registerAuthExtension } = await import('../../../../engine/packages/api/src/services/auth-extension.js');
    registerAuthExtension(extension);
    vi.spyOn(process.stdout, 'write').mockImplementation(() => true); // the request log
    const { pool } = await import('../../../../engine/packages/api/src/db/index.js');
    sql = async (text, params = []) => (await pool.query(text, params)).rows as Record<string, unknown>[];
    const { app } = await import('../../../../engine/packages/api/src/app.js');
    stack = (app as unknown as { _router: { stack: unknown[] } })._router.stack;
    pristine = [...stack];
    await sql('DELETE FROM system_settings WHERE key = $1', [SETTING]);
    tenant = String((await sql(`INSERT INTO tenants (name, slug) VALUES ('License', $1) RETURNING id`, [`lic-${tag}`]))[0]!['id']);
    company = String((await sql(`INSERT INTO companies (tenant_id, business_name) VALUES ($1, 'License Co') RETURNING id`, [tenant]))[0]!['id']);
    for (const who of Object.keys(ids) as Who[]) {
      ids[who] = String((await sql(
        `INSERT INTO users (tenant_id, email, password_hash, display_name, role, user_type, is_super_admin) VALUES ($1, $2, 'x', $3, 'owner', $4, $5) RETURNING id`,
        [tenant, `${who}-${tag}@example.com`, who, who === 'client' ? 'client' : 'staff', who === 'admin'],
      ))[0]!['id']);
      await sql(`INSERT INTO user_tenant_access (user_id, tenant_id, role) VALUES ($1, $2, 'owner')`, [ids[who], tenant]);
    }
    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  }, 240_000);

  afterAll(async () => {
    server?.close();
    await sql?.('DELETE FROM system_settings WHERE key = $1', [SETTING]);
    if (dir) await rm(dir, { recursive: true, force: true });
  });

  /** One request for each gated route, with ids that exist nowhere. */
  const probes = GATE_RULES.filter((r) => !r.onlyIf).flatMap((r) => r.methods.map((m) => ({
    method: m.toUpperCase(),
    url: r.path.replace(/:taxYear/g, '2026').replace(/:[A-Za-z]+/g, () => crypto.randomUUID()),
  })));
  /** Status and error code: enough to see that the same thing answered. */
  const probe = async (who: Who, p: (typeof probes)[number]) => {
    const r = await call(who, p.method, p.url, p.method === 'GET' ? undefined : {});
    return `${r.status} ${r.json.error?.code ?? ''}`;
  };

  describe('as shipped', () => {
    const before: string[] = [];
    beforeAll(async () => {
      stack.splice(0, stack.length, ...pristine);
      for (const p of probes) before.push(await probe('ann', p));
      await install();
    }, 120_000);

    it('answers "asks for nothing" and refuses to store a key', async () => {
      expect(await status('ann')).toEqual({ asks: false });
      expect((await admin('GET')).view).toEqual({ asks: false });
      for (const [m, sub, body] of [['PUT', '/key', { key: keyFor(1) }], ['DELETE', '/key'], ['PUT', `/seats/${ids.ann}`], ['DELETE', `/seats/${ids.ann}`]] as const) {
        const r = await admin(m, sub, body);
        expect([r.status, r.json.error?.code]).toEqual([409, 'LICENSE_NOT_NEEDED']);
      }
    });

    it('answers every gated route exactly as without it, even with a key file and years later', async () => {
      await writeFile(keyFile, keyFor(1));
      clock = new Date('2035-01-01T00:00:00Z');
      for (const [i, p] of probes.entries()) expect(await probe('ann', p), `${p.method} ${p.url}`).toBe(before[i]);
      expect(before.filter((b) => b.startsWith('429') || b.startsWith('5') || b.includes('LICENSE'))).toEqual([]);
      await rm(keyFile);
    }, 120_000);

    it('adds one handler, leaves the MCP tools alone and writes nothing', async () => {
      expect(stack).toHaveLength(pristine.length + 1);
      expect(await row()).toBeUndefined();
      expect(await audits()).toEqual([]);
    });
  });

  describe('once a version asks for a key', () => {
    const contact = () => ({ email: `c-${crypto.randomUUID()}@example.com`, firstName: 'Cleo', sendInvite: false, companies: [{ companyId: company, role: 'owner' }] });
    const saveRow = (o: object) => sql(
      `INSERT INTO system_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
      [SETTING, JSON.stringify({ trial_started_on: '2027-01-01', key: null, seats: [], grace: {}, ...o })],
    );
    const held = (n: number, lines = [LINE]) => ({ text: keyFor(n, { lines }), saved_at: '2027-01-01T00:00:00.000Z', saved_by: ids.admin });

    beforeEach(async () => {
      await rm(keyFile, { force: true });
      await sql('DELETE FROM system_settings WHERE key = $1', [SETTING]);
    });

    it('starts the 90 days with its first start on an install people already use', async () => {
      clock = new Date('2027-01-01T12:00:00Z');
      await install(asking());
      expect(JSON.parse((await row())!)).toMatchObject({ trial_started_on: '2027-01-01' });
      clock = new Date('2027-02-01T12:00:00Z');
      await install(asking()); // a restart
      expect(await status('ann')).toEqual({ asks: true, licensed_to: null, read_only: null });
      expect((await admin('GET')).view.trial).toMatchObject({ day: 32, ends_on: '2027-03-31' });
    });

    it('starts them at the first sign-in when nobody was there', async () => {
      clock = new Date('2027-05-05T12:00:00Z');
      expect(await row()).toBeUndefined();
      await status('ann');
      expect(JSON.parse((await row())!)).toMatchObject({ trial_started_on: '2027-05-05' });
    });

    it('opens every gate during the trial and closes every one after it', async () => {
      await saveRow({});
      clock = new Date('2027-03-31T23:59:59Z');
      for (const p of probes) expect(await probe('ann', p), `${p.method} ${p.url}`).not.toMatch(/LICENSE|^429/);
      clock = new Date('2027-04-01T00:00:00Z');
      for (const p of probes) expect(await probe('ann', p), `${p.method} ${p.url}`).toBe('403 LICENSE_READ_ONLY');
    }, 120_000);

    it('after the trial: looking, pausing and removing work; adding a client login is refused in plain words', async () => {
      await saveRow({});
      clock = new Date('2027-03-01T12:00:00Z');
      const made = await call('ann', 'POST', '/api/v1/practice/portal/contacts', contact());
      expect(made.status, JSON.stringify(made.json)).toBeLessThan(300);
      const id = String((made.json['contact'] as { id: string } | undefined)?.id ?? made.json['id']);

      clock = new Date('2027-04-01T12:00:00Z');
      const refused = await call('ann', 'POST', '/api/v1/practice/portal/contacts', contact());
      expect(refused.status).toBe(403);
      expect(refused.json.error).toEqual({
        code: 'LICENSE_READ_ONLY',
        message: 'This is read-only. The Pro trial has ended. Ask your MyBooks administrator to add a license key.',
        details: { feature: 'client_portal' },
      });
      // The buy link is for administrators only.
      expect((await call('admin', 'POST', '/api/v1/practice/portal/contacts', contact())).json.error?.details).toEqual({
        feature: 'client_portal', buy_url: 'https://vibemyfirm.com/firm-page',
      });
      // A trailing slash or capitals are the same route.
      expect((await call('ann', 'POST', '/API/v1/practice/portal/contacts/', contact())).json.error?.code).toBe('LICENSE_READ_ONLY');

      expect((await call('ann', 'GET', `/api/v1/practice/portal/contacts/${id}`)).status).toBe(200);
      expect((await call('ann', 'PUT', `/api/v1/practice/portal/contacts/${id}`, { status: 'active' })).status).toBe(403);
      expect((await call('ann', 'PUT', `/api/v1/practice/portal/contacts/${id}`, { status: 'paused' })).status).toBe(200);
      expect((await call('ann', 'DELETE', `/api/v1/practice/portal/contacts/${id}`)).status).toBe(200);
    }, 60_000);

    it('leaves free features, sign-in and the client side alone after the trial', async () => {
      await saveRow({});
      clock = new Date('2030-01-01T12:00:00Z');
      for (const [m, url] of [
        ['GET', '/api/v1/auth/me'], ['GET', '/api/v1/accounts'], ['GET', '/api/v1/reports/trial-balance'],
        ['GET', '/api/v1/practice/reports/templates'], ['POST', '/api/v1/reports/packs'],
        ['POST', '/api/v1/practice/portal/questions'], ['PUT', '/api/v1/practice/portal/settings/practice'],
        ['POST', `/api/v1/reports/packs/${crypto.randomUUID()}/runs`], ['GET', '/api/portal/auth/me'],
      ] as const) {
        expect((await call('ann', m, url, m === 'GET' ? undefined : {})).json.error?.code, url).not.toBe('LICENSE_READ_ONLY');
      }
      const bad = await fetch(`${base}/api/v1/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'x@example.com', password: 'nope-nope-1' }) });
      expect(bad.status).toBe(401);
      expect((await call(null, 'POST', '/api/v1/practice/portal/contacts', contact())).status).toBe(401);
    });

    it('takes a key that is pasted: name for everyone, seats by hand, all of it audited without the key text', async () => {
      await saveRow({});
      await sql(`DELETE FROM audit_log WHERE tenant_id = $1 AND entity_type IN ('license_key', 'pro_seat')`, [tenant]);
      clock = new Date('2027-06-01T12:00:00Z');
      const text = keyFor(5);
      const wrapped = `  ${text.slice(0, 60)}\r\n${text.slice(60)}\n`; // as an email client breaks it
      const saved = await admin('PUT', '/key', { key: wrapped });
      expect(saved.status, JSON.stringify(saved.json)).toBe(200);
      expect(saved.view).toMatchObject({
        status: 'ok', key: { key_id: idOf(5), firm_name: FIRM.name, source: 'page', covers: true, line: { level: 'pro', seats: 2 } },
        saved: { key_id: idOf(5), saved_by: 'admin' }, seats: { used: 0, limit: 2 },
      });
      expect(JSON.stringify(saved.json)).not.toContain('VMF1.');
      expect(await status('client')).toEqual({ asks: true, licensed_to: FIRM.name, read_only: null });
      expect((await status('ann')).read_only).toBe("This is read-only. You don't have a Pro seat. Ask your MyBooks administrator for one.");

      expect((await admin('PUT', `/seats/${ids.ann}`)).view.people.find((p) => p.user_id === ids.ann)).toMatchObject({ has_seat: true, read_only: false });
      await admin('PUT', `/seats/${ids.ann}`); // again: nothing new
      expect((await status('ann')).read_only).toBeNull();
      expect((await call('ann', 'POST', '/api/v1/practice/portal/contacts', contact())).status).toBeLessThan(300);
      expect((await call('bob', 'POST', '/api/v1/practice/portal/contacts', contact())).status).toBe(403);
      expect((await admin('DELETE', `/seats/${ids.ann}`)).view.seats).toEqual({ used: 0, limit: 2 });
      expect((await status('ann')).read_only).not.toBeNull();
      expect((await admin('DELETE', '/key')).view).toMatchObject({ status: 'no_key', key: null, saved: null });
      expect((await admin('DELETE', '/key')).json.error?.code).toBe('LICENSE_KEY_NONE');

      const log = await audits();
      expect(log.map((r) => `${String(r['action'])} ${String(r['entity_type'])}`)).toEqual([
        'update license_key', 'create pro_seat', 'delete pro_seat', 'delete license_key',
      ]);
      expect(log[0]!['a']).toContain(idOf(5));
      expect(log[1]).toMatchObject({ entity_id: ids.ann, user_id: ids.admin });
      expect(JSON.stringify(log)).not.toContain('VMF1');
    }, 60_000);

    it('refuses an older key, the same key, a key without MyBooks and a broken one, and keeps the one it has', async () => {
      await saveRow({ key: held(5) });
      clock = new Date('2027-06-01T12:00:00Z');
      const put = async (key: string) => { const r = await admin('PUT', '/key', { key }); return [r.status, r.json.error?.code, r.json.error?.message]; };
      expect(await put(keyFor(4))).toEqual([409, 'LICENSE_KEY_OLDER', `This license key is older than the one in use (${idOf(5)}). Use the newest key from your firm page.`]);
      expect(await put(keyFor(5))).toEqual([409, 'LICENSE_KEY_SAME', 'This license key is already in use.']);
      expect(await put(keyFor(6, { lines: [{ ...LINE, product: 'practice' }] }))).toEqual([400, 'LICENSE_KEY_NO_PRODUCT', "This license key doesn't include Vibe MyBooks."]);
      expect((await put(keyFor(6, { kid: 'kother' })))[1]).toBe('LICENSE_KEY_INVALID');
      expect((await put(`${keyFor(6)}x`))[1]).toBe('LICENSE_KEY_INVALID');
      expect((await admin('GET')).view.key?.key_id).toBe(idOf(5));
      expect((await put(keyFor(6)))[0]).toBe(200);
      expect((await admin('GET')).view.key?.key_id).toBe(idOf(6));
    });

    it('reads the key file as it changes, and the newest of file and page counts', async () => {
      await saveRow({ key: held(5), seats: [{ user_id: ids.ann, assigned_at: 1 }] });
      clock = new Date('2027-06-01T12:00:00Z');
      await writeFile(keyFile, keyFor(7, { firm: { ...FIRM, name: 'Renamed CPA LLC' } }));
      expect((await status('ann')).licensed_to).toBe('Renamed CPA LLC');
      expect((await admin('GET')).view).toMatchObject({ key: { key_id: idOf(7), source: 'file' }, saved: { key_id: idOf(5) } });
      expect((await admin('PUT', '/key', { key: keyFor(6) })).json.error?.code).toBe('LICENSE_KEY_OLDER');
      await writeFile(keyFile, 'not a key');
      const view = (await admin('GET')).view;
      expect(view.key?.key_id).toBe(idOf(5));
      expect(view.problems).toEqual(["The license key file on the server can't be used. This isn't a license key. A license key starts with VMF1."]);
    });

    it('over the limit: 30 days that survive a restart, then the last seat is read-only; a bigger key clears it', async () => {
      await saveRow({ key: held(5), seats: [ids.ann, ids.admin, ids.bob].map((user_id, i) => ({ user_id, assigned_at: i + 1 })) });
      clock = new Date('2027-06-01T12:00:00Z');
      expect(await status('bob')).toEqual({ asks: true, licensed_to: FIRM.name, read_only: null }); // no banner for staff
      expect((await status('admin')).notice).toMatchObject({ tone: 'warning', text: expect.stringContaining('June 30, 2027 (30 days left)') });
      expect(JSON.parse((await row())!)).toMatchObject({ grace: { [FIRM.id]: '2027-06-01' } });
      await install(asking());
      clock = new Date('2027-06-30T23:59:59Z');
      expect((await status('bob')).read_only).toBeNull();
      clock = new Date('2027-07-01T00:00:00Z');
      expect((await status('bob')).read_only).toContain('More people have a Pro seat');
      expect((await status('ann')).read_only).toBeNull();
      expect((await admin('PUT', '/key', { key: keyFor(6, { lines: [{ ...LINE, seats: 3 }] }) })).view).toMatchObject({ status: 'ok', grace: null });
      expect((await status('bob')).read_only).toBeNull();
      expect(JSON.parse((await row())!)).toMatchObject({ grace: {} });
    }, 60_000);

    it('a Developer line opens it for everyone', async () => {
      await saveRow({ key: held(5, [DEVELOPER]) });
      clock = new Date('2027-06-01T12:00:00Z');
      expect((await status('bob')).read_only).toBeNull();
    });

    it('MCP tools go through the same gate', async () => {
      const { getTool } = await import('../../../../engine/packages/api/src/mcp/registry.js');
      await saveRow({});
      for (const name of Object.keys(GATED_TOOLS)) {
        const tool = getTool(name);
        if (tool?.kind !== 'company' || !tool.guards?.check) throw new Error(name);
        const { check } = tool.guards;
        const client = { tenantId: tenant, companyId: company, companyName: 'License Co', role: 'owner', isSuperAdmin: false, userType: 'staff' } as Parameters<typeof check>[0];
        clock = new Date('2027-03-31T12:00:00Z');
        await expect(check(client, ids.ann), name).resolves.toBeUndefined();
        clock = new Date('2027-04-01T12:00:00Z');
        await expect(check(client, ids.ann), name).rejects.toMatchObject({ code: 'LICENSE_READ_ONLY', message: expect.stringContaining('trial has ended') });
      }
    });

    it('a report pack is free; one with the Tax Estimate in it is an export of the Tax Estimator', async () => {
      await saveRow({});
      clock = new Date('2027-04-01T12:00:00Z');
      const pack = async (reportId: string) => {
        const id = String((await sql(`INSERT INTO report_packs (tenant_id, company_id, name, created_by) VALUES ($1, $2, $3, $4) RETURNING id`, [tenant, company, reportId, ids.ann]))[0]!['id']);
        await sql(`INSERT INTO report_pack_items (pack_id, report_id, sort_order) VALUES ($1, $2, 0)`, [id, reportId]);
        return (await call('ann', 'POST', `/api/v1/reports/packs/${id}/runs`, {})).json.error?.code;
      };
      expect(await pack('trial-balance')).not.toBe('LICENSE_READ_ONLY');
      expect(await pack('tax-estimate')).toBe('LICENSE_READ_ONLY');
    });

    it('an API key is its owner: the same gate, and no way to manage the license', async () => {
      await saveRow({ key: held(5), seats: [{ user_id: ids.ann, assigned_at: 1 }] });
      clock = new Date('2027-06-01T12:00:00Z');
      const withKey = async (who: Who, method: string, url: string, body: unknown) => {
        const key = `test_${crypto.randomBytes(16).toString('hex')}`;
        await sql(`INSERT INTO api_keys (tenant_id, user_id, name, key_prefix, key_hash, role) VALUES ($1, $2, 'license test', 'test_', $3, 'owner')`,
          [tenant, ids[who], crypto.createHash('sha256').update(key).digest('hex')]);
        const res = await fetch(base + url, { method, headers: { 'x-api-key': key, 'x-company-id': company, 'content-type': 'application/json' }, body: JSON.stringify(body) });
        return [res.status, ((await res.json()) as { error?: { code?: string } }).error?.code];
      };
      const add = '/api/v1/practice/portal/contacts';
      expect(await withKey('bob', 'POST', add, contact())).toEqual([403, 'LICENSE_READ_ONLY']);
      expect((await withKey('ann', 'POST', add, contact()))[1]).toBeUndefined();
      expect(await withKey('admin', 'PUT', '/api/v1/admin/license/key', { key: keyFor(6) })).toEqual([403, 'FORBIDDEN']);
      expect(await withKey('admin', 'PUT', `/api/v1/admin/license/seats/${ids.bob}`, {})).toEqual([403, 'FORBIDDEN']);
    });

    it('an AI connection takes no seat and can reach no gated route', async () => {
      const { mcpAgentRuleOf } = await import('../../../../engine/packages/api/src/desktop/route-classes.js');
      expect(mcpAgentRuleOf('GET', '/api/v1/accounts')).not.toBeNull(); // the lookup itself works
      expect(probes.filter((p) => mcpAgentRuleOf(p.method, p.url))).toEqual([]);
      expect(mcpAgentRuleOf('POST', `/api/v1/reports/packs/${crypto.randomUUID()}/runs`)).toBeNull();
      const [agent] = await sql(
        `INSERT INTO users (tenant_id, email, password_hash, display_name, role, user_type) VALUES ($1, $2, 'x', 'agent', 'accountant', 'agent') RETURNING id`,
        [tenant, `agent-${tag}@example.com`]);
      await saveRow({ key: held(5) });
      expect((await admin('GET')).view.people.map((p) => p.user_id)).not.toContain(agent!['id']);
      expect((await admin('PUT', `/seats/${String(agent!['id'])}`)).status).toBeGreaterThanOrEqual(400);
    });

    it('the key never gets into a log, when saving fails or the request is broken', async () => {
      await saveRow({ key: held(5), seats: [{ user_id: ids.ann, assigned_at: 1 }] });
      clock = new Date('2027-06-01T12:00:00Z');
      const key = keyFor(6);
      const logged: string[] = [];
      const log = (...parts: unknown[]) => { logged.push(parts.map((p) => (typeof p === 'string' ? p : inspect(p, { depth: 10, maxStringLength: null }))).join(' ')); };
      const spies = (['error', 'warn', 'log', 'info', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(log));
      const stderr = vi.spyOn(process.stderr, 'write').mockImplementation((s) => { log(String(s)); return true; });
      const stdout = vi.mocked(process.stdout.write).mock.calls.length;
      await sql(`CREATE FUNCTION license_test_fail() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.value LIKE '%VMF1%' THEN RAISE EXCEPTION 'no space left'; END IF; RETURN NEW; END $$`);
      await sql(`CREATE TRIGGER license_test_fail BEFORE INSERT OR UPDATE ON system_settings FOR EACH ROW EXECUTE FUNCTION license_test_fail()`);
      try {
        const failed = await admin('PUT', '/key', { key });
        expect([failed.status, failed.json.error?.code]).toEqual([500, 'INTERNAL_ERROR']);
        // The start of a grace period is saved in the same row, on anyone's request.
        await sql('ALTER TABLE system_settings DISABLE TRIGGER license_test_fail');
        await saveRow({ key: held(5, [{ ...LINE, seats: 1 }]), seats: [{ user_id: ids.ann, assigned_at: 1 }, { user_id: ids.bob, assigned_at: 2 }] });
        await sql('ALTER TABLE system_settings ENABLE TRIGGER license_test_fail');
        expect((await call('ann', 'POST', '/api/v1/practice/portal/contacts', contact())).json.error?.code).not.toBe('LICENSE_READ_ONLY');
        const broken = await fetch(`${base}/api/v1/admin/license/key`, {
          method: 'PUT', headers: { authorization: `Bearer ${token('admin')}`, 'content-type': 'application/json' }, body: `{"key": "${key}"`,
        });
        expect([broken.status, ((await broken.json()) as { error: { code: string } }).error.code]).toEqual([400, 'INVALID_JSON']);
      } finally {
        await sql('DROP TRIGGER license_test_fail ON system_settings');
        await sql('DROP FUNCTION license_test_fail()');
        for (const s of [...spies, stderr]) s.mockRestore();
      }
      const text = [...logged, ...vi.mocked(process.stdout.write).mock.calls.slice(stdout).map((c) => String(c[0]))].join('\n');
      expect(text).toContain('the license could not be read or saved');
      expect(text).toContain('/api/v1/admin/license/key'); // the request log is in here too
      expect(text).not.toContain('VMF1');
      for (const part of [...key.split('.').slice(1), ...held(5).text.split('.').slice(1)]) expect(text).not.toContain(part.slice(0, 24));
    });

    it('gives back the seat of a deactivated person, so their return pushes nobody out', async () => {
      await saveRow({ key: held(5), seats: [{ user_id: ids.ann, assigned_at: 1 }, { user_id: ids.bob, assigned_at: 2 }] });
      clock = new Date('2027-06-01T12:00:00Z');
      const seats = async () => (JSON.parse((await row())!) as { seats: { user_id: string }[] }).seats.map((s) => s.user_id);
      try {
        await sql('UPDATE users SET is_active = false WHERE id = $1', [ids.ann]);
        await status('bob');
        expect(await seats()).toEqual([ids.bob]);
        expect((await audits()).at(-1)).toMatchObject({ action: 'delete', entity_type: 'pro_seat', entity_id: ids.ann, user_id: null, a: expect.stringContaining('deactivated') });
        expect((await admin('PUT', `/seats/${ids.admin}`)).status).toBe(200);
      } finally {
        await sql('UPDATE users SET is_active = true WHERE id = $1', [ids.ann]);
      }
      expect((await admin('GET')).view).toMatchObject({ status: 'ok', seats: { used: 2, limit: 2 } });
      expect((await status('bob')).read_only).toBeNull();
      expect((await status('ann')).read_only).toContain("don't have a Pro seat");
    });

    it('keeps the seat of a person who still has another active sign-in', async () => {
      await saveRow({ key: held(5), seats: [{ user_id: ids.ann, assigned_at: 7 }] });
      clock = new Date('2027-06-01T12:00:00Z');
      const other = String((await sql(`INSERT INTO tenants (name, slug) VALUES ('Other', $1) RETURNING id`, [`lic2-${tag}`]))[0]!['id']);
      const twin = String((await sql(
        `INSERT INTO users (tenant_id, email, password_hash, display_name, role, user_type) VALUES ($1, $2, 'x', 'ann', 'owner', 'staff') RETURNING id`,
        [other, `ANN-${tag}@example.com`]))[0]!['id']);
      try {
        await sql('UPDATE users SET is_active = false WHERE id = $1', [ids.ann]);
        await status('bob');
        expect(JSON.parse((await row())!)).toMatchObject({ seats: [{ user_id: twin, assigned_at: 7 }] });
      } finally {
        await sql('UPDATE users SET is_active = true WHERE id = $1', [ids.ann]);
        await sql('UPDATE users SET is_active = false WHERE id = $1', [twin]);
      }
    });

    it('lets staff narrow what a client login sees after the trial, and not widen it', async () => {
      await saveRow({});
      clock = new Date('2027-03-01T12:00:00Z');
      const made = await call('ann', 'POST', '/api/v1/practice/portal/contacts', {
        ...contact(), companies: [{ companyId: company, role: 'owner', financialsAccess: true, filesAccess: true }],
      });
      const id = String(made.json['id'] ?? (made.json['contact'] as { id?: string } | undefined)?.id);
      clock = new Date('2027-06-01T12:00:00Z');
      const set = async (o: object) => {
        const r = await call('ann', 'PUT', `/api/v1/practice/portal/contacts/${id}/companies`, { companies: [{ companyId: company, role: 'owner', ...o }] });
        return [r.status, r.json.error?.code];
      };
      expect(await set({ financialsAccess: true, billPayAccess: true })).toEqual([403, 'LICENSE_READ_ONLY']);
      expect(await set({ financialsAccess: false, filesAccess: true })).toEqual([200, undefined]);
      expect(await set({ financialsAccess: true, filesAccess: true })).toEqual([403, 'LICENSE_READ_ONLY']);
      expect((await call('ann', 'PUT', `/api/v1/practice/portal/contacts/${id}/tax-estimate-options`, { pdfDownload: false })).status).toBe(200);
      expect((await call('ann', 'PUT', `/api/v1/practice/portal/contacts/${id}/tax-estimate-options`, { pdfDownload: true })).json.error?.code).toBe('LICENSE_READ_ONLY');
    });

    it('only a super admin in their own session manages it, and bodies are strict', async () => {
      await saveRow({});
      const writes = [['PUT', '/key', { key: keyFor(5) }], ['DELETE', '/key'], ['PUT', `/seats/${ids.ann}`], ['DELETE', `/seats/${ids.ann}`]] as const;
      for (const [m, sub, body] of [['GET', ''], ...writes] as [string, string, unknown?][]) {
        expect((await call(null, m, `/api/v1/admin/license${sub}`, body)).status, `${m} ${sub}`).toBe(401);
        for (const who of ['ann', 'client'] as const) expect((await call(who, m, `/api/v1/admin/license${sub}`, body)).status, `${who} ${m} ${sub}`).toBe(403);
      }
      expect((await call(null, 'GET', '/api/v1/license')).status).toBe(401);
      const download = jwt.sign({ userId: ids.admin, tenantId: tenant, role: 'owner', typ: 'download' }, process.env['JWT_SECRET']!, { expiresIn: '1m' });
      expect((await fetch(`${base}/api/v1/admin/license/key?_dl=${download}`, { method: 'DELETE' })).status).toBeGreaterThanOrEqual(401);
      for (const body of [{}, { key: '' }, { key: 5 }, { key: keyFor(5), extra: 1 }, { key: 'x'.repeat(8193) }, []]) {
        expect((await admin('PUT', '/key', body)).status, JSON.stringify(body).slice(0, 40)).toBe(400);
      }
      expect((await admin('DELETE', '/key', { extra: 1 })).status).toBe(400);
      expect((await admin('PUT', `/seats/${ids.ann}`, { extra: 1 })).status).toBe(400);
      expect((await admin('PUT', '/seats/not-an-id')).status).toBe(400);
      for (const id of [ids.client, crypto.randomUUID()]) expect((await admin('PUT', `/seats/${id}`)).status).toBe(404);
      expect((await status('ann'))).not.toHaveProperty('notice');
      expect((await status('ann'))).not.toHaveProperty('buy_url');
      expect((await admin('GET')).headers.get('cache-control')).toBe('no-store');
    });

    it('a stored value it cannot read is not overwritten', async () => {
      const log = vi.spyOn(console, 'error').mockImplementation(() => {});
      await sql(`INSERT INTO system_settings (key, value) VALUES ($1, 'damaged')`, [SETTING]);
      expect((await call('ann', 'POST', '/api/v1/practice/portal/contacts', contact())).status).toBeLessThan(300);
      expect(await row()).toBe('damaged');
      expect(JSON.stringify(log.mock.calls)).toContain('[license]');
      log.mockRestore();
    });
  });
});
