// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// The gate table against the engine's own list of routes and tools, so a route
// that is renamed or added there can't slip past unnoticed.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Request } from 'express';
import { describe, expect, it } from 'vitest';
import { GATED_TOOLS, GATE_RULES } from '../../src/license/gates.js';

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

describe('the MCP tools', () => {
  const dir = path.resolve(import.meta.dirname, '../../../../engine/packages/api/src/mcp');
  it('are the ones that change report packages; reading them stays open', () => {
    const text = readFileSync(path.join(dir, 'tools-practice-reports.ts'), 'utf8');
    const names = [...text.matchAll(/Tool\(\s*'([a-z0-9_]+)'/g)].map((m) => m[1]!);
    expect(names.length).toBeGreaterThan(3);
    expect(names.filter((n) => !/^(list|get)_/.test(n)).sort()).toEqual(Object.keys(GATED_TOOLS).sort());
  });
});
