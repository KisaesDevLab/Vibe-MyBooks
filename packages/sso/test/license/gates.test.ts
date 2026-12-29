// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// The gate table against the engine's own list of routes and tools, so a route
// that is renamed or added there can't slip past unnoticed.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import { describe, expect, it } from 'vitest';
import { createGateMatcher, GATED_TOOLS, GATE_RULES, narrowsCompanyAccess, type CompanyAccess } from '../../src/license/gates.js';

const openapi = JSON.parse(
  readFileSync(path.resolve(import.meta.dirname, '../../../../engine/openapi.json'), 'utf8'),
) as { paths: Record<string, Record<string, unknown>> };
/** `PUT /a/{}`: parameter names don't matter. */
const shape = (method: string, p: string) => `${method.toUpperCase()} ${p.replace(/\{[^}]+\}|:[A-Za-z]+/g, '{}')}`;
const METHODS = ['get', 'post', 'put', 'patch', 'delete'];
const routes = new Set(
  Object.entries(openapi.paths).flatMap(([p, ops]) => Object.keys(ops).filter((m) => METHODS.includes(m)).map((m) => shape(m, p))),
);
const gated = GATE_RULES.flatMap((r) => r.methods.map((m) => shape(m, r.path)));

/** Writes next to the gated ones that are free on purpose, and downloads that are. */
const FREE = [
  // Taking access away, and a look as the client.
  'DELETE /api/v1/practice/portal/contacts/{}',
  'POST /api/v1/practice/portal/preview/start',
  'POST /api/v1/practice/portal/preview/end',
  // Taking a report back, shared or not.
  'DELETE /api/v1/practice/reports/instances/{}',
  // Correcting a payment that is on record.
  'PATCH /api/v1/tax-estimator/payments/{}',
  'DELETE /api/v1/tax-estimator/payments/{}',
  // A new link to a login the client already has.
  'POST /api/v1/practice/portal/contacts/{}/send-login-link',
  // Settings shared with the free questions, reminders and bill pay.
  'PUT /api/v1/practice/portal/settings/practice',
  'PUT /api/v1/practice/portal/settings/company/{}',
  'DELETE /api/v1/practice/reports/instances/{}/share-link',
  // Shown numbers, worked out on request; nothing is kept for the client.
  'POST /api/v1/tax-estimator/taxpayers/{}/years/{}/scenarios/{}/estimate',
  'POST /api/v1/tax-estimator/dashboard/taxpayers/{}/years/{}/refresh',
  // Who may see a taxpayer.
  'PUT /api/v1/tax-estimator/taxpayers/{}/staff',
  'DELETE /api/v1/tax-estimator/taxpayers/{}/contacts/{}',
];
const PREFIXES = ['/api/v1/practice/portal/', '/api/v1/practice/reports/', '/api/v1/tax-estimator/'];
/** Free features that live under the portal's prefix. */
const FREE_PREFIXES = ['/api/v1/practice/portal/questions', '/api/v1/practice/portal/reminders'];

describe('the gate table', () => {
  it('names only routes the engine has, each once', () => {
    expect(gated.filter((g) => !routes.has(g))).toEqual([]);
    expect(FREE.filter((f) => !routes.has(f))).toEqual([]);
    expect(new Set(gated).size).toBe(gated.length);
    expect(gated.filter((g) => FREE.includes(g))).toEqual([]);
  });

  it('decides on every change and PDF of the three features', () => {
    const open = [...routes].filter((r) => {
      const [method, p] = r.split(' ') as [string, string];
      if (!PREFIXES.some((x) => p.startsWith(x)) || FREE_PREFIXES.some((x) => p.startsWith(x))) return false;
      return method !== 'GET' || /\/(pdf|download|export)$/.test(p);
    });
    expect(open.filter((r) => !gated.includes(r) && !FREE.includes(r))).toEqual([]);
  });

  it('covers nothing outside them but the portal publish and the Tax Estimate PDFs', () => {
    expect(gated.filter((g) => !PREFIXES.some((p) => g.split(' ')[1]!.startsWith(p)))).toEqual([
      'POST /api/v1/tb/fs/reports/{}/versions/{}/publish',
      'GET /api/v1/reports/tax-estimate',
      'POST /api/v1/reports/packs/{}/runs',
    ]);
  });

  it('always lets staff pause a client login and withdraw a report', () => {
    const free = (p: string, body: unknown) => GATE_RULES.find((r) => r.path.endsWith(p))!.free!({ body } as Request);
    expect(free('/portal/contacts/:id', { status: 'paused' })).toBe(true);
    for (const body of [{ status: 'active' }, { status: 'paused', email: 'x@example.com' }, {}, undefined, null, []]) {
      expect(free('/portal/contacts/:id', body)).toBe(false);
    }
    expect(free('/instances/:id/status', { status: 'archived' })).toBe(true);
    for (const body of [{ status: 'published' }, { status: 'draft' }, undefined]) expect(free('/instances/:id/status', body)).toBe(false);
  });
});

describe('the gate sees a path the way the routes do', () => {
  /** The gated routes in routers mounted under prefixes, one inside the other, as the engine does it. */
  const MOUNTS = [['/api/v1/practice/portal'], ['/api/v1/practice/reports'], ['/api/v1/tax-estimator', '/taxpayers'], ['/api/v1/tax-estimator'], ['/api/v1/tb', '/fs'], ['/api/v1/reports']];
  const app = express();
  let reached: string | null = null;
  for (const [i, mount] of MOUNTS.entries()) {
    const prefix = mount.join('');
    const router = express.Router();
    for (const r of GATE_RULES) {
      if (MOUNTS.findIndex((m) => r.path.startsWith(`${m.join('')}/`)) !== i) continue;
      for (const m of r.methods) router[m](r.path.slice(prefix.length), () => { reached = r.path; });
    }
    app.use(mount[0]!, mount[1] ? express.Router().use(mount[1], router) : router);
  }
  const request = (method: string, url: string) => Object.assign(Object.create(express.request) as Request, { method, url, headers: {} });
  const route = (method: string, url: string) => new Promise<string | null>((resolve) => {
    reached = null;
    const req = request(method, url);
    const res = Object.assign(Object.create(express.response) as Response, { setHeader: () => {} });
    (app as unknown as { handle(req: Request, res: Response, done: () => void): void }).handle(req, res, () => { resolve(null); });
    // A router that finds nothing hands on later, not at once.
    const poll = () => { if (reached) resolve(reached); else setImmediate(poll); };
    poll();
  });
  const match = createGateMatcher();
  const gate = (method: string, url: string) => match(method, request(method, url).path)?.rule.path ?? null; // req.path, as the gate reads it
  const all = GATE_RULES.flatMap((r) => r.methods.map((m) => ({ method: m.toUpperCase(), path: r.path, url: r.path.replace(/:[A-Za-z]+/g, 'a1') })));

  it('finds each route as it is written', async () => {
    for (const { method, path: p, url } of all) expect([await route(method, url), gate(method, url)], `${method} ${url}`).toEqual([p, p]);
  });

  it('with a slash doubled anywhere, whatever the routes make of it', async () => {
    let accepted = 0;
    for (const { method, path: p, url } of all) {
      for (let i = url.indexOf('/'); i >= 0; i = url.indexOf('/', i + 1)) {
        const doubled = `${url.slice(0, i)}/${url.slice(i)}`;
        if (await route(method, doubled)) accepted++;
        expect(gate(method, doubled), `${method} ${doubled}`).toBe(p);
      }
      const every = url.replace(/\//g, '///');
      expect(gate(method, every), every).toBe(p);
    }
    // The routes do accept some: one after each mount.
    expect(accepted).toBeGreaterThanOrEqual(all.length);
    expect(await route('POST', '/api/v1/practice/portal//contacts')).toBe('/api/v1/practice/portal/contacts');
    expect(await route('POST', '/api/v1/tax-estimator//taxpayers//a1/dependents')).toBe('/api/v1/tax-estimator/taxpayers/:id/dependents');
  });

  it.each([
    ['capitals', (u: string) => u.toUpperCase()],
    ['a slash at the end', (u: string) => `${u}/`],
    ['a query', (u: string) => `${u}?a=//b`],
    ['all of them', (u: string) => `${u.replace('/v1/', '/V1/').replace(/\/([^/]+)$/, '//$1')}/?x=1`],
  ])('with %s', async (_name, change) => {
    for (const { method, path: p, url } of all) {
      if (_name !== 'all of them') expect(await route(method, change(url)), `route ${method} ${change(url)}`).toBe(p);
      expect(gate(method, change(url)), `gate ${method} ${change(url)}`).toBe(p);
    }
  });

  it('with a full address in the request line, which the routes accept too', async () => {
    for (const { method, path: p, url } of all) {
      for (const start of ['http://x', 'HTTP://x:3001', 'https://a:b@x', 'x://y']) {
        const slashed = url.replace(/\/([^/]+)$/, '//$1');
        expect([await route(method, start + url), gate(method, start + url)], `${method} ${start}${url}`).toEqual([p, p]);
        expect(gate(method, `${start}${slashed}/?a=1`), `${method} ${start}${slashed}`).toBe(p);
      }
      // Whatever else a request line can hold: if a route takes it, so does the gate.
      for (const odd of [`//x${url}`, `http:${url}`, `http:/${url}`, `http:///x${url}`, `http://x${url.replace(/\//g, '\\')}`, `http://x${url}#a`, `${url}#a`, url.slice(1), `*${url}`]) {
        const taken = await route(method, odd);
        if (taken) expect(gate(method, odd), `${method} ${odd}`).toBe(taken);
      }
    }
    expect(await route('POST', 'http://x/api/v1/practice/portal//contacts')).toBe('/api/v1/practice/portal/contacts');
  });

  it('with HEAD, which runs a GET route', async () => {
    for (const { path: p, url } of all.filter((x) => x.method === 'GET')) expect([await route('HEAD', url), gate('HEAD', url)], url).toEqual([p, p]);
    expect(gate('OPTIONS', '/api/v1/practice/portal/contacts')).toBeNull();
  });

  it('with encoded letters: an id is decoded, a route name is no route for either', async () => {
    for (const { method, path: p, url } of all) {
      const id = url.replace('/a1', '/%61%31');
      expect([await route(method, id), gate(method, id)], id).toEqual([p, p]);
      const name = url.replace(/s(?=[^s]*$)/, '%73');
      expect(gate(method, name) ?? null, name).toBe(await route(method, name));
      expect((await route(method, url.replace('/a1', '/%zz'))) === null || !url.includes('/a1')).toBe(true);
    }
    expect(match('PUT', '/api/v1/practice/portal/contacts/%61%31')?.params).toEqual({ id: 'a1' });
    expect(match('PUT', '/api/v1/practice/portal/contacts/%zz')).toBeNull();
  });
});

describe('narrowing what a client sees stays open', () => {
  const free = (method: string, p: string, body: unknown) =>
    GATE_RULES.find((r) => r.path.endsWith(p) && r.methods.includes(method as 'put'))!.free!({ body } as Request);

  it.each(['/contacts/:id/tax-estimate-options', '/contacts/:contactId/portal-options'])('switching sections off on %s', (p) => {
    expect(free('put', p, { pdfDownload: false })).toBe(true);
    expect(free('put', p, { pdfDownload: false, quarterlyEstimates: false })).toBe(true);
    for (const body of [{ pdfDownload: true }, { pdfDownload: false, quarterlyEstimates: true }, {}, undefined, []]) expect(free('put', p, body)).toBe(false);
  });

  it('hiding a scenario or live numbers', () => {
    expect(free('patch', '/scenarios/:scenarioId', { showInPortal: false })).toBe(true);
    for (const body of [{ showInPortal: true }, { showInPortal: false, name: 'x' }, {}]) expect(free('patch', '/scenarios/:scenarioId', body)).toBe(false);
    expect(free('patch', '/taxpayers/:id', { portalShows: 'snapshot' })).toBe(true);
    expect(free('patch', '/taxpayers/:id', { showOnCompanyDashboard: false })).toBe(true);
    for (const body of [{ portalShows: 'live' }, { showOnCompanyDashboard: true }, { displayName: 'x' }]) expect(free('patch', '/taxpayers/:id', body)).toBe(false);
  });

  it('removing companies or permissions, and never adding one', () => {
    const all = (o: Partial<CompanyAccess> = {}): CompanyAccess => ({ companyId: 'a', assignable: true, filesAccess: true, questionsForUsAccess: true, financialsAccess: true, ...o });
    const now = [all(), all({ companyId: 'b', filesAccess: false, taxEstimatesAccess: true })];
    const narrows = (...companies: unknown[]) => narrowsCompanyAccess(now, { companies });
    expect(narrows()).toBe(true);
    expect(narrows(all())).toBe(true);
    expect(narrows(all(), all({ companyId: 'B', filesAccess: false }))).toBe(true); // tax estimates left out: kept as they are
    expect(narrows(all({ financialsAccess: false, filesAccess: false }))).toBe(true);
    expect(narrows(all({ billPayAccess: true }))).toBe(false);
    expect(narrows(all({ companyId: 'c' }))).toBe(false);
    expect(narrows({ companyId: 'b' })).toBe(false); // files left out: the engine would switch them on
    for (const body of [undefined, null, {}, { companies: 'a' }, { companies: [null] }, { companies: [{}] }]) expect(narrowsCompanyAccess(now, body)).toBe(false);
  });

  it('nothing a client sent is behind a gate', () => {
    expect(gated.filter((g) => /document|receipt|upload|inbox|bill|question|files/.test(g))).toEqual([]);
  });
});

describe('the MCP tools', () => {
  const dir = path.resolve(import.meta.dirname, '../../../../engine/packages/api/src/mcp');
  it('are the ones that change report packages; reading them stays open', () => {
    const text = readFileSync(path.join(dir, 'tools-practice-reports.ts'), 'utf8');
    const names = [...text.matchAll(/Tool\(\s*'([a-z0-9_]+)'/g)].map((m) => m[1]!);
    expect(names.length).toBeGreaterThan(3);
    expect(names.filter((n) => !/^(list|get)_/.test(n)).sort()).toEqual(Object.keys(GATED_TOOLS).sort());
  });
});
