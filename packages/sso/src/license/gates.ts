// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

/**
 * What the Pro gates cover: one table for the server's gate (install.ts), the
 * MCP tools and the tests. Every other route, tool and job is free and never
 * asks about the license.
 *
 * Read-only means: screens open and show their data; saving, sending and
 * exporting from them is refused. Four things stay open on purpose in every
 * gate: taking back or narrowing what a client sees (removing or pausing a
 * login, switching a permission off, unpublishing, withdrawing or deleting a
 * report, ending a share link), correcting a payment on record, what a client
 * does with what was already shared, and every free feature next door
 * (questions, reminders, document requests, reports, financial statements,
 * exports of the books).
 */

import express, { type Request, type RequestHandler, type Response } from 'express';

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
  /** Requests that stay open when this says so (it asks the database). */
  freeIf?: 'narrows_company_access';
}

/** The body has exactly this field with this value, and nothing else. */
function onlyField(req: Request, field: string, value: unknown): boolean {
  const body: unknown = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) return false;
  const entries = Object.entries(body);
  return entries.length === 1 && entries[0]![0] === field && entries[0]![1] === value;
}
/** Switches off what a client sees, and nothing else: at least one field, and each is false. */
function onlySwitchesOff(req: Request): boolean {
  const body: unknown = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) return false;
  const values = Object.values(body);
  return values.length > 0 && values.every((v) => v === false);
}

/** What one company assignment of a client login allows, and what the engine takes for a field left out. */
const ACCESS_DEFAULTS = {
  assignable: true, filesAccess: true, questionsForUsAccess: true,
  financialsAccess: false, bankingAccess: false, billPayAccess: false, categorizeAccess: false,
  bankRepairAccess: false, billUploadAccess: false, taxEstimatesAccess: false, profitLossAccess: false,
} as const;
export type CompanyAccess = { companyId: string } & Partial<Record<keyof typeof ACCESS_DEFAULTS, boolean | null>>;

/**
 * Whether PUT /contacts/:id/companies, which replaces the whole list, gives
 * nothing new: no company the login doesn't have, and no permission it doesn't
 * have there.
 */
export function narrowsCompanyAccess(current: readonly CompanyAccess[], body: unknown): boolean {
  const next = (body as { companies?: unknown } | undefined)?.companies;
  if (!Array.isArray(next)) return false;
  const has = new Map(current.map((c) => [c.companyId.toLowerCase(), c]));
  return next.every((n: Record<string, unknown> | null) => {
    const now = typeof n?.['companyId'] === 'string' ? has.get(n['companyId'].toLowerCase()) : undefined;
    if (!n || !now) return false;
    return (Object.keys(ACCESS_DEFAULTS) as (keyof typeof ACCESS_DEFAULTS)[]).every((k) => {
      // Tax estimates are the exception: left out, the engine keeps what is stored.
      const wanted = n[k] ?? (k === 'taxEstimatesAccess' ? now[k] : ACCESS_DEFAULTS[k]);
      return wanted !== true || now[k] === true;
    });
  });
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
  rule('client_portal', 'put', `${PORTAL}/contacts/:id/companies`, { freeIf: 'narrows_company_access' }),
  rule('client_portal', 'put', `${PORTAL}/contacts/:id/tax-estimate-options`, { free: onlySwitchesOff }),
  rule('client_portal', 'post', '/api/v1/tb/fs/reports/:id/versions/:versionNo/publish'),

  // Practice > Report Builder: the report packages made for clients.
  rule('report_packages', 'put', `${REPORTS}/branding`),
  rule('report_packages', 'post', `${REPORTS}/custom-kpis`),
  rule('report_packages', ['put', 'delete'], `${REPORTS}/custom-kpis/:id`),
  rule('report_packages', 'post', `${REPORTS}/templates`),
  rule('report_packages', ['put', 'delete'], `${REPORTS}/templates/:id`),
  rule('report_packages', 'post', `${REPORTS}/templates/import-stock`),
  rule('report_packages', 'post', `${REPORTS}/instances`),
  rule('report_packages', 'put', `${REPORTS}/instances/:id`),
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
  rule('tax_estimator', 'put', `${TAX}/register/transactions/:transactionId`),
  rule('tax_estimator', 'patch', `${TAX}/scenarios/:scenarioId`, { free: (req) => onlyField(req, 'showInPortal', false) }),
  rule('tax_estimator', 'delete', `${TAX}/scenarios/:scenarioId`),
  rule('tax_estimator', 'post', `${TAX}/scenarios/:scenarioId/adjustments`),
  rule('tax_estimator', 'post', `${TAX}/scenarios/:scenarioId/clone`),
  rule('tax_estimator', 'put', `${TAX}/scenarios/:scenarioId/state-rows`),
  rule('tax_estimator', 'get', `${TAX}/snapshots/:snapshotId/pdf`),
  rule('tax_estimator', 'post', `${TAX}/taxpayers`),
  // The client portal then shows the last saved snapshot instead of live numbers.
  rule('tax_estimator', 'patch', `${TAX}/taxpayers/:id`, { free: (req) => onlyField(req, 'portalShows', 'snapshot') || onlyField(req, 'showOnCompanyDashboard', false) }),
  rule('tax_estimator', 'delete', `${TAX}/taxpayers/:id`),
  rule('tax_estimator', 'post', `${TAX}/taxpayers/:id/contacts`),
  rule('tax_estimator', 'put', `${TAX}/taxpayers/:id/contacts/:contactId/portal-options`, { free: onlySwitchesOff }),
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

export interface GateMatch {
  rule: GateRule;
  params: Record<string, string>;
}

/**
 * Finds the rule for a request, or null. Express itself does the matching, so
 * capitals, a slash at the end, encoded ids and HEAD count as they do for the
 * engine's routes. A router mounted under a prefix also accepts one extra
 * slash after it, so repeated slashes count as one here.
 */
export function createGateMatcher(): (method: string, pathname: string) => GateMatch | null {
  let found: GateMatch | null = null;
  const router = express.Router();
  for (const r of GATE_RULES) {
    for (const method of r.methods) {
      // `/contacts/:id` also matches `/contacts/import`; each has its own method, so none is shadowed.
      router[method](r.path, (req) => { found = { rule: r, params: { ...req.params } }; });
    }
  }
  return (method, pathname) => {
    if (method === 'OPTIONS') return null;
    found = null;
    // Nothing in this router waits, so the answer is there when the call returns.
    // A path that can't be decoded matches nothing; the engine refuses it.
    router({ method, url: pathname.replace(/\/{2,}/g, '/') } as Request, {} as Response, () => {});
    return found;
  };
}

/** The table as one handler: `gate` runs on a covered request, and nothing runs on any other. */
export function gateHandler(gate: (match: GateMatch) => RequestHandler): RequestHandler {
  const match = createGateMatcher();
  return (req, res, next) => {
    const found = match(req.method, req.path);
    if (!found || found.rule.free?.(req)) return next();
    // Returned, so that Express answers when an async handler fails (a request without a sign-in).
    return gate(found)(req, res, next);
  };
}
