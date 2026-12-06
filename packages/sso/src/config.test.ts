// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { describe, expect, it } from 'vitest';
import {
  clampModeEnv,
  clampStoredMode,
  isSettingsPath,
  isSsoPath,
  pickTenantForNewUser,
  spaPrefixFrom,
  ssoConfigured,
  withSsoToken,
} from './config.js';

describe('single sign-on configuration', () => {
  it('is on only with an issuer', () => {
    expect(ssoConfigured({})).toBe(false);
    expect(ssoConfigured({ VIBE_OIDC_ISSUER: '  ' })).toBe(false);
    expect(ssoConfigured({ VIBE_OIDC_ISSUER: 'https://h/auth/application/o/vibe-mybooks/' })).toBe(true);
  });

  it('reads oidc_only as both, so MyBooks sign-in always stays', () => {
    expect(clampModeEnv({ VIBE_AUTH_MODE: 'oidc_only', X: '1' })).toEqual({ env: { VIBE_AUTH_MODE: 'both', X: '1' }, clamped: true });
    const env = { VIBE_AUTH_MODE: 'both' };
    expect(clampModeEnv(env)).toEqual({ env, clamped: false });
    expect(clampModeEnv({})).toEqual({ env: {}, clamped: false });
    expect(clampStoredMode({ mode: 'oidc_only', clientId: 'c' })).toEqual({ mode: 'both', clientId: 'c' });
    expect(clampStoredMode({ mode: 'local' })).toEqual({ mode: 'local' });
    expect(clampStoredMode(null)).toBeNull();
  });

  it('takes the app prefix from the public URL', () => {
    expect(spaPrefixFrom(undefined)).toBe('');
    expect(spaPrefixFrom('https://firm.example')).toBe('');
    expect(spaPrefixFrom('https://firm.example/')).toBe('');
    expect(spaPrefixFrom('https://firm.example/mybooks/')).toBe('/mybooks');
    expect(spaPrefixFrom('not a url')).toBe('');
    expect(spaPrefixFrom('https://firm.example/a"b')).toBe('');
  });

  it('puts the access token on the fragment, replacing any', () => {
    expect(withSsoToken('/mybooks/login', 'a.b.c')).toBe('/mybooks/login#sso_token=a.b.c');
    expect(withSsoToken('/login#x', 'a+b')).toBe('/login#sso_token=a%2Bb');
  });

  it('picks a company for a new user, or refuses', () => {
    const one = [{ id: 't1', slug: 'acme' }];
    const two = [...one, { id: 't2', slug: 'beta' }];
    expect(pickTenantForNewUser(one, undefined)).toEqual({ tenantId: 't1' });
    expect(pickTenantForNewUser([], undefined)).toHaveProperty('refused');
    expect(pickTenantForNewUser(two, undefined)).toHaveProperty('refused');
    expect(pickTenantForNewUser(two, 'beta')).toEqual({ tenantId: 't2' });
    expect(pickTenantForNewUser(two, 't1')).toEqual({ tenantId: 't1' });
    expect(pickTenantForNewUser(two, 'gamma')).toHaveProperty('refused');
  });

  it('claims only the single sign-on paths under /auth (the SPA has /auth/magic)', () => {
    for (const p of ['/status', '/me', '/oidc/start', '/oidc/callback', '/oidc/logout', '/oidc/backchannel', '/settings', '/status/']) {
      expect(isSsoPath(p)).toBe(true);
    }
    for (const p of ['/magic', '/', '', '/oidcx', '/statusx']) expect(isSsoPath(p)).toBe(false);
  });

  it('does not serve the settings API', () => {
    expect(isSettingsPath('/settings')).toBe(true);
    expect(isSettingsPath('/settings/test')).toBe(true);
    expect(isSettingsPath('/settingsx')).toBe(false);
    expect(isSettingsPath('/status')).toBe(false);
  });
});
