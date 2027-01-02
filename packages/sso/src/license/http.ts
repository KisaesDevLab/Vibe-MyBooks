// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

/**
 * The License endpoints and the Pro gate, as Express handlers.
 *
 *   GET    /api/v1/license                      anyone signed in: does the app ask for a key,
 *                                               the firm name, and is Pro read-only for them
 *   GET    /api/v1/admin/license                super admin: the License page
 *   PUT    /api/v1/admin/license/key            super admin, own session: save a key
 *   DELETE /api/v1/admin/license/key            super admin, own session: remove the saved key
 *   PUT    /api/v1/admin/license/seats/:userId  super admin, own session: give a Pro seat
 *   DELETE /api/v1/admin/license/seats/:userId  super admin, own session: take it back
 *
 * Errors have the engine's shape: `{ error: { message, code, details? } }`.
 */

import express, { type Request, type RequestHandler, type Response, type Router } from 'express';
import { z } from 'zod/v4';
import { gateHandler, narrowsCompanyAccess, type CompanyAccess, type GateMatch } from './gates.js';
import { LicenseRefusal, type Actor, type LicenseService } from './service.js';
import { BUY_URL } from './state.js';
import { MAX_KEY_TEXT } from './store.js';

/** The engine's own middleware, passed in (it can only be imported after its env is checked). */
export interface EngineAuth {
  authenticate: RequestHandler;
  requireSuperAdmin: RequestHandler;
  requireSessionAuth: RequestHandler;
}

const keyBody = z.strictObject({ key: z.string().min(1).max(MAX_KEY_TEXT) });
const noBody = z.union([z.undefined(), z.null(), z.strictObject({})]);
const uuid = z.guid();

const actor = (req: Request): Actor => ({ userId: req.userId, tenantId: req.tenantId });

const badRequest = (res: Response, message: string): void => {
  res.status(400).json({ error: { message, code: 'VALIDATION_ERROR' } });
};

/** Runs an async handler: a refusal is answered in its own words, anything else goes to the engine's handler. */
function answer(fn: (req: Request, res: Response) => Promise<void>): RequestHandler {
  return (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    fn(req, res).catch((err: unknown) => {
      if (err instanceof LicenseRefusal) res.status(err.status).json({ error: { message: err.message, code: err.code } });
      else next(err);
    });
  };
}

/** `service` is null while the version asks for no key: every answer then says so and nothing is read or written. */
export function licenseRouter(service: LicenseService | null, auth: EngineAuth): Router {
  const router = express.Router();
  const signedIn = [auth.authenticate];
  const admin = [auth.authenticate, auth.requireSuperAdmin];
  const adminWrite = [...admin, auth.requireSessionAuth];
  const ADMIN = '/api/v1/admin/license';

  const withService = (fn: (s: LicenseService, req: Request, res: Response) => Promise<void>): RequestHandler =>
    answer(async (req, res) => {
      if (!service) throw new LicenseRefusal(409, 'LICENSE_NOT_NEEDED', "This version of MyBooks doesn't need a license key.");
      await fn(service, req, res);
    });

  router.get('/api/v1/license', signedIn, answer(async (req, res) => {
    res.json(service ? await service.ownView(req.userId) : { asks: false });
  }));
  router.get(ADMIN, admin, answer(async (_req, res) => {
    res.json(service ? await service.adminView() : { asks: false });
  }));

  router.put(`${ADMIN}/key`, adminWrite, withService(async (s, req, res) => {
    const body = keyBody.safeParse(req.body);
    if (!body.success) return badRequest(res, 'Paste the whole license key.');
    await s.saveKey(body.data.key, actor(req));
    res.json(await s.adminView());
  }));
  router.delete(`${ADMIN}/key`, adminWrite, withService(async (s, req, res) => {
    if (!noBody.safeParse(req.body).success) return badRequest(res, 'This request takes no fields.');
    await s.removeKey(actor(req));
    res.json(await s.adminView());
  }));

  for (const [method, change] of [['put', 'giveSeat'], ['delete', 'takeSeat']] as const) {
    router[method](`${ADMIN}/seats/:userId`, adminWrite, withService(async (s, req, res) => {
      const id = uuid.safeParse(req.params['userId']);
      if (!id.success) return badRequest(res, 'Choose a person from the list.');
      if (!noBody.safeParse(req.body).success) return badRequest(res, 'This request takes no fields.');
      await s[change](id.data.toLowerCase(), actor(req));
      res.json(await s.adminView());
    }));
  }
  return router;
}

export const READ_ONLY_CODE = 'LICENSE_READ_ONLY';

/** The gate in front of the routes in gates.ts. */
export function proGate(
  service: Pick<LicenseService, 'refusalFor'>,
  auth: Pick<EngineAuth, 'authenticate'>,
  deps: {
    packHasTaxEstimate: (packId: string) => Promise<boolean>;
    /** The company assignments a client login has now. */
    companyAccess: (tenantId: string, contactId: string) => Promise<readonly CompanyAccess[]>;
    warn: (message: string, err: unknown) => void;
  },
): RequestHandler {
  const check = ({ rule, params }: GateMatch): RequestHandler => async (req, res, next) => {
    let refusal: Awaited<ReturnType<LicenseService['refusalFor']>>;
    try {
      if (rule.onlyIf === 'pack_has_tax_estimate' && !(await deps.packHasTaxEstimate(params['id'] ?? ''))) {
        next();
        return;
      }
      refusal = await service.refusalFor(req.userId);
      if (refusal && rule.freeIf === 'narrows_company_access'
        && narrowsCompanyAccess(await deps.companyAccess(req.tenantId, params['id'] ?? ''), req.body)) refusal = null;
    } catch (err) {
      deps.warn('the license could not be checked', err);
      next();
      return;
    }
    if (!refusal) {
      next();
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.status(403).json({
      error: {
        message: refusal.message,
        code: READ_ONLY_CODE,
        details: { feature: rule.feature, ...(refusal.isAdmin ? { buy_url: BUY_URL } : {}) },
      },
    });
  };
  // authenticate() runs once per request; the route's own call is then a no-op.
  return gateHandler((match) => {
    const checkRule = check(match);
    return (req, res, next) => auth.authenticate(req, res, (err?: unknown) => (err ? next(err) : checkRule(req, res, next)));
  });
}
