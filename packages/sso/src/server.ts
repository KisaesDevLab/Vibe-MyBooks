// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

/**
 * The MyBooks API entry point: registers single sign-on (Vibe Auth) with the
 * engine (server mode only), then starts the engine exactly as
 * `engine/packages/api/src/bootstrap.ts` does on its own.
 *
 * Nothing here may import the engine's config/env (it exits the process on a
 * missing variable before bootstrap can show its recovery page), so only the
 * env-free hook is imported before bootstrap, and the extension loads the
 * rest in its start().
 *
 * The routes are mounted even before the Appliance configures an issuer:
 * `vibe identity register` first asks GET /auth/status, and only an app that
 * answers with the package's status may be registered. Unconfigured, the
 * status says mode "local" and the login page shows MyBooks's own sign-in
 * only, as before.
 */

import { registerAuthExtension } from '../../../engine/packages/api/src/services/auth-extension.js';

if (process.env['CL_MODE'] !== 'desktop') {
  const { createSsoExtension } = await import('./extension.js');
  registerAuthExtension(createSsoExtension(process.env));
}

await import('../../../engine/packages/api/src/bootstrap.js');
