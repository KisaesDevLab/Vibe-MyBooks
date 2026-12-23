// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// What to ask before a tax year is marked Complete. The server's own gate
// only looks for a reviewer sign-off on every leadsheet: it passes when no
// leadsheet exists, and it counts a sign-off made before later ledger
// changes. Both cases get a confirmation here. Complete locks nothing.

export interface GateSignoff { groupingId: string; role: string; stale: boolean }

export interface CompletionWarning { title: string; message: string }

const LABEL_NOTE = 'Complete is a status label. It does not lock the books; the closing date does.';

export function completionWarning(groupingIds: readonly string[], signoffs: readonly GateSignoff[], periodEnd: string): CompletionWarning | null {
  if (groupingIds.length === 0) {
    return {
      title: 'Mark Complete with no leadsheets?',
      message: `No leadsheets exist for this company, so nothing was signed off as reviewed. ${LABEL_NOTE}`,
    };
  }
  const known = new Set(groupingIds);
  const reviewed = new Set(signoffs.filter((s) => s.role === 'reviewer' && known.has(s.groupingId)).map((s) => s.groupingId));
  // A leadsheet with no reviewer sign-off: the server refuses (or offers the
  // owner an override) and names the leadsheets, so nothing is asked here.
  if (reviewed.size < known.size) return null;
  const stale = new Set(signoffs.filter((s) => s.stale && known.has(s.groupingId)).map((s) => s.groupingId));
  if (stale.size === 0) return null;
  const n = stale.size;
  return {
    title: 'Mark Complete with sign-offs made before later changes?',
    message: `${n} ${n === 1 ? 'leadsheet was' : 'leadsheets were'} signed off (period end ${periodEnd}) before later changes to the ledger. `
      + `Open Leadsheets to see which, and sign again if the changes matter. ${LABEL_NOTE}`,
  };
}
