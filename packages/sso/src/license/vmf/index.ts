// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

/**
 * Offline checker for `VMF1` license keys: this folder is a copy, not the
 * original. Copied from the license key library at commit
 * 843480aedeee62520c39a75adfcb1dea8469236a; only comments and the
 * import lines differ (`zod/v4`, and `.js` on local imports). Don't edit the
 * files here: change the library, copy again, and update the commit above.
 * The library's shared test vectors are in packages/sso/test/license/vectors
 * and every one of them runs in the tests. Nothing here can sign a key.
 */

export { addDays, isDate, parseDate } from './date.js';
export type { Build, KeyPayload, Line, RevocationList } from './model.js';
export { lineFor, newerKey, proAllowed, seatState, trialState, type SeatState, type TrialState } from './rules.js';
export { verifyKey, verifyRevocations, type VerifyKeyResult } from './verify.js';
export type { VerifyReason } from './model.js';
