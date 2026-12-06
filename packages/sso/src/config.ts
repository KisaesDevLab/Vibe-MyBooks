// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

/**
 * Pure configuration rules for MyBooks single sign-on (Vibe Auth). No I/O,
 * so they are unit-tested on their own (config.test.ts).
 */

/** MyBooks's role vocabulary, as the Vibe Auth package wants it. */
export const MYBOOKS_ROLES = ['owner', 'accountant', 'bookkeeper', 'readonly'] as const;

/**
 * Vibe Auth group → MyBooks role, stated here rather than left to the
 * package's guess from role names (which sends manager and staff to
 * readonly). Used only when single sign-on creates a user (owner
 * 2026-12-05): an existing user keeps the role MyBooks gives them.
 * VIBE_OIDC_ROLE_MAP still overrides it.
 */
export const MYBOOKS_ROLE_MAP: Readonly<Record<string, string>> = {
  'vibe-admin': 'owner',
  'vibe-it': 'owner',
  'vibe-partner': 'owner',
  'vibe-manager': 'accountant',
  'vibe-staff': 'bookkeeper',
};

/** Single sign-on is on only when the Appliance gave this install an issuer. */
export function ssoConfigured(env: NodeJS.ProcessEnv): boolean {
  return !!env['VIBE_OIDC_ISSUER']?.trim();
}

/**
 * MyBooks always keeps its own sign-in (password, passkey, magic link, 2FA)
 * as a backup to single sign-on (owner 2026-12-05), so `oidc_only` is read
 * as `both`. Returns the environment the package sees and whether it was
 * changed.
 */
export function clampModeEnv(env: NodeJS.ProcessEnv): { env: NodeJS.ProcessEnv; clamped: boolean } {
  if (env['VIBE_AUTH_MODE']?.trim() !== 'oidc_only') return { env, clamped: false };
  return { env: { ...env, VIBE_AUTH_MODE: 'both' }, clamped: true };
}

/** The same rule for a mode saved in the settings table. */
export function clampStoredMode<T extends { mode?: string }>(stored: T | null): T | null {
  if (!stored || stored.mode !== 'oidc_only') return stored;
  return { ...stored, mode: 'both' };
}

/**
 * The browser-facing prefix ('' or e.g. '/mybooks') from the app's public
 * URL. The Appliance strips it before the API sees a request, so the API
 * routes on '/auth/*' and prefixes the paths it hands the browser.
 */
export function spaPrefixFrom(publicUrl: string | undefined): string {
  if (!publicUrl) return '';
  try {
    const p = new URL(publicUrl).pathname.replace(/\/+$/, '');
    return /^\/[A-Za-z0-9_\-./]*$/.test(p) ? p : '';
  } catch {
    return '';
  }
}

/** The post-login hand-off: the access token rides the redirect's fragment. */
export function withSsoToken(location: string, token: string): string {
  return `${location.split('#')[0]}#sso_token=${encodeURIComponent(token)}`;
}

/**
 * Which company a user created by single sign-on belongs to: the only one,
 * else the one VIBE_OIDC_DEFAULT_TENANT names (by id or slug), else none
 * (the sign-in is refused and audited; an owner invites the person instead).
 */
export function pickTenantForNewUser(
  tenantList: ReadonlyArray<{ id: string; slug: string }>,
  defaultTenant: string | undefined,
): { tenantId: string } | { refused: string } {
  if (tenantList.length === 1) return { tenantId: tenantList[0]!.id };
  const want = defaultTenant?.trim();
  if (!want) {
    return { refused: tenantList.length === 0 ? 'no company exists yet' : 'several companies exist and VIBE_OIDC_DEFAULT_TENANT is not set' };
  }
  const hit = tenantList.find((t) => t.id === want || t.slug === want);
  return hit ? { tenantId: hit.id } : { refused: `VIBE_OIDC_DEFAULT_TENANT "${want}" names no company` };
}

/**
 * Which /auth/* paths the rate limit covers: the browser-driven sign-in
 * steps. Not the back-channel logout, which the identity provider posts
 * from one address for every user, and not status reads.
 */
export const RATE_LIMITED_PATHS: ReadonlySet<string> = new Set(['/oidc/start', '/oidc/callback', '/oidc/exchange']);

/**
 * The package's paths under /auth. Anything else there is the SPA's (the
 * magic-link page is /auth/magic), so the extension passes it on.
 */
export function isSsoPath(path: string): boolean {
  const p = path.replace(/\/+$/, '') || '/';
  return p === '/status' || p === '/me' || p.startsWith('/oidc/') || isSettingsPath(p);
}

/** Paths under /auth the identity provider calls server to server. */
export const BACKCHANNEL_PATHS: readonly string[] = ['/oidc/backchannel'];

/**
 * /auth/settings is the package's settings page API. MyBooks takes its
 * single sign-on settings from the Appliance only and offers no page, so
 * these paths are not served (nobody can switch MyBooks to oidc_only there).
 */
export function isSettingsPath(path: string): boolean {
  return path === '/settings' || path.startsWith('/settings/');
}
