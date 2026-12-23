// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { describe, it, expect } from 'vitest';
import { summarizeBulkApprove, bulkApproveMessage } from './bulkApproveSummary';

const row = (id: string, status: 'pending' | 'assigned' | 'categorized', suggested: string | null, matches = 0) =>
  ({ id, status, suggestedAccountId: suggested, matchCandidateCount: matches });

describe('bulk Approve confirmation', () => {
  const items = [
    row('a', 'assigned', null),
    row('b', 'assigned', null, 1),
    row('c', 'pending', 'acct-1'),
    row('d', 'pending', 'acct-1', 2),
    row('e', 'pending', null, 1),
    row('f', 'pending', 'acct-1'), // not selected
  ];

  it('counts assigned, suggestion-only, possible Match, no category and off-page', () => {
    const s = summarizeBulkApprove(items, new Set(['a', 'b', 'c', 'd', 'e', 'zz']));
    expect(s).toEqual({ assigned: 2, suggestionOnly: 2, possibleMatch: 2, noCategory: 1, offPage: 1 });
  });

  it('says each fact in the message', () => {
    const msg = bulkApproveMessage(summarizeBulkApprove(items, new Set(['a', 'b', 'c', 'd', 'e', 'zz'])));
    expect(msg).toContain('2 lines with an assigned category will post.');
    expect(msg).toContain('2 lines have only a suggested category that nobody has reviewed.');
    expect(msg).toContain('2 lines have a possible Match.');
    expect(msg).toContain('1 line has no category and is skipped.');
    expect(msg).toContain('1 line is on other pages');
  });

  it('stays short when everything is assigned', () => {
    expect(bulkApproveMessage(summarizeBulkApprove(items, new Set(['a'])))).toBe('1 line with an assigned category will post.');
  });
});
