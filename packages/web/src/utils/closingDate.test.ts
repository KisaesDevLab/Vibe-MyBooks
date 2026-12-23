// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { describe, it, expect } from 'vitest';
import {
  mayChangeClosingDate, needsClosingPassword, withClosingPassword,
  closingPasswordBody, closingPasswordProblem, closingPasswordBlockedReason,
  CLOSING_PASSWORD_EDITORS_ONLY, CLOSING_PASSWORD_NEEDS_SETTINGS,
  closingPasswordResetBody, closingPasswordResetProblem, mayResetClosingPassword, resetAsksAccountPassword,
} from './closingDate';

describe('closing date helpers', () => {
  it('never sends a closing password when none is set (it would become the first password)', () => {
    const body = { lockDate: '2026-06-30' };
    for (const status of [
      undefined,
      { closingDate: null },
      { closingDate: null, closingPasswordSet: false },
    ]) {
      const out = withClosingPassword(body, status, 'typed-by-mistake');
      expect(out).toEqual({ lockDate: '2026-06-30' });
      expect('closingPassword' in out).toBe(false);
    }
  });

  it('sends the typed password when the server says one is set', () => {
    const status = { closingDate: '2026-06-30', closingPasswordSet: true };
    expect(withClosingPassword({ closingDate: null }, status, 'closing-pass-123'))
      .toEqual({ closingDate: null, closingPassword: 'closing-pass-123' });
    // Nothing typed: the key is left out and the server answers "enter the password".
    expect('closingPassword' in withClosingPassword({ closingDate: null }, status, '')).toBe(false);
    expect(needsClosingPassword(status)).toBe(true);
    expect(needsClosingPassword(undefined)).toBe(false);
  });

  it('who may change the date comes from the server; the fallback covers an older server', () => {
    expect(mayChangeClosingDate({ closingDate: null, canChangeClosingDate: false })).toBe(false);
    expect(mayChangeClosingDate({ closingDate: null, canChangeClosingDate: true }, false)).toBe(true);
    expect(mayChangeClosingDate({ closingDate: null })).toBe(true);
    expect(mayChangeClosingDate({ closingDate: null }, false)).toBe(false);
    expect(mayChangeClosingDate(undefined, false)).toBe(false);
  });
});

describe('closing date password: set, change, remove', () => {
  const none = { closingDate: '2026-06-30', closingPasswordSet: false, canChangeClosingDate: true };
  const set = { closingDate: '2026-06-30', closingPasswordSet: true, canChangeClosingDate: true };

  it('never sends a current password when none is set', () => {
    const body = closingPasswordBody('set', none, { current: 'typed-by-mistake', next: 'a-new-password-1' });
    expect(body).toEqual({ newPassword: 'a-new-password-1' });
    expect('currentPassword' in body).toBe(false);
    expect('currentPassword' in closingPasswordBody('set', undefined, { current: 'x', next: 'a-new-password-1' })).toBe(false);
  });

  it('change sends the current and the new one; remove sends newPassword null', () => {
    expect(closingPasswordBody('change', set, { current: 'old-password-123', next: 'a-new-password-1' }))
      .toEqual({ currentPassword: 'old-password-123', newPassword: 'a-new-password-1' });
    expect(closingPasswordBody('clear', set, { current: 'old-password-123', next: 'ignored' }))
      .toEqual({ currentPassword: 'old-password-123', newPassword: null });
  });

  it('checks the typed values before anything is sent', () => {
    expect(closingPasswordProblem('set', { current: '', next: 'short', confirm: 'short' })).toMatch(/at least 12 characters/);
    expect(closingPasswordProblem('set', { current: '', next: 'a-new-password-1', confirm: 'a-new-password-2' })).toMatch(/do not match/);
    expect(closingPasswordProblem('set', { current: '', next: 'a-new-password-1', confirm: 'a-new-password-1' })).toBeNull();
    expect(closingPasswordProblem('change', { current: '', next: 'a-new-password-1', confirm: 'a-new-password-1' })).toMatch(/current/);
    expect(closingPasswordProblem('clear', { current: '', next: '', confirm: '' })).toMatch(/current/);
    expect(closingPasswordProblem('clear', { current: 'old-password-123', next: '', confirm: '' })).toBeNull();
  });

  it('says why someone may not manage the password', () => {
    expect(closingPasswordBlockedReason(set, true)).toBeNull();
    expect(closingPasswordBlockedReason({ ...set, canChangeClosingDate: false }, true)).toBe(CLOSING_PASSWORD_EDITORS_ONLY);
    expect(closingPasswordBlockedReason(set, false)).toBe(CLOSING_PASSWORD_NEEDS_SETTINGS);
    // An older server does not say: the screen's own fallback decides.
    expect(closingPasswordBlockedReason({ closingDate: null }, true, false)).toBe(CLOSING_PASSWORD_EDITORS_ONLY);
  });
});

describe('forgotten closing date password: the owner reset', () => {
  const typed = { accountPassword: 'my-sign-in-pass', next: 'a-new-password-1', confirm: 'a-new-password-1', remove: false };

  it('only the owner or a super admin, with the Company Settings permission', () => {
    expect(mayResetClosingPassword({ isOwner: true, isSuperAdmin: false }, true)).toBe(true);
    expect(mayResetClosingPassword({ isOwner: false, isSuperAdmin: true }, true)).toBe(true);
    expect(mayResetClosingPassword({ isOwner: false, isSuperAdmin: false }, true)).toBe(false);
    expect(mayResetClosingPassword({ isOwner: true, isSuperAdmin: false }, false)).toBe(false);
  });

  it('needs the sign-in password, and a new password twice unless removing', () => {
    expect(closingPasswordResetProblem({ ...typed, accountPassword: '' })).toBe('Enter your sign-in password.');
    expect(closingPasswordResetProblem({ ...typed, next: 'short', confirm: 'short' })).toMatch(/at least 12 characters/);
    expect(closingPasswordResetProblem({ ...typed, confirm: 'something-else-1' })).toBe('The two new passwords do not match.');
    expect(closingPasswordResetProblem(typed)).toBeNull();
    expect(closingPasswordResetProblem({ accountPassword: 'x', next: '', confirm: '', remove: true })).toBeNull();
  });

  it('sends the sign-in password and the new one, or null to remove; never the old closing password', () => {
    expect(closingPasswordResetBody(typed)).toEqual({ accountPassword: 'my-sign-in-pass', newPassword: 'a-new-password-1' });
    expect(closingPasswordResetBody({ ...typed, remove: true })).toEqual({ accountPassword: 'my-sign-in-pass', newPassword: null });
  });
});

// Owner decision 2026-12-23 (fifth Q&A): an owner signed in through single
// sign-on resets without a sign-in password. Only the server's answer hides
// the field; anything else (no answer, an older server) keeps it.
describe('forgotten closing date password: reset without a sign-in password', () => {
  const typed = { accountPassword: '', next: 'a-new-password-1', confirm: 'a-new-password-1', remove: false };

  it('asks for the sign-in password unless the server said it is not needed', () => {
    expect(resetAsksAccountPassword(undefined)).toBe(true);
    expect(resetAsksAccountPassword({ closingDate: null })).toBe(true);
    expect(resetAsksAccountPassword({ closingDate: null, resetNeedsAccountPassword: true })).toBe(true);
    expect(resetAsksAccountPassword({ closingDate: null, resetNeedsAccountPassword: false })).toBe(false);
  });

  it('not asked: an empty sign-in password is no problem and none is sent', () => {
    expect(closingPasswordResetProblem(typed)).toBe('Enter your sign-in password.');
    expect(closingPasswordResetProblem(typed, false)).toBeNull();
    expect(closingPasswordResetProblem({ ...typed, next: 'short', confirm: 'short' }, false)).toMatch(/at least 12 characters/);
    expect(closingPasswordResetBody(typed, false)).toEqual({ newPassword: 'a-new-password-1' });
    expect(closingPasswordResetBody({ ...typed, remove: true }, false)).toEqual({ newPassword: null });
    expect('accountPassword' in closingPasswordResetBody({ ...typed, accountPassword: 'typed-earlier' }, false)).toBe(false);
  });
});
