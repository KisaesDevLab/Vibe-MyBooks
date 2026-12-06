// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

/**
 * The MyBooks API entry point: registers single sign-on (Vibe Auth) with the
 * engine when the Appliance configured it, then starts the engine exactly as
 * `engine/packages/api/src/bootstrap.ts` does on its own.
 *
 * Nothing here may import the engine's config/env (it exits the process on a
 * missing variable before bootstrap can show its recovery page), so only the
 * env-free hook is imported before bootstrap, and the extension loads the
 * rest in its start().
 *
 * Without VIBE_OIDC_ISSUER this is the plain engine: MyBooks's own sign-in
 * only, as before.
 */

import { registerAuthExtension } from '../../../engine/packages/api/src/services/auth-extension.js';
import { ssoConfigured } from './config.js';

if (ssoConfigured(process.env) && process.env['CL_MODE'] !== 'desktop') {
  const { createSsoExtension } = await import('./extension.js');
  registerAuthExtension(createSsoExtension(process.env));
}

await import('../../../engine/packages/api/src/bootstrap.js');
