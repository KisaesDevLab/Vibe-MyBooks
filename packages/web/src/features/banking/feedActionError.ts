// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { ApiError, isApiError } from '../../api/client';

/** What the Bank Feed shows when the engine refuses an action. */
export interface FeedActionError {
  message: string;
  /** The server's own wording, when the headline replaces it. */
  detail?: string;
  /** The row's state on the server differs from what the page shows. */
  refresh: boolean;
}

/**
 * Turns an engine refusal on a feed action (approve, assign, exclude,
 * restore, match, categorize) into toast text. Keyed on the error code the
 * engine returns; anything else shows the server's message as is.
 */
export function describeFeedActionError(err: unknown, fallback: string): FeedActionError {
  if (!isApiError(err)) {
    return { message: err instanceof Error && err.message ? err.message : fallback, refresh: false };
  }
  const serverMessage = err.message || fallback;
  if (err.code === 'FEED_ITEM_NOT_PENDING') {
    return {
      message: 'This bank line was already handled (it is no longer waiting). The feed has been refreshed.',
      detail: serverMessage,
      refresh: true,
    };
  }
  if (err.code === 'SPLITS_DONT_BALANCE') {
    return {
      message: 'The split doesn’t add up to the bank amount (or to 100%). Fix the split or the rule, then try again.',
      detail: serverMessage,
      refresh: false,
    };
  }
  // 423: a closed accounting period (TB_PERIOD_LOCKED) or a final financial
  // statement lock (TB_FS_FINAL_LOCKED). Keyed on the status so any lock
  // code reads the same.
  if (err.status === 423) {
    return {
      message: 'This date is in a locked period, so nothing was posted. Reopen the period or ask your accountant.',
      detail: serverMessage,
      refresh: false,
    };
  }
  if (err.code === 'LINE_REQUIRED') {
    return {
      message: 'This entry has more than one bank line with this amount. Pick the line to match.',
      detail: serverMessage,
      refresh: false,
    };
  }
  if (err.code === 'LINE_ALREADY_MATCHED') {
    return {
      message: 'Another bank line is already matched to that entry line. The feed has been refreshed.',
      detail: serverMessage,
      refresh: true,
    };
  }
  if (err.code === 'MATCH_MISMATCH') {
    return {
      message: 'That entry no longer fits this bank line (account or amount differs).',
      detail: serverMessage,
      refresh: true,
    };
  }
  return { message: serverMessage, refresh: false };
}

/** The journal line ids a 400 LINE_REQUIRED offers, if any. */
export function lineRequiredIds(err: unknown): string[] | null {
  if (!isApiError(err) || err.code !== 'LINE_REQUIRED') return null;
  const ids = (err.details as { journalLineIds?: unknown } | undefined)?.journalLineIds;
  return Array.isArray(ids) ? ids.filter((x): x is string => typeof x === 'string') : [];
}

/** Lock codes the engine reports in a bulk `failures[]` entry (a single
 *  request carries them with HTTP 423). */
const LOCK_CODES = new Set(['TB_PERIOD_LOCKED', 'TB_FS_FINAL_LOCKED']);

/** A bulk response's `failures[]` entry as the error a single request
 *  would have thrown, so it reads the same. `details` (sent for a closed
 *  period) is kept, so the closed-period prompt can read it. */
export function bulkFailureError(f: { error: string; code?: string; details?: unknown }): ApiError {
  return new ApiError(f.error, f.code, f.details, f.code && LOCK_CODES.has(f.code) ? 423 : undefined);
}

/**
 * The closed-period refusals among a bulk response's `failures[]`: the ones
 * the closing date password (or a staff confirmation) can open. Use with
 * useClosedPeriodPrompt: hand it `bulkFailureError(first)` and send `ids`
 * again with the answer.
 */
export function closedPeriodFailures<F extends { id: string; code?: string }>(failures: F[]): { first: F; ids: string[] } | null {
  const locked = failures.filter((f) => f.code === 'TB_PERIOD_LOCKED');
  return locked.length > 0 ? { first: locked[0]!, ids: locked.map((f) => f.id) } : null;
}

/** One refused line of an Uncategorized answer: `skipped[]` of the suspense
 *  clear, or `failed[]` of the client-suggestion approval. A closed period
 *  has code TB_PERIOD_LOCKED and the details the prompt reads. */
export interface ClosedPeriodLine { id: string; code?: string; details?: unknown }

/**
 * The closed-period lines among `lines`, as the 423 a single request would
 * have thrown plus the ids to send again. Null when there are none. Hand
 * `error` to useClosedPeriodPrompt: it opens only when the details say the
 * closing date password or a staff confirmation can open the period.
 */
export function closedPeriodLines(lines: ClosedPeriodLine[] | undefined | null): { error: ApiError; ids: string[] } | null {
  const locked = (lines ?? []).filter((l) => l.code === 'TB_PERIOD_LOCKED');
  if (locked.length === 0) return null;
  return {
    error: new ApiError('This period is closed.', 'TB_PERIOD_LOCKED', locked[0]!.details, 423),
    ids: locked.map((l) => l.id),
  };
}

/**
 * The lines the suspense clear refused when NOTHING moved: the server then
 * answers 422 SUSPENSE_CLEAR_SKIPPED with them in `details.skipped`
 * (a partly successful clear answers 200 with `skipped`). Null for any
 * other error.
 */
export function clearRefusedLines(err: unknown): Array<ClosedPeriodLine & { reason?: string }> | null {
  if (!isApiError(err) || err.code !== 'SUSPENSE_CLEAR_SKIPPED') return null;
  const skipped = (err.details as { skipped?: unknown } | undefined)?.skipped;
  if (!Array.isArray(skipped)) return null;
  return skipped.filter((x): x is ClosedPeriodLine & { reason?: string } =>
    !!x && typeof x === 'object' && typeof (x as { id?: unknown }).id === 'string');
}
