// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

/**
 * What the Pro gates cover: one table for the server's gate (install.ts), the
 * MCP tools and the tests. Every other route, tool and job is free and never
 * asks about the license.
 *
 * Read-only means: screens open and show their data; saving, sending and
 * exporting from them is refused. Three things stay open on purpose in every
 * gate: taking access away (removing or pausing a client login, unpublishing,
 * ending a share link), what a client does with what was already shared, and
 * every free feature next door (questions, reminders, document requests,
 * reports, financial statements, exports of the books).
 */

import express, { type Request, type RequestHandler, type Router } from 'express';

export type Feature = 'client_portal' | 'report_packages' | 'tax_estimator';

export const FEATURE_NAMES: Record<Feature, string> = {
  client_portal: 'Client Portal logins',
  report_packages: 'Report Builder',
  tax_estimator: 'Tax Estimator',
};

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';
export interface GateRule {
  methods: readonly Method[];
  /** An Express path, matched the way the engine's own routers match. */
  path: string;
  feature: Feature;
  /** Requests that stay open although the route is gated. */
  free?: (req: Request) => boolean;
  /** Requests that are gated only when this says so (it may ask the database). */
  onlyIf?: 'pack_has_tax_estimate';
}

/** The body has exactly this field with this value, and nothing else. */
function onlyField(req: Request, field: string, value: unknown): boolean {
  const body: unknown = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) return false;
  const entries = Object.entries(body);
  return entries.length === 1 && entries[0]![0] === field && entries[0]![1] === value;
}
/** Withdrawing a report package from the portal. */
const archives = (req: Request): boolean => (req.body as { status?: unknown } | undefined)?.status === 'archived';

const PORTAL = '/api/v1/practice/portal';
const REPORTS = '/api/v1/practice/reports';
const TAX = '/api/v1/tax-estimator';

const rule = (feature: Feature, methods: Method | readonly Method[], path: string, more: Partial<GateRule> = {}): GateRule => ({
  feature,
  methods: typeof methods === 'string' ? [methods] : methods,
  path,
  ...more,
});

export const GATE_RULES: readonly GateRule[] = [
  // Client Portal logins: inviting, creating and managing them, and publishing to them.
  rule('client_portal', 'post', `${PORTAL}/contacts`),
  rule('client_portal', 'post', `${PORTAL}/contacts/import`),
  rule('client_portal', 'post', `${PORTAL}/contacts/:id/invite`),
  rule('client_portal', 'put', `${PORTAL}/contacts/:id`, { free: (req) => onlyField(req, 'status', 'paused') }),
  rule('client_portal', 'put', `${PORTAL}/contacts/:id/companies`),
  rule('client_portal', 'put', `${PORTAL}/contacts/:id/tax-estimate-options`),
  rule('client_portal', 'post', '/api/v1/tb/fs/reports/:id/versions/:versionNo/publish'),

  // Practice > Report Builder: the report packages made for clients.
  rule('report_packages', 'put', `${REPORTS}/branding`),
  rule('report_packages', 'post', `${REPORTS}/custom-kpis`),
  rule('report_packages', ['put', 'delete'], `${REPORTS}/custom-kpis/:id`),
  rule('report_packages', 'post', `${REPORTS}/templates`),
  rule('report_packages', ['put', 'delete'], `${REPORTS}/templates/:id`),
  rule('report_packages', 'post', `${REPORTS}/templates/import-stock`),
  rule('report_packages', 'post', `${REPORTS}/instances`),
  rule('report_packages', ['put', 'delete'], `${REPORTS}/instances/:id`),
  rule('report_packages', 'post', `${REPORTS}/instances/:id/duplicate`),
  rule('report_packages', 'get', `${REPORTS}/instances/:id/download`),
  rule('report_packages', 'post', `${REPORTS}/instances/:id/generate`),
  rule('report_packages', 'post', `${REPORTS}/instances/:id/compute`),
  rule('report_packages', 'patch', `${REPORTS}/instances/:id/data`),
  rule('report_packages', 'patch', `${REPORTS}/instances/:id/layout`),
  rule('report_packages', 'post', `${REPORTS}/instances/:id/status`, { free: archives }),
  rule('report_packages', 'post', `${REPORTS}/instances/:id/share-link`),
  rule('report_packages', 'post', `${REPORTS}/instances/:id/comments`),
  rule('report_packages', 'post', `${REPORTS}/instances/:id/ai-summary`),
  rule('report_packages', 'post', `${REPORTS}/instances/:id/ai-summary/generate`),

  // Tax Estimator: its data, snapshots and PDFs, wherever the PDF is made.
  rule('tax_estimator', 'put', `${TAX}/firm-settings`),
  rule('tax_estimator', 'post', `${TAX}/adjustment-types`),
  rule('tax_estimator', ['patch', 'delete'], `${TAX}/adjustment-types/:typeId`),
  rule('tax_estimator', ['patch', 'delete'], `${TAX}/adjustments/:adjustmentId`),
  rule('tax_estimator', 'put', `${TAX}/entities/:tenantId/:companyId/settings`),
  rule('tax_estimator', 'put', `${TAX}/entities/:tenantId/:companyId/transaction-flags`),
  rule('tax_estimator', 'put', `${TAX}/entities/:tenantId/:companyId/treatments`),
  rule('tax_estimator', 'put', `${TAX}/entities/:tenantId/:companyId/year-inputs/:taxYear`),
  rule('tax_estimator', ['patch', 'delete'], `${TAX}/payments/:paymentId`),
  rule('tax_estimator', 'put', `${TAX}/register/transactions/:transactionId`),
  rule('tax_estimator', ['patch', 'delete'], `${TAX}/scenarios/:scenarioId`),
  rule('tax_estimator', 'post', `${TAX}/scenarios/:scenarioId/adjustments`),
  rule('tax_estimator', 'post', `${TAX}/scenarios/:scenarioId/clone`),
  rule('tax_estimator', 'put', `${TAX}/scenarios/:scenarioId/state-rows`),
  rule('tax_estimator', 'get', `${TAX}/snapshots/:snapshotId/pdf`),
  rule('tax_estimator', 'post', `${TAX}/taxpayers`),
  rule('tax_estimator', ['patch', 'delete'], `${TAX}/taxpayers/:id`),
  rule('tax_estimator', 'post', `${TAX}/taxpayers/:id/contacts`),
  rule('tax_estimator', 'put', `${TAX}/taxpayers/:id/contacts/:contactId/portal-options`),
  rule('tax_estimator', 'post', `${TAX}/taxpayers/:id/dependents`),
  rule('tax_estimator', ['put', 'delete'], `${TAX}/taxpayers/:id/dependents/:dependentId`),
  rule('tax_estimator', 'put', `${TAX}/taxpayers/:id/links`),
  rule('tax_estimator', 'delete', `${TAX}/taxpayers/:id/links/:linkId`),
  rule('tax_estimator', 'post', `${TAX}/taxpayers/:id/outside-entities`),
  rule('tax_estimator', ['put', 'delete'], `${TAX}/taxpayers/:id/outside-entities/:outsideEntityId`),
  rule('tax_estimator', ['put', 'delete'], `${TAX}/taxpayers/:id/outside-entities/:outsideEntityId/years/:taxYear`),
  rule('tax_estimator', ['put', 'delete'], `${TAX}/taxpayers/:id/persons/:role`),
  rule('tax_estimator', 'put', `${TAX}/taxpayers/:id/years/:taxYear`),
  rule('tax_estimator', 'post', `${TAX}/taxpayers/:id/years/:taxYear/payments`),
  rule('tax_estimator', 'post', `${TAX}/taxpayers/:id/years/:taxYear/scenarios`),
  rule('tax_estimator', 'post', `${TAX}/taxpayers/:id/years/:taxYear/scenarios/:scenarioId/pdf`),
  rule('tax_estimator', 'post', `${TAX}/taxpayers/:id/years/:taxYear/scenarios/:scenarioId/snapshots`),
  rule('tax_estimator', 'post', `${TAX}/taxpayers/:id/years/:taxYear/sch-ai-snapshots`),
  rule('tax_estimator', 'get', '/api/v1/reports/tax-estimate'),
  // The Reports > Report Packs bundle is free; one that holds the Tax Estimate is an export of it.
  rule('tax_estimator', 'post', '/api/v1/reports/packs/:id/runs', { onlyIf: 'pack_has_tax_estimate' }),
];

/** MCP tools behind the same gates. None of the others writes to a Pro feature. */
export const GATED_TOOLS: Readonly<Record<string, Feature>> = {
  prepare_report_package: 'report_packages',
  recalculate_report_package: 'report_packages',
  publish_report_package: 'report_packages',
};

/** The table as an Express router: `gate` runs on a covered request, and nothing runs on any other. */
export function gateRouter(gate: (rule: GateRule) => RequestHandler): Router {
  const router = express.Router();
  for (const r of GATE_RULES) {
    const handler = gate(r);
    for (const method of r.methods) {
      // `/contacts/:id` also matches `/contacts/import`; each has its own method, so none is shadowed.
      router[method](r.path, (req, res, next) => (r.free?.(req) ? next('router') : handler(req, res, next)));
    }
  }
  return router;
}
