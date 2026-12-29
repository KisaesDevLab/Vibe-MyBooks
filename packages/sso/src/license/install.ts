// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

/**
 * Puts the license into the running API. The engine has no hook for a host's
 * license, so this adds its routes and its gate to the engine's own Express
 * app right after the sign-in extension: behind the body parsers, the staff
 * IP allowlist and the rate limits, and in front of every router.
 *
 * While the version asks for no key (shipped.ts), only the License endpoints
 * are added, and they answer "not needed": no gate, no MCP check, no database
 * read or write.
 */

import type { RequestHandler } from 'express';
import type { AuthExtension } from '../../../../engine/packages/api/src/services/auth-extension.js';
import { GATED_TOOLS } from './gates.js';
import { licenseRouter, proGate, READ_ONLY_CODE } from './http.js';
import { createLicenseService, LicenseRefusal, type LicenseService, type UserRow } from './service.js';
import { SHIPPED_LICENSING, type Shipped } from './shipped.js';
import { asksForKey, licensing } from './state.js';
import { createStore, DEFAULT_KEY_FILE, SETTING_KEY } from './store.js';

export interface LicenseOptions {
  /** Path of the read-only key file. */
  keyFile?: string | undefined;
  /** Tests only: server.ts never passes these two. */
  shipped?: Shipped;
  now?: () => Date;
}

/**
 * Marks the sign-in handler, so its layer can be found in the app. A property,
 * not the function itself: express-async-errors wraps every handler and copies
 * its properties.
 */
const ANCHOR = 'mybooksLicenseAnchor';

interface Layer {
  handle: { [ANCHOR]?: true };
}

/** Adds `handlers` to the app's stack right after the layer with the marked handler. */
function insertAfterAnchor(app: unknown, handlers: readonly RequestHandler[]): void {
  const host = app as { use(h: RequestHandler): unknown; _router?: { stack: Layer[] } };
  const stack = host._router?.stack;
  const at = stack?.findIndex((layer) => layer.handle[ANCHOR]) ?? -1;
  if (!stack || at < 0) throw new Error("the place for the license routes wasn't found");
  const length = stack.length;
  for (const h of handlers) host.use(h);
  stack.splice(at + 1, 0, ...stack.splice(length));
}

const warn = (message: string, err?: unknown): void => {
  console.error(`[license] ${message}`, err instanceof Error ? err.message : '');
};

/** Loads the engine (its env is checked by now) and installs the routes. Returns null while no key is asked for. */
async function installLicense(options: LicenseOptions): Promise<LicenseService | null> {
  const { app } = await import('../../../../engine/packages/api/src/app.js');
  const auth = await import('../../../../engine/packages/api/src/middleware/auth.js');
  const rules = licensing(options.shipped ?? SHIPPED_LICENSING, warn);
  if (!asksForKey(rules)) {
    insertAfterAnchor(app, [licenseRouter(null, auth)]);
    return null;
  }

  const { db } = await import('../../../../engine/packages/api/src/db/index.js');
  const { isDesktop } = await import('../../../../engine/packages/api/src/desktop/profile.js');
  const { systemSettings } = await import('../../../../engine/packages/api/src/db/schema/index.js');
  const { auditLog } = await import('../../../../engine/packages/api/src/middleware/audit.js');
  const { errorSummaryForLog } = await import('../../../../engine/packages/api/src/utils/log-safe.js');
  const { dbBusyError, isPoolTimeout } = await import('../../../../engine/packages/api/src/db/pool-timeout.js');
  const packs = await import('../../../../engine/packages/api/src/services/report-pack.service.js');
  const contacts = await import('../../../../engine/packages/api/src/services/portal-contact.service.js');
  type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

  type Access = { tenantId: string; isActive: boolean | null };
  const accessOf = async (userIds: string[]): Promise<Map<string, Access[]>> => {
    const byUser = new Map<string, Access[]>();
    if (userIds.length === 0) return byUser;
    const rows = await db.query.userTenantAccess.findMany({
      columns: { userId: true, tenantId: true, isActive: true },
      where: (t, { inArray }) => inArray(t.userId, userIds),
    });
    for (const r of rows) byUser.set(r.userId, [...(byUser.get(r.userId) ?? []), r]);
    return byUser;
  };
  /**
   * Whether a sign-in opens any company: the engine's own rule
   * (auth.service resolveSignInContext), for many people in one query.
   * Team > Deactivate only switches off the access to that company.
   */
  const canSignIn = (u: { tenantId: string; isSuperAdmin: boolean | null }, access: readonly Access[]): boolean => {
    if (isDesktop() || u.isSuperAdmin) return true;
    const home = access.find((a) => a.tenantId === u.tenantId);
    return !home || home.isActive !== false || access.some((a) => a.isActive === true);
  };

  const columns = { id: true, tenantId: true, email: true, displayName: true, userType: true, isSuperAdmin: true, isActive: true } as const;
  const row = (u: { id: string; tenantId: string; email: string; displayName: string | null; userType: string; isSuperAdmin: boolean | null; isActive: boolean | null }, access: readonly Access[]): UserRow => ({
    id: u.id, tenantId: u.tenantId, email: u.email, name: u.displayName?.trim() || u.email,
    // An AI connection's own user ('agent') takes no seat either: the firm's license has to cover it.
    userType: u.userType === 'staff' ? 'staff' : 'client',
    isSuperAdmin: !!u.isSuperAdmin, isActive: u.isActive !== false && canSignIn(u, access),
  });

  /**
   * A failed query's error carries its values, here the license key, and the
   * API logs the errors it doesn't know. Only the kind of error goes on.
   */
  const withoutValues = async <T>(run: () => Promise<T>): Promise<T> => {
    try {
      return await run();
    } catch (err) {
      if (err instanceof LicenseRefusal) throw err;
      if (isPoolTimeout(err)) throw dbBusyError();
      const e = err as { code?: string; cause?: { code?: string } } | null;
      const code = e?.code ?? e?.cause?.code;
      throw Object.assign(new Error(`the license could not be read or saved: ${errorSummaryForLog(err)}`), code ? { code } : {});
    }
  };

  const service = createLicenseService<Tx>({
    warn,
    licensing: rules,
    keyFile: options.keyFile?.trim() || DEFAULT_KEY_FILE,
    now: options.now ?? (() => new Date()),
    store: createStore<Tx>({
      read: () => withoutValues(async () => (await db.query.systemSettings.findFirst({ where: (t, { eq }) => eq(t.key, SETTING_KEY) }))?.value),
      update: (change) => withoutValues(() => db.transaction(async (tx) => {
        const save = (set: { value?: string }) => tx.insert(systemSettings)
          .values({ key: SETTING_KEY, value: set.value ?? '' })
          .onConflictDoUpdate({ target: systemSettings.key, set: { ...set, updatedAt: new Date() } })
          .returning({ value: systemSettings.value });
        // The upsert locks the row, so changes from two processes take turns.
        const [current] = await save({});
        const next = await change(current?.value ?? '', tx);
        if (next !== undefined) await save({ value: next });
      })),
    }),
    users: {
      staff: async () => {
        const staff = await db.query.users.findMany({
          columns,
          where: (u, { and, eq, ne }) => and(eq(u.userType, 'staff'), ne(u.isActive, false)),
          orderBy: (u, { asc }) => [asc(u.displayName), asc(u.createdAt)],
        });
        const access = await accessOf(staff.map((u) => u.id));
        return staff.map((u) => row(u, access.get(u.id) ?? [])).filter((u) => u.isActive);
      },
      byId: async (id) => {
        const u = await db.query.users.findFirst({ columns, where: (t, { eq }) => eq(t.id, id) });
        return u ? row(u, (await accessOf([u.id])).get(u.id) ?? []) : null;
      },
    },
    audit: (tx, r) => auditLog(r.actor.tenantId, r.action, r.entityType, r.entityId, r.before, r.after, r.actor.userId ?? undefined, tx),
  });

  await gateTools(service);
  insertAfterAnchor(app, [
    licenseRouter(service, auth),
    proGate(service, auth, {
      packHasTaxEstimate: async (id) =>
        packs.hasTaxEstimateItem((await packs.packItemReportIds(id)).map((reportId) => ({ reportId }))),
      // No such login: nothing to narrow, and the route itself answers 404.
      companyAccess: (tenantId, contactId) => contacts.getContact(tenantId, contactId).then((c) => c.companies, (err: { statusCode?: number }) => {
        if (err.statusCode === 404) return [];
        throw err;
      }),
      warn,
    }),
  ]);
  // People already work here: their 90 days start now. On a new install they start with the first sign-in.
  if (await service.hasStaff()) await service.startTrial();
  return service;
}

/** The same check for the MCP tools of gates.ts, before a tool previews or does anything. */
async function gateTools(service: LicenseService): Promise<void> {
  // The API loads its tools with the first MCP request; they are wanted now.
  await import('../../../../engine/packages/api/src/mcp/server.js');
  const { getTool, McpToolError } = await import('../../../../engine/packages/api/src/mcp/registry.js');
  for (const name of Object.keys(GATED_TOOLS)) {
    const tool = getTool(name);
    if (!tool || tool.kind !== 'company') {
      warn(`the MCP tool ${name} was not found`);
      continue;
    }
    const guards = tool.guards ?? { flags: [] };
    tool.guards = {
      ...guards,
      check: async (client, userId) => {
        await guards.check?.(client, userId);
        const refusal = await service.refusalFor(userId).catch((err: unknown) => {
          warn('the license could not be checked', err);
          return null;
        });
        if (refusal) throw new McpToolError(READ_ONLY_CODE, refusal.message);
      },
    };
  }
}

/** The sign-in extension with the license installed once the engine is up. Neither can stop the other. */
export function withLicense(extension: AuthExtension, options: LicenseOptions): AuthExtension {
  const handler: RequestHandler = (req, res, next) => extension.handler(req, res, next);
  return {
    ...extension,
    handler: Object.assign(handler, { [ANCHOR]: true as const }),
    async start() {
      try {
        await extension.start?.();
      } finally {
        await installLicense(options).catch((err: unknown) => {
          warn('licensing could not start', err);
        });
      }
    },
  };
}
