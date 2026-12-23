// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Words for the Bank Feed's Undo on a posted line (owner decision
// 2026-12-22: void the entry and return the bank line to review; never a
// hard delete; refuse a reconciled entry and a closed period).

import type { BankFeedItem } from '@kis-books/shared';

/** Kinds whose entry the feed itself posted (Undo voids it). */
const POSTED_KINDS: ReadonlySet<string> = new Set(['post', 'transfer', 'deposit']);

export function undoConfirmText(kind: BankFeedItem['acceptKind']): { title: string; message: string; confirmLabel: string } {
  if (kind && POSTED_KINDS.has(kind)) {
    return {
      title: 'Undo this posted bank line?',
      message: 'The entry this bank line posted is voided: a reversing entry is recorded and nothing is deleted. '
        + 'The bank line goes back to review so you can categorize or match it again.'
        + (kind === 'transfer' ? ' Both sides of the transfer go back to review.' : ''),
      confirmLabel: 'Void and return to review',
    };
  }
  return {
    title: 'Unlink this bank line?',
    message: 'The bank line is unlinked from its entry and goes back to review. The entry itself is kept as it is.',
    confirmLabel: 'Unlink and return to review',
  };
}

/** The Undo button's tooltip. */
export function undoHint(kind: BankFeedItem['acceptKind']): string {
  return kind && POSTED_KINDS.has(kind)
    ? 'Void the entry this bank line posted and return the line to review'
    : 'Unlink this bank line from its entry and return it to review';
}

/** Why the server refused an Undo, in plain words. */
export function describeUndoFailure(f: { code?: string; error: string }): string {
  switch (f.code) {
    case 'FEED_UNDO_RECONCILED':
      return 'Not undone. This entry is part of a completed bank reconciliation. Undo the reconciliation first (Banking > Reconciliation History), then try again.';
    case 'TB_PERIOD_LOCKED':
    case 'TB_FS_FINAL_LOCKED':
      return 'Not undone. This entry is dated in a closed period. Reopen the period or ask your accountant.';
    case 'FEED_ITEM_NOT_ACCEPTED':
      return 'Not undone. This bank line was already undone or changed elsewhere. The feed has been refreshed.';
    case 'FEED_ITEM_IN_USE':
      return 'Not undone. Someone else is working on this bank line or its entry. Try again in a moment.';
    default:
      return `Not undone. ${f.error}`;
  }
}

/**
 * The server sends `entryVoided` / `entryChanged` on every feed row (the
 * entry the row points at was voided or edited afterwards); the shared
 * BankFeedItem type does not list them yet.
 */
export function entryFlags(item: object): { voided: boolean; changed: boolean } {
  const row = item as { entryVoided?: boolean; entryChanged?: boolean };
  return { voided: row.entryVoided === true, changed: row.entryChanged === true };
}
