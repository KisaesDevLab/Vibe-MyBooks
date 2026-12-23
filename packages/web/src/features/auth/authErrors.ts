// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Turns a failed sign-in call into a sentence the person can act on.
// Used by every fetch on the sign-in page (password, passkey, login link).

export interface AuthErrorInput {
  status?: number;
  code?: string;
  serverMessage?: string;
  thrown?: unknown;
  defaultMessage: string;
}

export function describeAuthError({ status, code, serverMessage, thrown, defaultMessage }: AuthErrorInput): string {
  // Network failures: fetch throws TypeError when it can't reach the server
  // (DNS failure, server down, CORS preflight rejected, offline, etc.)
  if (thrown instanceof TypeError) {
    return 'Cannot reach the server. Check your internet connection, or contact your administrator if the problem persists.';
  }

  // Specific error codes returned by the API
  if (code === 'INVALID_CREDENTIALS') return 'The email or password you entered is incorrect.';
  if (code === 'ACCOUNT_DEACTIVATED') {
    return serverMessage || 'This account has been deactivated. Please contact your administrator.';
  }
  // The per-IP limiter (code RATE_LIMIT) really is one minute.
  if (code === 'RATE_LIMIT' || code === 'TOO_MANY_REQUESTS') {
    return 'Too many sign-in attempts. Please wait a minute and try again.';
  }
  // The per-account limiters have longer waits (15 minutes for sign-in, an
  // hour for password resets). The server's message states the real wait.
  if (code === 'ACCOUNT_RATE_LIMIT' || code === 'FORGOT_PASSWORD_RATE_LIMIT' || code === 'CHANGE_PASSWORD_RATE_LIMIT') {
    return serverMessage || 'Too many attempts for this account. Wait 15 minutes, or reset your password.';
  }
  if (code === 'VALIDATION_ERROR') {
    return serverMessage || 'Please check the form and try again.';
  }

  // Status-based fallbacks for codes we don't recognize
  if (status === 401) return 'The email or password you entered is incorrect.';
  if (status === 403) return serverMessage || 'You do not have permission to sign in.';
  if (status === 429) return serverMessage || 'Too many sign-in attempts. Please wait and try again.';
  if (status === 502 || status === 503 || status === 504) {
    return 'The server is temporarily unavailable. Please try again in a moment.';
  }
  if (status && status >= 500) {
    return 'Something went wrong on our end. Please try again, and contact support if the problem persists.';
  }

  return serverMessage || defaultMessage;
}
