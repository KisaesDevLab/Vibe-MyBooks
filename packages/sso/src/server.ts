// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

/**
 * The MyBooks API entry point: registers single sign-on (Vibe Auth) and the
 * Simple Mode policy with the engine (server mode only), then starts the engine exactly as
 * `engine/packages/api/src/bootstrap.ts` does on its own.
 *
 * Nothing here may import the engine's config/env (it exits the process on a
 * missing variable before bootstrap can show its recovery page), so only the
 * env-free hooks are imported before bootstrap, and the extension loads the
 * rest in its start().
 *
 * The routes are mounted even before the Appliance configures an issuer:
 * `vibe identity register` first asks GET /auth/status, and only an app that
 * answers with the package's status may be registered. Unconfigured, the
 * status says mode "local" and the login page shows MyBooks's own sign-in
 * only, as before.
 */

import { registerAuthExtension } from '../../../engine/packages/api/src/services/auth-extension.js';
import { registerSimpleModePolicy } from '../../../engine/packages/api/src/services/simple-mode/policy.js';
// The package, not its src/: the published image keeps only shared/dist.
import { MYBOOKS_SIMPLE_MODE_POLICY } from '@kis-books/shared';

if (process.env['CL_MODE'] !== 'desktop') {
  const { createSsoExtension } = await import('./extension.js');
  const { withLicense } = await import('./license/install.js');
  // License keys (license/): asks for nothing until license/shipped.ts trusts a signing key.
  registerAuthExtension(withLicense(createSsoExtension(process.env), { keyFile: process.env['VIBE_LICENSE_FILE'] }));
  // Simple Mode (features/simple-mode, D5/D9/D10/D12): firm staff, super
  // admins and plain API keys are exempt; every hidden kind is blocked and
  // existing records are read-only for business users; seven reports stay.
  registerSimpleModePolicy(MYBOOKS_SIMPLE_MODE_POLICY);
}

await import('../../../engine/packages/api/src/bootstrap.js');
