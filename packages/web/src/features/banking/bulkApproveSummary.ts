// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// What the bulk Approve confirmation says before anything posts. Approve
// posts every selected line that has a category: lines a person assigned AND
// lines that only carry a rule/AI suggestion nobody reviewed (owner decision
// 2026-12-22: keep posting all, but say how many are which, and how many
// have a possible Match).

import type { BankFeedItem } from '@kis-books/shared';

type Row = Pick<BankFeedItem, 'id' | 'status' | 'suggestedAccountId' | 'matchCandidateCount'>;

export interface BulkApproveSummary {
  /** Lines a person assigned a category to. */
  assigned: number;
  /** Pending lines that post with a suggestion nobody reviewed. */
  suggestionOnly: number;
  /** Of the lines that will post, those with a possible Match. */
  possibleMatch: number;
  /** Pending lines with no category: the server skips them. */
  noCategory: number;
  /** Selected ids that are not on this page (their state is unknown here). */
  offPage: number;
}

export function summarizeBulkApprove(items: Row[], selected: ReadonlySet<string>): BulkApproveSummary {
  const s: BulkApproveSummary = { assigned: 0, suggestionOnly: 0, possibleMatch: 0, noCategory: 0, offPage: 0 };
  const onPage = new Set<string>();
  for (const i of items) {
    if (!selected.has(i.id)) continue;
    onPage.add(i.id);
    const posts = i.status === 'assigned' || (i.status === 'pending' && !!i.suggestedAccountId);
    if (i.status === 'assigned') s.assigned++;
    else if (i.status === 'pending' && i.suggestedAccountId) s.suggestionOnly++;
    else if (i.status === 'pending') s.noCategory++;
    if (posts && (i.matchCandidateCount ?? 0) > 0) s.possibleMatch++;
  }
  s.offPage = [...selected].filter((id) => !onPage.has(id)).length;
  return s;
}

const lines = (n: number) => `${n} line${n === 1 ? '' : 's'}`;

/** The confirmation text, one short sentence per fact. */
export function bulkApproveMessage(s: BulkApproveSummary): string {
  const parts: string[] = [];
  if (s.assigned > 0) parts.push(`${lines(s.assigned)} with an assigned category will post.`);
  if (s.suggestionOnly > 0) {
    parts.push(`${lines(s.suggestionOnly)} ${s.suggestionOnly === 1 ? 'has' : 'have'} only a suggested category that nobody has reviewed. ${s.suggestionOnly === 1 ? 'It posts' : 'They post'} with that suggestion.`);
  }
  if (s.possibleMatch > 0) {
    parts.push(`${lines(s.possibleMatch)} ${s.possibleMatch === 1 ? 'has' : 'have'} a possible Match. Matching is usually right; approving posts a second entry.`);
  }
  if (s.noCategory > 0) parts.push(`${lines(s.noCategory)} ${s.noCategory === 1 ? 'has' : 'have'} no category and ${s.noCategory === 1 ? 'is' : 'are'} skipped.`);
  if (s.offPage > 0) {
    parts.push(`${lines(s.offPage)} ${s.offPage === 1 ? 'is' : 'are'} on other pages and not counted above; every one with a category posts too.`);
  }
  if (parts.length === 0) parts.push('Nothing selected has a category, so nothing will post.');
  return parts.join(' ');
}
