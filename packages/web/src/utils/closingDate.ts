// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// The closing date (lock date) is one date with two screens: Settings >
// Preferences and Trial Balance > Settings. Both ask the server who may
// change it and whether a closing date password is set, and build the save
// request with the helpers here, so the two screens cannot drift apart.

/** What GET /company/closing-password and GET /tb/closing-date answer. */
export interface ClosingDateStatus {
  closingDate: string | null;
  setAt?: string | null;
  /** A closing date password exists; a change must send it. */
  closingPasswordSet?: boolean;
  /** Whether this user may set or move the date. Absent on an older server. */
  canChangeClosingDate?: boolean;
  /**
   * Whether the owner's reset of a forgotten password asks this session for
   * the sign-in password. False only when the server knows the session came
   * from single sign-on. Absent on an older server (then: yes).
   */
  resetNeedsAccountPassword?: boolean;
}

/** Shown beside the disabled control. The server applies the same rule. */
export const CLOSING_DATE_EDITORS_ONLY =
  'Only the owner, an accountant or a firm administrator can change this date.';

/**
 * May this user change the date? `fallback` is used while the answer is not
 * known (still loading, or a server that does not send the field yet); the
 * server refuses a change it does not allow either way.
 */
export function mayChangeClosingDate(status: ClosingDateStatus | undefined, fallback = true): boolean {
  return status?.canChangeClosingDate ?? fallback;
}

/** Ask for the closing date password? Only when the server says one is set. */
export function needsClosingPassword(status: ClosingDateStatus | undefined): boolean {
  return status?.closingPasswordSet === true;
}

/**
 * Adds `closingPassword` to a save request ONLY when the server said a
 * password is set and one was typed. Never otherwise: a password sent while
 * none is set would be stored as the company's first closing date password.
 */
export function withClosingPassword<T extends object>(
  body: T,
  status: ClosingDateStatus | undefined,
  typed: string,
): T & { closingPassword?: string } {
  if (!needsClosingPassword(status) || typed.length === 0) return body;
  return { ...body, closingPassword: typed };
}

// ── Closing date password: set, change, remove ──────────────────────

/** The server refuses a shorter new password. */
export const CLOSING_PASSWORD_MIN_LENGTH = 12;

/** Shown beside the disabled password buttons. The server applies the same rule. */
export const CLOSING_PASSWORD_EDITORS_ONLY =
  'Only the owner, an accountant or a firm administrator can set, change or remove the closing date password.';

/** Shown to someone the rule allows but whose role cannot change company settings. */
export const CLOSING_PASSWORD_NEEDS_SETTINGS =
  'You need the Company Settings permission to set, change or remove the closing date password.';

export type ClosingPasswordAction = 'set' | 'change' | 'clear';

/**
 * Why this user cannot manage the password, or null when they can. The rule
 * is the closing date's own (the server's `canChangeClosingDate`), plus the
 * company settings permission the route needs.
 */
export function closingPasswordBlockedReason(
  status: ClosingDateStatus | undefined,
  canEditCompanySettings: boolean,
  fallback = true,
): string | null {
  if (!mayChangeClosingDate(status, fallback)) return CLOSING_PASSWORD_EDITORS_ONLY;
  if (!canEditCompanySettings) return CLOSING_PASSWORD_NEEDS_SETTINGS;
  return null;
}

/** What is wrong with the typed values, or null when the request can be sent. */
export function closingPasswordProblem(
  action: ClosingPasswordAction,
  typed: { current: string; next: string; confirm: string },
): string | null {
  if (action !== 'set' && typed.current.length === 0) return 'Enter the current closing date password.';
  if (action === 'clear') return null;
  if (typed.next.length < CLOSING_PASSWORD_MIN_LENGTH) {
    return `The new password must be at least ${CLOSING_PASSWORD_MIN_LENGTH} characters.`;
  }
  if (typed.next !== typed.confirm) return 'The two new passwords do not match.';
  return null;
}

/**
 * The body of PUT /company/closing-password. `currentPassword` goes along
 * ONLY when the server says a password is set (never otherwise); removing
 * sends `newPassword: null`.
 */
export function closingPasswordBody(
  action: ClosingPasswordAction,
  status: ClosingDateStatus | undefined,
  typed: { current: string; next: string },
): { currentPassword?: string; newPassword: string | null } {
  const newPassword = action === 'clear' ? null : typed.next;
  if (!needsClosingPassword(status)) return { newPassword };
  return { currentPassword: typed.current, newPassword };
}

// ── Forgotten closing date password: the owner's reset ──────────────

/** Shown to everyone who may not reset it. The server applies the same rule. */
export const CLOSING_PASSWORD_RESET_OWNER_ONLY =
  'Forgot the password? Only the company owner can reset it, on this screen.';

/** What the reset panel holds. `remove`: clear the password instead of replacing it. */
export interface ClosingPasswordResetTyped {
  accountPassword: string;
  next: string;
  confirm: string;
  remove: boolean;
}

/**
 * May this user reset a forgotten closing date password? The company owner
 * or a super admin (the server's rule for POST /company/closing-password/reset),
 * with the company settings permission the route needs. Not the accountant
 * or firm administrator who may change it with the current password.
 */
export function mayResetClosingPassword(who: { isOwner: boolean; isSuperAdmin: boolean }, canEditCompanySettings: boolean): boolean {
  return (who.isOwner || who.isSuperAdmin) && canEditCompanySettings;
}

/**
 * Does the reset ask for the sign-in password? Yes, unless the server said
 * this session does not need one (signed in through single sign-on). The
 * server decides again on the request; this only hides the field.
 */
export function resetAsksAccountPassword(status: ClosingDateStatus | undefined): boolean {
  return status?.resetNeedsAccountPassword !== false;
}

/** What is wrong with the typed values, or null when the reset can be sent. */
export function closingPasswordResetProblem(typed: ClosingPasswordResetTyped, asksAccountPassword = true): string | null {
  if (asksAccountPassword && typed.accountPassword.length === 0) return 'Enter your sign-in password.';
  if (typed.remove) return null;
  if (typed.next.length < CLOSING_PASSWORD_MIN_LENGTH) {
    return `The new password must be at least ${CLOSING_PASSWORD_MIN_LENGTH} characters.`;
  }
  if (typed.next !== typed.confirm) return 'The two new passwords do not match.';
  return null;
}

/**
 * The body of POST /company/closing-password/reset; removing sends
 * `newPassword: null`. No `accountPassword` at all when the server does not
 * ask this session for one.
 */
export function closingPasswordResetBody(
  typed: ClosingPasswordResetTyped,
  asksAccountPassword = true,
): { accountPassword?: string; newPassword: string | null } {
  const newPassword = typed.remove ? null : typed.next;
  return asksAccountPassword ? { accountPassword: typed.accountPassword, newPassword } : { newPassword };
}
