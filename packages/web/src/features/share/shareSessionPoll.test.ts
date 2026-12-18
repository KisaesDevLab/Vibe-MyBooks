// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import { describe, it, expect } from 'vitest';
import { shareSessionPollInterval, type ShareSessionView } from './useShare';

const CREATED = Date.parse('2026-12-15T10:00:00Z');

function view(status: ShareSessionView['session']['status'], expiresInMs = 3_600_000): ShareSessionView {
  return {
    session: {
      id: 's1',
      status,
      entityContext: null,
      createdAt: new Date(CREATED).toISOString(),
      endedAt: null,
      expiresAt: new Date(CREATED + expiresInMs).toISOString(),
      endedReason: null,
    },
    participants: [],
    role: 'sharer',
  };
}

describe('shareSessionPollInterval', () => {
  it('polls at 2 s while the session is new, slowing to 8 s at most', () => {
    expect(shareSessionPollInterval(undefined, CREATED)).toBe(2000);
    expect(shareSessionPollInterval(view('active'), CREATED + 1000)).toBe(2000);
    expect(shareSessionPollInterval(view('active'), CREATED + 2 * 60_000)).toBe(4000);
    expect(shareSessionPollInterval(view('active'), CREATED + 50 * 60_000)).toBe(8000);
  });

  it('stops once the session is over or well past its expiry', () => {
    expect(shareSessionPollInterval(view('ended'), CREATED + 1000)).toBe(false);
    expect(shareSessionPollInterval(view('expired'), CREATED + 1000)).toBe(false);
    expect(shareSessionPollInterval(view('revoked'), CREATED + 1000)).toBe(false);
    expect(shareSessionPollInterval(view('active', 60_000), CREATED + 60_000 + 3 * 60_000)).toBe(false);
  });
});
