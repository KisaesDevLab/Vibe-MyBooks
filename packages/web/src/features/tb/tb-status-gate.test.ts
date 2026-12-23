// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Trial Balance status: Complete was reachable without a word when no
// leadsheet existed, or when every sign-off was older than later changes.

import { describe, it, expect } from 'vitest';
import { completionWarning } from './tbStatusGate';

const so = (groupingId: string, role: string, stale = false) => ({ groupingId, role, stale });

describe('completionWarning', () => {
  it('asks when no leadsheets exist', () => {
    expect(completionWarning([], [], '2026-12-31')?.title).toBe('Mark Complete with no leadsheets?');
  });

  it('asks when a signed leadsheet is older than later changes, and counts leadsheets, not signatures', () => {
    const w = completionWarning(['g1', 'g2'], [so('g1', 'preparer', true), so('g1', 'reviewer', true), so('g2', 'reviewer')], '2026-12-31');
    expect(w?.message).toContain('1 leadsheet was signed off (period end 2026-12-31)');
    expect(w?.message).toContain('does not lock the books');
  });

  it('asks nothing when every leadsheet is reviewed and current', () => {
    expect(completionWarning(['g1'], [so('g1', 'preparer'), so('g1', 'reviewer')], '2026-12-31')).toBeNull();
  });

  it('leaves a missing reviewer sign-off to the server gate', () => {
    expect(completionWarning(['g1', 'g2'], [so('g1', 'reviewer', true)], '2026-12-31')).toBeNull();
  });

  it('ignores sign-offs of leadsheets that no longer exist', () => {
    expect(completionWarning(['g1'], [so('g1', 'reviewer'), so('gone', 'reviewer', true)], '2026-12-31')).toBeNull();
  });
});
