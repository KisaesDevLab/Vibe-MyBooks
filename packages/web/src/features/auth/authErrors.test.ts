// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { describe, it, expect } from 'vitest';
import { describeAuthError } from './authErrors';

const SERVER_15 = 'Too many login attempts for this account. Wait 15 minutes or use password recovery.';

describe('describeAuthError', () => {
  it('shows the server wait time for the per-account limit, not "wait a minute"', () => {
    const msg = describeAuthError({ status: 429, code: 'ACCOUNT_RATE_LIMIT', serverMessage: SERVER_15, defaultMessage: 'Sign in failed.' });
    expect(msg).toBe(SERVER_15);
    expect(msg).not.toMatch(/a minute/);
  });

  it('falls back to 15 minutes when the per-account limit comes without a message', () => {
    expect(describeAuthError({ status: 429, code: 'ACCOUNT_RATE_LIMIT', defaultMessage: 'x' })).toMatch(/15 minutes/);
  });

  it('keeps "wait a minute" for the one-minute per-IP limit', () => {
    expect(describeAuthError({ status: 429, code: 'RATE_LIMIT', serverMessage: 'Too many requests', defaultMessage: 'x' }))
      .toMatch(/wait a minute/);
  });

  it('prefers the server message for an unknown 429', () => {
    expect(describeAuthError({ status: 429, code: 'SOMETHING_NEW', serverMessage: 'Wait 1 hour.', defaultMessage: 'x' })).toBe('Wait 1 hour.');
    expect(describeAuthError({ status: 429, defaultMessage: 'x' })).not.toMatch(/a minute/);
  });

  it('shows the server message when access has been removed (403)', () => {
    expect(describeAuthError({
      status: 403, code: 'NO_ACTIVE_ACCESS', serverMessage: 'Your access has been removed. Ask your administrator.', defaultMessage: 'x',
    })).toBe('Your access has been removed. Ask your administrator.');
  });

  it('is unchanged for wrong credentials and network failures', () => {
    expect(describeAuthError({ status: 401, code: 'INVALID_CREDENTIALS', defaultMessage: 'x' })).toMatch(/incorrect/);
    expect(describeAuthError({ thrown: new TypeError('Failed to fetch'), defaultMessage: 'x' })).toMatch(/Cannot reach the server/);
  });
});
